ALTER TABLE public.screening_records
  ADD COLUMN IF NOT EXISTS citation_count integer,
  ADD COLUMN IF NOT EXISTS citation_source text,
  ADD COLUMN IF NOT EXISTS citations_checked_at timestamptz;

ALTER TABLE public.screening_records
  DROP CONSTRAINT IF EXISTS screening_records_citation_source_check;
ALTER TABLE public.screening_records
  ADD CONSTRAINT screening_records_citation_source_check
  CHECK (citation_source IS NULL OR citation_source IN ('file', 'openalex'));
