-- Integration tests for 20261222000100_p6_odoo_connector.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p6;
GRANT USAGE ON SCHEMA tests_p6 TO authenticated, anon, service_role;

CREATE FUNCTION tests_p6.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p6.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p6.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

CREATE FUNCTION tests_p6.issue(p_program uuid) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public._issue_coupon_from_campaign(p_program, '00000000-0000-0000-0000-0000000006c1', 'POOL', 'vote', NULL, NULL, 1.0);
$$;

CREATE FUNCTION tests_p6.integration() RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
    SELECT id FROM public.merchant_integrations WHERE business_id = '00000000-0000-0000-0000-0000000006b1';
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p6 TO authenticated, anon, service_role;

-- ── Fixtures: Enterprise owner, Pro owner, a customer ────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000006a1', 'p6ent@t.test'),
  ('00000000-0000-0000-0000-0000000006a2', 'p6pro@t.test'),
  ('00000000-0000-0000-0000-0000000006c1', 'p6cust@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p6%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000006a1', 'P6 Ent', 'merchant', true, 0, '+218910006001', 'Active'),
  ('00000000-0000-0000-0000-0000000006a2', 'P6 Pro', 'merchant', true, 0, '+218910006002', 'Active'),
  ('00000000-0000-0000-0000-0000000006c1', 'P6 Customer', 'user', true, 300, '+218910006003', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = true, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000006b1', 'P6 Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000006a1'),
  ('00000000-0000-0000-0000-0000000006b2', 'P6 Pro Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000006a2');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at) VALUES
  ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006b1', 'Enterprise', 'Active', now() + interval '30 days'),
  ('00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000006b2', 'Pro', 'Active', now() + interval '30 days');

-- ── 1. Addresses ─────────────────────────────────────────────────────────────
SELECT tests_p6.ok(public._normalize_odoo_url('Shop.Odoo.com/web#home') = 'https://shop.odoo.com', 'address without https is cleaned to https://host');
SELECT tests_p6.ok(public._normalize_odoo_url('https://erp.shop.ly:8069/odoo') = 'https://erp.shop.ly:8069', 'a port is kept, the path dropped');
SELECT tests_p6.ok(public._normalize_odoo_url('https://erp.shop.ly:443') = 'https://erp.shop.ly', 'port 443 is dropped');
SELECT tests_p6.ok(public._normalize_odoo_url('http://shop.odoo.com') IS NULL, 'plain http is refused');
SELECT tests_p6.ok(public._normalize_odoo_url('https://10.0.0.5') IS NULL, 'an IP address is refused');
SELECT tests_p6.ok(public._normalize_odoo_url('https://odoo.localhost') IS NULL, 'a local name is refused');
SELECT tests_p6.ok(public._normalize_odoo_url('https://admin@shop.odoo.com') IS NULL, 'user info in the address is refused');
SELECT tests_p6.ok(public._normalize_odoo_url('https://odoo') IS NULL, 'a name with no dot is refused');

-- ── 2. Who can connect ───────────────────────────────────────────────────────
SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a2');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b2', 'https://pro.odoo.com', 'pro', 'api@pro.ly', 'k-pro')
                   ->> 'error' LIKE '%Enterprise%', 'the Pro plan cannot connect Odoo');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'https://x.odoo.com', 'x', 'x', 'k')
                   ->> 'error' LIKE '%owner%', 'another merchant cannot connect this shop');
RESET ROLE;

SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a1');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'http://shop.odoo.com', 'shop', 'api@shop.ly', 'secret-key-1')
                   ->> 'success' = 'false', 'an http address is refused');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'shop.odoo.com', 'shop', 'api@shop.ly', '')
                   ->> 'error' LIKE '%API key%', 'a first connection needs the API key');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'shop.odoo.com', 'shop', 'api@shop.ly', 'secret-key-1')
                   ->> 'success' = 'true', 'the Enterprise owner connects Odoo');
SELECT public.odoo_connection_status('00000000-0000-0000-0000-0000000006b1') AS st \gset
SELECT tests_p6.ok((:'st'::jsonb ->> 'connected') = 'true' AND (:'st'::jsonb ->> 'has_key') = 'true'
                   AND :'st'::jsonb ->> 'base_url' = 'https://shop.odoo.com'
                   AND position('secret-key-1' IN :'st'::text) = 0,
  'status shows the connection and that a key is set, never the key');
DO $$ BEGIN
  PERFORM 1 FROM public.merchant_integrations;
  RAISE EXCEPTION 'ASSERTION FAILED: integrations table readable';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'ok - the connections table cannot be read directly';
END $$;
DO $$ BEGIN
  PERFORM public.odoo_sync_target(tests_p6.integration());
  RAISE EXCEPTION 'ASSERTION FAILED: merchant read the key';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'ok - a merchant cannot call the function that reads the key';
