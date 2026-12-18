-- Appraisal per protocol 6.2: items may be N/A (with a written reason), each item cites
-- evidence, and qa_score becomes a percentage of the applicable items.
ALTER TABLE public.article_qa_assessments ADD COLUMN qa_notes jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.articles ADD COLUMN qa_notes jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  FOR i IN 1..10 LOOP
    EXECUTE format('ALTER TABLE public.article_qa_assessments DROP CONSTRAINT article_qa_assessments_qa_q%s_check', i);
    EXECUTE format(
      'ALTER TABLE public.article_qa_assessments ADD CONSTRAINT article_qa_assessments_qa_q%s_check CHECK (qa_q%s IN (''Yes'', ''Partial'', ''No'', ''N/A''))',
      i, i);
  END LOOP;
END;
$$;

-- Old scores were points out of 10 with every item applicable.
UPDATE public.article_qa_assessments SET qa_score = qa_score * 10 WHERE qa_score IS NOT NULL;
UPDATE public.articles SET qa_score = qa_score * 10 WHERE qa_score IS NOT NULL;
