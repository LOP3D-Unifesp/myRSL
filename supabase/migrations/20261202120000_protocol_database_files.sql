-- Extend protocol_databases with per-database search metadata
ALTER TABLE public.protocol_databases
  ADD COLUMN IF NOT EXISTS search_field      text,
  ADD COLUMN IF NOT EXISTS language_filtered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS search_notes      text;

-- Files imported from each database search (BibTeX, NBIB, RIS, CSV)
CREATE TABLE public.protocol_database_files (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id        uuid        NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  database_id      uuid        NOT NULL REFERENCES public.protocol_databases(id) ON DELETE CASCADE,
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name        text        NOT NULL,
  storage_path     text        NOT NULL,
  file_type        text        NOT NULL CHECK (file_type IN ('bibtex','nbib','ris','csv','other')),
  records_total    integer,
  records_imported integer,
  records_skipped  integer,
  records_crossdb  integer,
  uploaded_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.protocol_database_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view protocol database files" ON public.protocol_database_files
  FOR SELECT TO authenticated USING (public.is_review_member(review_id));

CREATE POLICY "Members can insert protocol database files" ON public.protocol_database_files
  FOR INSERT TO authenticated WITH CHECK (public.is_review_member(review_id));

CREATE POLICY "Members can delete protocol database files" ON public.protocol_database_files
  FOR DELETE TO authenticated USING (public.is_review_member(review_id));

-- Storage bucket for protocol export files
INSERT INTO storage.buckets (id, name, public)
  VALUES ('protocol-files', 'protocol-files', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users can upload protocol files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'protocol-files' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can read protocol files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'protocol-files' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete protocol files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'protocol-files' AND (storage.foldername(name))[1] = auth.uid()::text);