END $$;
DO $$ BEGIN
  PERFORM public.odoo_apply_cards(tests_p6.integration(), '[]'::jsonb, 'manual');
  RAISE EXCEPTION 'ASSERTION FAILED: merchant ran the sync';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'ok - a merchant cannot feed the sync directly';
END $$;
-- Saving again without a key keeps the key.
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'shop.odoo.com', 'shop', 'api2@shop.ly', NULL)
                   ->> 'success' = 'true', 'details can change without typing the key again');
RESET ROLE;

SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a2');
SELECT tests_p6.ok(public.odoo_connection_status('00000000-0000-0000-0000-0000000006b1') ->> 'success' = 'false',
  'another merchant cannot see this connection');
RESET ROLE;

SELECT tests_p6.as_service();
SELECT tests_p6.ok((public.odoo_sync_target(tests_p6.integration()) ->> 'api_key') = 'secret-key-1'
                   AND (public.odoo_sync_target(tests_p6.integration()) ->> 'login') = 'api2@shop.ly',
  'the sync service reads the stored key from Vault');

-- ── 3. A campaign linked to Odoo ─────────────────────────────────────────────
SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a1');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                       distribution_rule, status, title, source, odoo_integration_id)
  VALUES ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1', 'percentage', 10, 0, 0,
          'PUBLIC_POOL', 'active', 'P6 too early', 'merchant_import', tests_p6.integration());
  RAISE EXCEPTION 'ASSERTION FAILED: linked before a program was picked';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%program first%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - a campaign cannot link before an Odoo program is picked';
END $$;
SELECT tests_p6.ok(public.set_odoo_program('00000000-0000-0000-0000-0000000006b1', 7, 'Summer coupons') ->> 'success' = 'true',
  'the owner picks an Odoo program');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, source, odoo_integration_id)
VALUES ('00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1',
        'percentage', 10, 0, 0, 'PUBLIC_POOL', 'active', 'P6 Odoo', 10, 'merchant_import', tests_p6.integration());
SELECT tests_p6.ok((SELECT status = 'exhausted' AND remaining_quantity = 0 FROM public.merchant_coupons
                    WHERE id = '00000000-0000-0000-0000-0000000006d1'),
  'a linked campaign can start empty and waits for its first sync');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                       distribution_rule, status, title, source, odoo_integration_id)
  VALUES ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1', 'percentage', 10, 0, 0,
          'PUBLIC_POOL', 'active', 'P6 second', 'merchant_import', tests_p6.integration());
  RAISE EXCEPTION 'ASSERTION FAILED: second linked campaign';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%Another campaign%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - only one open campaign takes codes from the Odoo program';
END $$;
SELECT tests_p6.ok(public.set_odoo_program('00000000-0000-0000-0000-0000000006b1', 8, 'Other') ->> 'error' LIKE '%switch programs%',
  'the program cannot be switched while a campaign uses it');
SELECT tests_p6.ok(public.save_odoo_connection('00000000-0000-0000-0000-0000000006b1', 'other.odoo.com', 'shop', 'api2@shop.ly', NULL)
                   ->> 'error' LIKE '%change the address%',
  'the address cannot change while a campaign uses it');
RESET ROLE;

