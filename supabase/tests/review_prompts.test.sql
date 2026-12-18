-- Prompts are visible and editable by review members only. Run with: npx supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(3);

INSERT INTO auth.users (id, instance_id, aud, role, email) VALUES
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member@prompts.test'),
  ('66666666-6666-6666-6666-666666666666', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other@prompts.test');
INSERT INTO reviews (id, name, created_by)
VALUES ('ffffffff-0000-0000-0000-000000000000', 'Prompt test', '55555555-5555-5555-5555-555555555555');
INSERT INTO review_members (review_id, user_id, role)
VALUES ('ffffffff-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555', 'owner')
ON CONFLICT DO NOTHING;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}';
SELECT lives_ok($$INSERT INTO review_prompts (review_id, name, content) VALUES ('ffffffff-0000-0000-0000-000000000000', 'P01', 'text')$$,
  'a member adds a prompt');

SET LOCAL request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM review_prompts WHERE review_id = 'ffffffff-0000-0000-0000-000000000000'), 0, 'others do not see it');
SELECT throws_ok($$INSERT INTO review_prompts (review_id, name, content) VALUES ('ffffffff-0000-0000-0000-000000000000', 'X', 'text')$$,
  '42501', NULL, 'others cannot add one');

SELECT * FROM finish();
ROLLBACK;
