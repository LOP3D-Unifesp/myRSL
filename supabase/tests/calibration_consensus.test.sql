-- Consensus on calibration needs two votes and membership. Run with: npx supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(3);

INSERT INTO auth.users (id, instance_id, aud, role, email) VALUES
  ('77777777-7777-7777-7777-777777777777', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member@consensus.test'),
  ('88888888-8888-8888-8888-888888888888', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other@consensus.test');
INSERT INTO reviews (id, name, created_by)
VALUES ('eeeeeeee-0000-0000-0000-000000000000', 'Consensus test', '77777777-7777-7777-7777-777777777777');
INSERT INTO review_members (review_id, user_id, role)
VALUES ('eeeeeeee-0000-0000-0000-000000000000', '77777777-7777-7777-7777-777777777777', 'owner')
ON CONFLICT DO NOTHING;
INSERT INTO screening_records (id, review_id, title, calibration_batch)
VALUES ('eeeeeeee-1111-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000000', 'A', 1);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}';
SELECT throws_ok($$INSERT INTO calibration_consensus (record_id, review_id, decision) VALUES ('eeeeeeee-1111-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000000', 'include')$$,
  '42501', NULL, 'not before both have voted');

SET LOCAL request.jwt.claims = '{"sub":"88888888-8888-8888-8888-888888888888","role":"authenticated"}';
SELECT throws_ok($$INSERT INTO calibration_consensus (record_id, review_id, decision) VALUES ('eeeeeeee-1111-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-000000000000', 'include')$$,
  '42501', NULL, 'others cannot add one');
SELECT is((SELECT count(*)::int FROM calibration_consensus WHERE review_id = 'eeeeeeee-0000-0000-0000-000000000000'), 0, 'nothing was written');

SELECT * FROM finish();
ROLLBACK;
