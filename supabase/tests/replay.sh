#!/usr/bin/env bash
# Replays every migration in supabase/migrations against a local Supabase
# Postgres container (supabase/postgres image), patching known drift, then runs
# the SQL test files in supabase/tests/*.test.sql.
#
# Usage:  PGURL=postgres://postgres:postgres@127.0.0.1:55432/postgres supabase/tests/replay.sh
# Start a container first, e.g.:
#   docker run -d --name tgdb -e POSTGRES_PASSWORD=postgres -p 55432:5432 supabase/postgres:17.6.1.063
set -uo pipefail
cd "$(dirname "$0")/../.."
PGURL="${PGURL:-postgres://postgres:postgres@127.0.0.1:55432/postgres}"
PSQL=(psql "$PGURL" -q -v ON_ERROR_STOP=1 -X)
# storage.* is owned by supabase_admin in the image, so drift stubs need it.
ADMIN_PGURL="${ADMIN_PGURL:-${PGURL/\/\/postgres:/\/\/supabase_admin:}}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

psql "$ADMIN_PGURL" -q -v ON_ERROR_STOP=1 -X -f supabase/tests/drift_fixups.sql >/dev/null || exit 1

apply() {
  local f="$1" src="supabase/migrations/$1"
  case "$f" in
    # Lines 7-8 of this file are uncommented notes; staging received it by hand.
    20260521234000_coupon_engine_security_fixes.sql)
      sed -E '7,8s/^/-- /' "$src" > "$TMP/$f"; src="$TMP/$f" ;;
    # Hosted projects have a unique index on subscription_tiers.name and an id default; no migration adds them.
    20260325000800_w5b_scale_subscription_lifecycle.sql)
      "${PSQL[@]}" -c "CREATE UNIQUE INDEX IF NOT EXISTS subscription_tiers_name_key ON public.subscription_tiers(name); ALTER TABLE public.subscription_tiers ALTER COLUMN id SET DEFAULT lower(gen_random_uuid()::text)" >/dev/null ;;
    # profiles.vip_tier exists on hosted projects but no migration adds it.
    20260520000100_qa_audit_fixes.sql)
      "${PSQL[@]}" -c "ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vip_tier text DEFAULT 'Bronze'" >/dev/null ;;
  esac
  "${PSQL[@]}" -f "$src" > "$TMP/out.log" 2>&1
}

failed=()
for f in $(ls supabase/migrations | grep '\.sql$' | LC_ALL=C sort); do
  apply "$f" || failed+=("$f")
done

# Second pass: files that depend on objects created by a later-sorted file
# (they were applied in a different order on hosted projects).
still=()
for f in "${failed[@]}"; do
  apply "$f" || { still+=("$f"); echo "MIGRATION FAILED: $f"; grep -m1 ERROR "$TMP/out.log"; }
done
echo "migrations: $(ls supabase/migrations | grep -c '\.sql$') files, ${#failed[@]} needed a second pass, ${#still[@]} failed"

status=0
for t in supabase/tests/*.test.sql; do
  [ -e "$t" ] || continue
  if "${PSQL[@]}" -f "$t"; then echo "PASS $t"; else echo "FAIL $t"; status=1; fi
done
exit $status
