-- Data charting fields of protocol 6.1 that the articles table did not have yet.
ALTER TABLE public.articles
  ADD COLUMN pediatric_level text CHECK (pediatric_level IN ('L1', 'L2')),
  ADD COLUMN sample_composition text,
  ADD COLUMN evaluation_type text[],
  ADD COLUMN adverse_events text,
  -- Reports of the same cohort or device point to the primary report.
  ADD COLUMN linked_report_id uuid REFERENCES public.articles(id) ON DELETE SET NULL;

UPDATE public.articles a SET pediatric_level = r.pediatric_level
FROM public.screening_records r
WHERE r.article_id = a.id AND r.pediatric_level IS NOT NULL;