-- An unused Tagdeer coupon code, to show a clash is skipped.
SELECT tests_p6.as_service();
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title)
VALUES ('00000000-0000-0000-0000-0000000006d9', '00000000-0000-0000-0000-0000000006b2', '00000000-0000-0000-0000-0000000006a2',
        'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'P6 other pool');
INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
VALUES ('00000000-0000-0000-0000-0000000006d9', '00000000-0000-0000-0000-0000000006c1', 'OD-CLASH', 'POOL', 'ACTIVE', now() + interval '5 days');

-- ── 4. First sync ────────────────────────────────────────────────────────────
SELECT public.odoo_apply_cards(tests_p6.integration(), '[
  {"id": 1, "code": "OD-1", "points": 1, "expired": false, "free": true},
  {"id": 2, "code": "OD-2", "points": 1, "expired": false, "free": true},
  {"id": 3, "code": "OD-3", "points": 1, "expired": false, "free": false},
  {"id": 4, "code": "OD-4", "points": 1, "expired": true,  "free": true},
  {"id": 5, "code": "OD-5", "points": 0, "expired": false, "free": true},
  {"id": 6, "code": "OD-CLASH", "points": 1, "expired": false, "free": true},
  {"id": 7, "code": "OD-7", "points": 1, "expired": false, "free": true},
  {"id": 8, "code": "OD-8", "points": 1, "expired": false, "free": true}
]'::jsonb, 'manual') AS r1 \gset
SELECT tests_p6.ok((:'r1'::jsonb ->> 'stocked')::int = 4,
  'first sync stocks the 4 free, unused, unexpired codes that clash with nothing');
SELECT tests_p6.ok((SELECT array_agg(code ORDER BY seq) FROM public.code_inventory
                    WHERE program_id = '00000000-0000-0000-0000-0000000006d1') = ARRAY['OD-1', 'OD-2', 'OD-7', 'OD-8']
                   AND (SELECT bool_and(source = 'odoo' AND external_ref IS NOT NULL) FROM public.code_inventory
                        WHERE program_id = '00000000-0000-0000-0000-0000000006d1'),
  'codes come in oldest first, marked as from Odoo with their Odoo id');
SELECT tests_p6.ok((SELECT status = 'active' AND remaining_quantity = 4 FROM public.merchant_coupons
                    WHERE id = '00000000-0000-0000-0000-0000000006d1'),
  'the campaign starts once it has codes, with stock 4');
SELECT tests_p6.ok((SELECT status = 'ok' AND last_sync_at IS NOT NULL FROM public.merchant_integrations WHERE id = tests_p6.integration()),
  'the connection shows the sync time and status ok');
SELECT public.odoo_finish_run((:'r1'::jsonb ->> 'run_id')::uuid, 0, NULL);

-- Running the same list again changes nothing.
SELECT public.odoo_apply_cards(tests_p6.integration(), '[
  {"id": 1, "code": "OD-1", "points": 1, "expired": false, "free": true},
  {"id": 2, "code": "OD-2", "points": 1, "expired": false, "free": true},
  {"id": 7, "code": "OD-7", "points": 1, "expired": false, "free": true},
  {"id": 8, "code": "OD-8", "points": 1, "expired": false, "free": true}
]'::jsonb, 'schedule') AS r2 \gset
SELECT tests_p6.ok((:'r2'::jsonb ->> 'stocked')::int = 0 AND (:'r2'::jsonb ->> 'removed')::int = 0
                   AND (:'r2'::jsonb ->> 'used_in_odoo')::int = 0 AND :'r2'::jsonb -> 'push_refs' = '[]'::jsonb,
  'a second sync with nothing new changes nothing');

-- ── 5. Both ways ─────────────────────────────────────────────────────────────
SELECT tests_p6.issue('00000000-0000-0000-0000-0000000006d1') AS c1 \gset
SELECT tests_p6.issue('00000000-0000-0000-0000-0000000006d1') AS c2 \gset
SELECT tests_p6.ok((SELECT array_agg(serial_code ORDER BY serial_code) FROM public.user_coupons
                    WHERE campaign_id = '00000000-0000-0000-0000-0000000006d1') = ARRAY['OD-1', 'OD-2'],
  'customers get the Odoo codes');

-- The customer's OD-2 is redeemed through a Tagdeer scan.
UPDATE public.user_coupons
SET status = 'REDEEMED', redeemed_at = now(),
    redemption_metadata = jsonb_build_object('scanned_by', '00000000-0000-0000-0000-0000000006a1')
WHERE campaign_id = '00000000-0000-0000-0000-0000000006d1' AND serial_code = 'OD-2';

DELETE FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000006a1';

-- In Odoo: OD-1 was used at the till; OD-7 expired; OD-8 got a customer in Odoo; OD-2 still unused there.
SELECT public.odoo_apply_cards(tests_p6.integration(), '[
  {"id": 1, "code": "OD-1", "points": 0, "expired": false, "free": true},
  {"id": 2, "code": "OD-2", "points": 1, "expired": false, "free": true},
  {"id": 7, "code": "OD-7", "points": 1, "expired": true,  "free": true},
  {"id": 8, "code": "OD-8", "points": 1, "expired": false, "free": false},
  {"id": 9, "code": "OD-9", "points": 1, "expired": false, "free": true}
]'::jsonb, 'schedule') AS r3 \gset
SELECT tests_p6.ok((:'r3'::jsonb ->> 'used_in_odoo')::int = 1
                   AND (SELECT status FROM public.user_coupons WHERE campaign_id = '00000000-0000-0000-0000-0000000006d1'
                        AND serial_code = 'OD-1') = 'REDEEMED',
  'a coupon used at the Odoo till is redeemed in Tagdeer');
SELECT tests_p6.ok((SELECT status = 'struck' AND struck_source = 'odoo_pos' FROM public.code_inventory
                    WHERE program_id = '00000000-0000-0000-0000-0000000006d1' AND code = 'OD-1')
                   AND (SELECT re.source FROM public.redemption_events re JOIN public.user_coupons uc ON uc.id = re.entitlement_id
                        WHERE uc.serial_code = 'OD-1' AND uc.campaign_id = '00000000-0000-0000-0000-0000000006d1') = 'odoo_pos',
  'the code and the redemption are recorded as used in Odoo');
SELECT tests_p6.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000006a1'
                    AND type = 'coupon_redeemed') = 0,
  'the owner gets no "coupon used" note for a coupon used at their own Odoo till');
