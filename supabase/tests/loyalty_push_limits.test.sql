-- Integration tests for 20270102000100_loyalty_push_limits.sql (L1f).
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.
-- now() is fixed inside the transaction, so quiet hours are set relative to
-- the current Libya hour.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_l1f;

CREATE FUNCTION tests_l1f.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

-- Rules where now is never quiet, or always quiet (this hour to next hour).
CREATE FUNCTION tests_l1f.set_rules(p_limit int, p_quiet_now boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    h int := EXTRACT(HOUR FROM now() AT TIME ZONE 'Africa/Tripoli')::int;
BEGIN
    UPDATE public.platform_config
       SET value = CASE WHEN p_quiet_now
                        THEN jsonb_build_object('daily_limit', p_limit, 'quiet_from', h, 'quiet_to', (h + 1) % 24)
                        ELSE jsonb_build_object('daily_limit', p_limit, 'quiet_from', 0, 'quiet_to', 0) END
     WHERE key = 'loyalty_push_rules';
END $$;

CREATE FUNCTION tests_l1f.note(p_profile uuid, p_type text, p_meta jsonb) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
    INSERT INTO public.notifications (profile_id, type, title, message, metadata)
    VALUES (p_profile, p_type, 't', 'm', p_meta)
    RETURNING id INTO v;
    RETURN v;
END $$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('f1f00000-0000-4000-8000-000000000001', 'l1f-a@t.test'),
  ('f1f00000-0000-4000-8000-000000000002', 'l1f-b@t.test'),
  ('f1f00000-0000-4000-8000-000000000003', 'l1f-c@t.test'),
  ('f1f00000-0000-4000-8000-000000000004', 'l1f-d@t.test');

INSERT INTO public.profiles (id, full_name, role, status) VALUES
  ('f1f00000-0000-4000-8000-000000000001', 'A', 'user', 'Active'),
  ('f1f00000-0000-4000-8000-000000000002', 'B', 'user', 'Active'),
  ('f1f00000-0000-4000-8000-000000000003', 'C', 'user', 'Active'),
  ('f1f00000-0000-4000-8000-000000000004', 'D', 'user', 'Active')
ON CONFLICT (id) DO NOTHING;

-- ── 1. Setting and helpers ──────────────────────────────────────────────────
SELECT tests_l1f.ok(
    (SELECT value FROM public.platform_config WHERE key = 'loyalty_push_rules') = '{"daily_limit": 1, "quiet_from": 22, "quiet_to": 9}'::jsonb,
    'loyalty_push_rules defaults to one a day, quiet 22 to 9'
);

UPDATE public.platform_config SET value = '{"daily_limit": "x", "quiet_from": 40}'::jsonb WHERE key = 'loyalty_push_rules';
SELECT tests_l1f.ok(
    public._loyalty_push_rules() = '{"daily_limit": 1, "quiet_from": 22, "quiet_to": 9}'::jsonb,
    'bad setting values fall back to the defaults'
);

SELECT tests_l1f.ok(
    public._loyalty_quiet_until(timestamp '2026-12-15 23:30' AT TIME ZONE 'Africa/Tripoli', public._loyalty_push_rules())
      = timestamp '2026-12-16 09:00' AT TIME ZONE 'Africa/Tripoli',
    '23:30 Libya time is held until 09:00 the next morning'
);
SELECT tests_l1f.ok(
    public._loyalty_quiet_until(timestamp '2026-12-16 08:10' AT TIME ZONE 'Africa/Tripoli', public._loyalty_push_rules())
      = timestamp '2026-12-16 09:00' AT TIME ZONE 'Africa/Tripoli',
    '08:10 is held until 09:00 the same morning'
);
SELECT tests_l1f.ok(
    public._loyalty_quiet_until(timestamp '2026-12-16 12:00' AT TIME ZONE 'Africa/Tripoli', public._loyalty_push_rules()) IS NULL,
    'midday is not quiet'
);

SELECT tests_l1f.ok(
    public._is_limited_loyalty_push('coupon_granted', '{"source":"POOL"}')
    AND NOT public._is_limited_loyalty_push('coupon_granted', '{"source":"VIP_SCAN"}')
    AND NOT public._is_limited_loyalty_push('coupon_granted', '{"source":"DIRECT"}')
    AND public._is_limited_loyalty_push('coupon_expiring', '{}')
    AND NOT public._is_limited_loyalty_push('tier_up', '{"at_counter":"true"}')
    AND NOT public._is_limited_loyalty_push('system_announcement', '{}')
    AND NOT public._is_limited_loyalty_push('coupon_redeemed', '{}'),
    'only system loyalty pushes are limited; counter receipts and other types are not'
);

-- ── 2. Daytime: one a day ──────────────────────────────────────────────────
SELECT tests_l1f.set_rules(1, false);

CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
INSERT INTO ids VALUES ('a1', tests_l1f.note('f1f00000-0000-4000-8000-000000000001', 'coupon_granted', '{"source":"POOL"}'));
INSERT INTO ids VALUES ('a2', tests_l1f.note('f1f00000-0000-4000-8000-000000000001', 'coupon_expiring', '{"days_left":3}'));
INSERT INTO ids VALUES ('a3', tests_l1f.note('f1f00000-0000-4000-8000-000000000001', 'coupon_granted', '{"source":"VIP_SCAN"}'));
INSERT INTO ids VALUES ('a4', tests_l1f.note('f1f00000-0000-4000-8000-000000000001', 'system_announcement', '{}'));

SELECT tests_l1f.ok(
    (SELECT loyalty_push_at IS NOT NULL AND pushed_at IS NULL AND push_skipped IS NULL AND push_hold_until IS NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'a1')),
    'first loyalty push of the day goes out and is counted'
);
SELECT tests_l1f.ok(
    (SELECT pushed_at IS NOT NULL AND push_skipped = 'daily_limit' AND loyalty_push_at IS NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'a2')),
    'second loyalty push that day is skipped, the in-app note stays'
);
SELECT tests_l1f.ok(
    (SELECT pushed_at IS NULL AND push_skipped IS NULL AND loyalty_push_at IS NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'a3')),
    'a counter scan receipt still goes out and is not counted'
);
SELECT tests_l1f.ok(
    (SELECT pushed_at IS NULL AND push_skipped IS NULL AND loyalty_push_at IS NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'a4')),
    'other notification types are untouched'
);

