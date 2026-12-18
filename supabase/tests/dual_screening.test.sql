-- Blinding and screening rules. Run with: npx supabase test db
-- Everything happens inside one transaction that is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(34);

INSERT INTO auth.users (id, instance_id, aud, role, email)
SELECT id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', email
FROM (VALUES
  ('11111111-1111-1111-1111-111111111111', 'r1@screening.test'),
  ('22222222-2222-2222-2222-222222222222', 'r2@screening.test'),
  ('33333333-3333-3333-3333-333333333333', 'adj@screening.test')
) AS u(id, email);

INSERT INTO reviews (id, name, created_by)
VALUES ('aaaaaaaa-0000-0000-0000-000000000000', 'Dual test', '11111111-1111-1111-1111-111111111111');
INSERT INTO review_members (review_id, user_id, role, reviewer_slot, is_adjudicator) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'owner', 1, false),
  ('aaaaaaaa-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'reviewer', 2, false),
  ('aaaaaaaa-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'reviewer', NULL, true);
UPDATE reviews SET dual_screening = true WHERE id = 'aaaaaaaa-0000-0000-0000-000000000000';

INSERT INTO protocol_criteria (review_id, kind, code, text, position) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', 'inclusion', 'IC1', 'Pediatric', 1),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'exclusion', 'EC1', 'Duplicate', 1),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'exclusion', 'EC2', 'Before 2015', 2);

INSERT INTO screening_records (id, review_id, title)
SELECT ('bbbbbbbb-0000-0000-0000-00000000000' || n)::uuid, 'aaaaaaaa-0000-0000-0000-000000000000', 'Record ' || n
FROM generate_series(1, 5) AS n;

CREATE FUNCTION pg_temp.act_as(n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', repeat(n::text, 8) || '-' || repeat(n::text, 4) || '-' || repeat(n::text, 4) || '-' || repeat(n::text, 4) || '-' || repeat(n::text, 12),
      'role', 'authenticated')::text, true);
$$;

CREATE FUNCTION pg_temp.decide(rec int, p_stage text, p_decision text, p_code text DEFAULT NULL, p_level text DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.screening_decisions (record_id, stage, decision, criterion_code, pediatric_level)
  VALUES (('bbbbbbbb-0000-0000-0000-00000000000' || rec)::uuid, p_stage, p_decision, p_code, p_level);
$$;

CREATE FUNCTION pg_temp.result(rec int) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('/', status, ta_outcome, ft_outcome, criterion_code, pediatric_level)
  FROM public.screening_records WHERE id = ('bbbbbbbb-0000-0000-0000-00000000000' || rec)::uuid;
$$;

SET LOCAL ROLE authenticated;

-- Blinding at title/abstract
SELECT pg_temp.act_as(1);
SELECT pg_temp.decide(1, 'title_abstract', 'include');
SELECT lives_ok(
  $$UPDATE screening_decisions SET decision = 'exclude' WHERE record_id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'a reviewer can correct a decision while the other has not decided');
SELECT pg_temp.act_as(2);
SELECT is((SELECT count(*)::int FROM screening_decisions), 0, 'reviewer 2 does not see reviewer 1');
SELECT is((SELECT count(*)::int FROM screening_decision_log), 0, 'the log does not leak it either');
SELECT pg_temp.act_as(3);
SELECT is((SELECT count(*)::int FROM screening_decisions), 0, 'the adjudicator does not see it yet');
SELECT throws_ok($$SELECT pg_temp.decide(1, 'title_abstract', 'include')$$, 'Only Reviewer 1 and Reviewer 2 can screen');

SELECT pg_temp.act_as(2);
SELECT pg_temp.decide(1, 'title_abstract', 'exclude');
SELECT is((SELECT count(*)::int FROM screening_decisions), 2, 'both decisions appear once the pair is complete');
SELECT is(pg_temp.result(1), 'rejected/exclude', 'two exclusions remove the record');
UPDATE screening_decisions SET decision = 'include' WHERE reviewer_slot = 2;
SELECT is((SELECT decision FROM screening_decisions WHERE reviewer_slot = 2), 'exclude', 'a revealed decision is frozen');
SELECT throws_ok($$SELECT pg_temp.decide(1, 'full_text', 'include', NULL, 'L1')$$,
  'This record has not passed title/abstract screening');

SELECT pg_temp.act_as(1);
SELECT pg_temp.decide(2, 'title_abstract', 'uncertain');
SELECT pg_temp.decide(3, 'title_abstract', 'include');
SELECT pg_temp.act_as(2);
SELECT pg_temp.decide(2, 'title_abstract', 'exclude');
SELECT pg_temp.decide(3, 'title_abstract', 'include');
SELECT is(pg_temp.result(2), 'unclassified/advance', 'a single exclusion still goes to full text');

SELECT throws_ok(
  $$UPDATE screening_records SET status = 'accepted' WHERE id = 'bbbbbbbb-0000-0000-0000-000000000002'$$,
  'In dual screening, the result comes from the two reviewers');

-- Full text and conflicts
SELECT throws_ok($$SELECT pg_temp.decide(2, 'full_text', 'exclude')$$, '23514', NULL, 'exclusion needs a reason');
SELECT throws_ok($$SELECT pg_temp.decide(2, 'full_text', 'include')$$, '23514', NULL, 'inclusion needs L1 or L2');
SELECT throws_ok($$SELECT pg_temp.decide(2, 'full_text', 'exclude', 'IC1')$$,
  'IC1 is not an exclusion criterion of this review');

SELECT pg_temp.decide(2, 'full_text', 'exclude', 'EC1');
SELECT pg_temp.decide(3, 'full_text', 'include', NULL, 'L1');
SELECT pg_temp.act_as(1);
SELECT pg_temp.decide(2, 'full_text', 'exclude', 'EC2');
SELECT pg_temp.decide(3, 'full_text', 'include', NULL, 'L1');
SELECT is(pg_temp.result(2), 'unclassified/advance/conflict', 'different reasons are a conflict');
SELECT is(pg_temp.result(3), 'accepted/advance/include/L1', 'agreement includes the record with its level');

SELECT throws_ok(
  $$INSERT INTO screening_resolutions (record_id, decision, criterion_code, method)
    VALUES ('bbbbbbbb-0000-0000-0000-000000000002', 'exclude', 'EC1', 'adjudication')$$,
  'Only the adjudicator can adjudicate');
SELECT pg_temp.act_as(3);
INSERT INTO screening_resolutions (record_id, decision, criterion_code, method)
VALUES ('bbbbbbbb-0000-0000-0000-000000000002', 'exclude', 'EC1', 'adjudication');
SELECT is(pg_temp.result(2), 'rejected/advance/exclude/EC1', 'the adjudication is the final result');

-- Duplicates and deletion
SELECT pg_temp.act_as(1);
SELECT lives_ok(
  $$UPDATE screening_records SET status = 'duplicate' WHERE id = 'bbbbbbbb-0000-0000-0000-000000000004'$$,
  'an unscreened record can be marked as duplicate');
SELECT throws_ok(
  $$UPDATE screening_records SET status = 'duplicate' WHERE id = 'bbbbbbbb-0000-0000-0000-000000000003'$$,
  'In dual screening, the result comes from the two reviewers');
SELECT throws_ok(
  $$DELETE FROM screening_records WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'A screened record cannot be deleted');

-- Calibration never changes the result
SELECT is(draw_calibration_sample('aaaaaaaa-0000-0000-0000-000000000000', 50), 1, 'first calibration batch');
SELECT is((SELECT count(*)::int FROM screening_records WHERE calibration_batch = 1), 1,
  'only unscreened, non-duplicate records are sampled');
SELECT discard_calibration_samples('aaaaaaaa-0000-0000-0000-000000000000');
SELECT is(draw_calibration_sample('aaaaaaaa-0000-0000-0000-000000000000', 50), 1,
  'a sample can be discarded and drawn again');
SELECT pg_temp.decide(5, 'calibration', 'exclude');
SELECT pg_temp.act_as(2);
SELECT pg_temp.decide(5, 'calibration', 'exclude');
SELECT is(pg_temp.result(5), 'unclassified', 'calibration does not decide anything');

-- Criteria on votes
SELECT pg_temp.act_as(1);
RESET ROLE;
INSERT INTO screening_records (id, review_id, title)
VALUES ('bbbbbbbb-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000000', 'Record 6');
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT pg_temp.decide(6, 'title_abstract', 'include', 'EC1')$$,
  'EC1 is not an inclusion criterion of this review');
SELECT pg_temp.decide(6, 'title_abstract', 'exclude', 'EC2');
SELECT pg_temp.act_as(2);
SELECT pg_temp.decide(6, 'title_abstract', 'exclude', 'EC2');
SELECT is(pg_temp.result(6), 'rejected/exclude/EC2', 'a shared criterion is kept on the record');
SELECT pg_temp.act_as(1);
SELECT pg_temp.decide(5, 'title_abstract', 'include', 'IC1');
SELECT pg_temp.act_as(2);
SELECT pg_temp.decide(5, 'title_abstract', 'include');
SELECT pg_temp.decide(5, 'full_text', 'include', 'IC1', 'L2');
SELECT pg_temp.act_as(1);
SELECT pg_temp.decide(5, 'full_text', 'include', NULL, 'L2');
SELECT is(pg_temp.result(5), 'accepted/advance/include/L2', 'an inclusion criterion never causes a conflict');

-- Protocol and mode locks
SELECT pg_temp.act_as(1);
SELECT throws_ok(
  $$SELECT save_protocol_lists('aaaaaaaa-0000-0000-0000-000000000000',
    '[{"kind":"exclusion","code":"EC1","text":"Duplicate","position":1}]', '[]', '[]')$$,
  'Screening has started: criteria cannot be added or removed, only reworded');
SELECT lives_ok(
  $$SELECT save_protocol_lists('aaaaaaaa-0000-0000-0000-000000000000',
    '[{"kind":"inclusion","code":"IC1","text":"Pediatric, e.g. 0-18","position":1},
      {"kind":"exclusion","code":"EC1","text":"Duplicate","position":1},
      {"kind":"exclusion","code":"EC2","text":"Before 2015","position":2}]', '[]', '[]')$$,
  'criteria wording can still be clarified');
SELECT throws_ok(
  $$UPDATE reviews SET dual_screening = false WHERE id = 'aaaaaaaa-0000-0000-0000-000000000000'$$,
  'Dual screening cannot be turned off after decisions were recorded');
SELECT ok((SELECT count(*) > 0 FROM screening_decision_log), 'the audit log was written');
SELECT discard_calibration_samples('aaaaaaaa-0000-0000-0000-000000000000');
SELECT is(
  (SELECT count(*)::int FROM screening_decisions WHERE stage = 'calibration')
    + (SELECT count(*)::int FROM screening_records WHERE calibration_batch IS NOT NULL),
  0, 'discarding erases the calibration votes and the sample');
SELECT lives_ok(
  $$DELETE FROM reviews WHERE id = 'aaaaaaaa-0000-0000-0000-000000000000'$$,
  'the owner can still delete the whole review');

SELECT * FROM finish();
ROLLBACK;