SELECT tests_p6.ok(:'r3'::jsonb -> 'push_refs' = '[2]'::jsonb,
  'a code redeemed through Tagdeer is sent back to be marked used in Odoo');
SELECT tests_p6.ok((:'r3'::jsonb ->> 'removed')::int = 2
                   AND (SELECT array_agg(code ORDER BY code) FROM public.code_inventory
                        WHERE program_id = '00000000-0000-0000-0000-0000000006d1' AND status = 'void') = ARRAY['OD-7', 'OD-8'],
  'codes that expired or got a customer in Odoo leave the stock');
SELECT tests_p6.ok((:'r3'::jsonb ->> 'stocked')::int = 1
                   AND (SELECT remaining_quantity FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000006d1') = 1,
  'the new Odoo code comes in and stock is recounted to 1');

-- After the service marks OD-2 used in Odoo, it no longer comes back.
SELECT public.odoo_finish_run((:'r3'::jsonb ->> 'run_id')::uuid, 1, NULL);
SELECT public.odoo_apply_cards(tests_p6.integration(), '[
  {"id": 1, "code": "OD-1", "points": 0, "expired": false, "free": true},
  {"id": 2, "code": "OD-2", "points": 0, "expired": false, "free": true},
  {"id": 9, "code": "OD-9", "points": 1, "expired": false, "free": true}
]'::jsonb, 'schedule') AS r4 \gset
SELECT tests_p6.ok(:'r4'::jsonb -> 'push_refs' = '[]'::jsonb AND (:'r4'::jsonb ->> 'used_in_odoo')::int = 0,
  'once Odoo shows the code used, nothing is sent or changed again');
SELECT tests_p6.ok((SELECT sent_to_odoo = 1 AND ok FROM public.odoo_sync_runs WHERE id = (:'r3'::jsonb ->> 'run_id')::uuid),
  'the run records how many codes were marked used in Odoo');

-- ── 6. Errors and the schedule ───────────────────────────────────────────────
SELECT public.odoo_record_check(tests_p6.integration(), false, 'Odoo refused the login', 'schedule');
SELECT tests_p6.ok((SELECT status = 'error' AND last_error = 'Odoo refused the login' FROM public.merchant_integrations
                    WHERE id = tests_p6.integration())
                   AND (SELECT count(*) FROM public.odoo_sync_runs WHERE integration_id = tests_p6.integration() AND NOT ok) = 1,
  'a failed sync is shown on the connection and in the run list');
SELECT tests_p6.ok(NOT EXISTS (SELECT 1 FROM public.odoo_due_integrations(10) d WHERE d = tests_p6.integration()),
  'a connection synced in the last 10 minutes is not due');
UPDATE public.merchant_integrations SET last_sync_at = now() - interval '20 minutes' WHERE id = tests_p6.integration();
SELECT tests_p6.ok(EXISTS (SELECT 1 FROM public.odoo_due_integrations(10) d WHERE d = tests_p6.integration()),
  'it is due again after 10 minutes');
SELECT tests_p6.ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'odoo_sync' AND schedule = '*/15 * * * *'),
  'the sync is scheduled every 15 minutes');
-- With no Vault secret for the service, the kick does nothing and does not fail.
SELECT public.odoo_sync_kick();
SELECT tests_p6.ok(true, 'the scheduled kick runs without the service secret');

-- ── 7. Disconnect ────────────────────────────────────────────────────────────
SELECT api_key_secret_id AS secret_id FROM public.merchant_integrations WHERE id = tests_p6.integration() \gset
SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a2');
SELECT tests_p6.ok(public.disconnect_odoo('00000000-0000-0000-0000-0000000006b1') ->> 'success' = 'false',
  'another merchant cannot disconnect this shop');
RESET ROLE;
SELECT tests_p6.login('00000000-0000-0000-0000-0000000006a1');
SELECT tests_p6.ok(public.disconnect_odoo('00000000-0000-0000-0000-0000000006b1') ->> 'removed' = 'true',
  'the owner disconnects Odoo');
RESET ROLE;
SELECT tests_p6.ok(NOT EXISTS (SELECT 1 FROM vault.secrets WHERE id = :'secret_id'::uuid),
  'disconnecting deletes the stored key');
SELECT tests_p6.ok((SELECT odoo_integration_id IS NULL AND status = 'active' FROM public.merchant_coupons
                    WHERE id = '00000000-0000-0000-0000-0000000006d1'),
  'the campaign keeps its codes and goes on as an ordinary imported campaign');

ROLLBACK;