-- Several reminders for one member in a single statement: only one push.
INSERT INTO public.notifications (profile_id, type, title, message, metadata)
SELECT 'f1f00000-0000-4000-8000-000000000002', 'coupon_expiring', 't', 'm', jsonb_build_object('n', g)
FROM generate_series(1, 3) g;

SELECT tests_l1f.ok(
    (SELECT count(*) FILTER (WHERE loyalty_push_at IS NOT NULL) = 1
        AND count(*) FILTER (WHERE push_skipped = 'daily_limit') = 2
       FROM public.notifications WHERE profile_id = 'f1f00000-0000-4000-8000-000000000002'),
    'three reminders in one statement give one push and two skips'
);

-- Limit 0: no system loyalty pushes at all.
SELECT tests_l1f.set_rules(0, false);
INSERT INTO ids VALUES ('d0', tests_l1f.note('f1f00000-0000-4000-8000-000000000004', 'coupon_granted', '{"source":"POOL"}'));
SELECT tests_l1f.ok(
    (SELECT push_skipped = 'daily_limit' FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'd0')),
    'daily limit 0 turns these pushes off'
);
DELETE FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'd0');

-- ── 3. Night: held, then released ──────────────────────────────────────────
SELECT tests_l1f.set_rules(1, true);
INSERT INTO ids VALUES ('c1', tests_l1f.note('f1f00000-0000-4000-8000-000000000003', 'coupon_granted', '{"source":"POOL"}'));
INSERT INTO ids VALUES ('c2', tests_l1f.note('f1f00000-0000-4000-8000-000000000003', 'coupon_expiring', '{}'));
INSERT INTO ids VALUES ('d1', tests_l1f.note('f1f00000-0000-4000-8000-000000000004', 'coupon_expiring', '{}'));
INSERT INTO ids VALUES ('c3', tests_l1f.note('f1f00000-0000-4000-8000-000000000003', 'coupon_granted', '{"source":"VIP_SCAN"}'));

SELECT tests_l1f.ok(
    (SELECT bool_and(push_hold_until > now() AND pushed_at IS NULL AND loyalty_push_at IS NULL)
       FROM public.notifications WHERE id IN (SELECT id FROM ids WHERE k IN ('c1', 'c2', 'd1'))),
    'quiet-hours loyalty pushes are held, not sent'
);
SELECT tests_l1f.ok(
    (SELECT push_hold_until IS NULL FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'c3')),
    'a counter receipt is not held at night'
);
SELECT tests_l1f.ok(public.release_held_loyalty_pushes() = 0, 'nothing is released while it is still quiet');

-- Morning comes: hold times pass and quiet hours end. D read theirs already.
SELECT tests_l1f.set_rules(1, false);
UPDATE public.notifications SET push_hold_until = now() - interval '1 minute'
 WHERE id IN (SELECT id FROM ids WHERE k IN ('c1', 'c2', 'd1'));
UPDATE public.notifications SET is_read = true WHERE id = (SELECT id FROM ids WHERE k = 'd1');
-- One transaction gives every row the same created_at, so set the order by hand.
UPDATE public.notifications SET created_at = now() - interval '2 hours' WHERE id = (SELECT id FROM ids WHERE k = 'c1');
UPDATE public.notifications SET created_at = now() - interval '1 hour' WHERE id = (SELECT id FROM ids WHERE k = 'c2');

SELECT tests_l1f.ok(public.release_held_loyalty_pushes() = 1, 'the morning run sends one held push');
SELECT tests_l1f.ok(
    (SELECT loyalty_push_at IS NOT NULL AND push_hold_until IS NULL AND push_skipped IS NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'c1')),
    'the oldest held push goes out first'
);
SELECT tests_l1f.ok(
    (SELECT push_skipped = 'daily_limit' AND pushed_at IS NOT NULL
       FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'c2')),
    'the next held push for the same member is skipped'
);
SELECT tests_l1f.ok(
    (SELECT push_skipped = 'read' FROM public.notifications WHERE id = (SELECT id FROM ids WHERE k = 'd1')),
    'a held push the member already read is not sent'
);
SELECT tests_l1f.ok(public.release_held_loyalty_pushes() = 0, 'a second run finds nothing left');

-- ── 4. Lockdown ─────────────────────────────────────────────────────────────
SELECT tests_l1f.ok(
    NOT has_function_privilege('authenticated', 'public.release_held_loyalty_pushes()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.release_held_loyalty_pushes()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._dispatch_push(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._loyalty_push_rules()', 'EXECUTE'),
    'members cannot run the release, dispatch or rules functions'
);

SELECT tests_l1f.ok(
    EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'notifications_loyalty_push_gate' AND tgrelid = 'public.notifications'::regclass)
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'notifications_push' AND tgrelid = 'public.notifications'::regclass),
    'gate and push triggers are both on notifications'
);

ROLLBACK;
