-- ============================================================================
-- Local test harness only: known drift between supabase/migrations and the
-- staging/production databases. NEVER apply this file to a hosted project.
--
-- 1. storage.buckets / storage.objects are created by the storage-api service,
--    which the bare Postgres test container does not run.
-- 2. profiles.vip_tier and a unique index on subscription_tiers.name exist on staging/production but no migration creates it
--    (it was added outside the migration history).
-- ============================================================================

CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    owner uuid,
    public boolean DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[],
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text REFERENCES storage.buckets(id),
    name text,
    owner uuid,
    metadata jsonb,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION storage.foldername(name text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT string_to_array(name, '/') $$;

-- Migrations create policies on these tables, which requires ownership.
ALTER TABLE storage.buckets OWNER TO postgres;
ALTER TABLE storage.objects OWNER TO postgres;
