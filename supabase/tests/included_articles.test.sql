-- Articles follow Study Selection. Run with: npx supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(9);

INSERT INTO auth.users (id, instance_id, aud, role, email)
VALUES ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'r@included.test');
INSERT INTO reviews (id, name, created_by)
VALUES ('cccccccc-0000-0000-0000-000000000000', 'Included test', '44444444-4444-4444-4444-444444444444');

INSERT INTO articles (id, review_id, user_id, title, doi, pdf_url, study_id)
VALUES ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444',
        'Pilot study', '10.1/ABC', 'u/pilot.pdf', 'SCOPUS_3');

INSERT INTO screening_records (id, review_id, title, doi, source_database) VALUES
  ('eeeeeeee-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000000', 'Pilot study!', 'https://doi.org/10.1/abc', 'Scopus'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000000', 'New study', NULL, 'Scopus');

SELECT is((SELECT included FROM articles WHERE id = 'dddddddd-0000-0000-0000-000000000001'), false,
  'a pilot article starts outside the study');

UPDATE screening_records SET ta_outcome = 'advance' WHERE id = 'eeeeeeee-0000-0000-0000-000000000001';
SELECT is((SELECT concat_ws('/', pdf_path, retrieval_status, article_id) FROM screening_records WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'),
  'u/pilot.pdf/retrieved', 'full text reuses the PDF and shows no article link');

UPDATE screening_records SET status = 'accepted' WHERE id = 'eeeeeeee-0000-0000-0000-000000000001';
SELECT is((SELECT article_id FROM screening_records WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'),
  'dddddddd-0000-0000-0000-000000000001'::uuid, 'inclusion links the existing article');
SELECT is((SELECT included FROM articles WHERE id = 'dddddddd-0000-0000-0000-000000000001'), true, 'and includes it');

UPDATE screening_records SET status = 'accepted' WHERE id = 'eeeeeeee-0000-0000-0000-000000000002';
SELECT is((SELECT concat_ws('/', study_id, included) FROM articles WHERE title = 'New study'), 'SCOPUS_4/t',
  'inclusion without an article creates a draft');

UPDATE screening_records SET status = 'rejected' WHERE id = 'eeeeeeee-0000-0000-0000-000000000001';
SELECT is((SELECT article_id FROM screening_records WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'), NULL::uuid,
  'leaving accepted removes the link');
SELECT is((SELECT included FROM articles WHERE id = 'dddddddd-0000-0000-0000-000000000001'), false, 'and the article is kept, not included');

DELETE FROM articles WHERE title = 'New study';
SELECT is((SELECT article_id FROM screening_records WHERE id = 'eeeeeeee-0000-0000-0000-000000000002'), NULL::uuid,
  'deleting an article unlinks the record');
SELECT is((SELECT count(*)::int FROM articles WHERE review_id = 'cccccccc-0000-0000-0000-000000000000'), 1, 'and it is not recreated');

SELECT * FROM finish();
ROLLBACK;
