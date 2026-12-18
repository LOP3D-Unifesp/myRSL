-- Full-text retrieval (with the PDF) and how each record was found: database search or citation
-- searching ("other methods" in the PRISMA-ScR flow diagram).

ALTER TABLE public.screening_records
  ADD COLUMN origin text NOT NULL DEFAULT 'database'
    CHECK (origin IN ('database', 'backward_citation', 'forward_citation')),
  ADD COLUMN origin_date date,
  ADD COLUMN retrieval_status text CHECK (retrieval_status IN ('requested', 'retrieved', 'not_retrieved')),
  ADD COLUMN retrieval_note text,
  ADD COLUMN pdf_path text;

-- PDFs stay in <uploader id>/ folders. Members can read the ones attached to records of their
-- review, as long as the uploader belongs to that review.
CREATE POLICY "Members can read screening PDFs" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'research-pdfs'
  AND EXISTS (
    SELECT 1 FROM public.screening_records s
    JOIN public.review_members m ON m.review_id = s.review_id
    WHERE s.pdf_path = storage.objects.name
      AND m.user_id::text = (storage.foldername(storage.objects.name))[1]
      AND public.is_review_member(s.review_id)
  )
);
