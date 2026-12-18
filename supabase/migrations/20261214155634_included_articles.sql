-- Articles lists only the studies included in Study Selection. A record links to an article only
-- while it is accepted: on inclusion an existing article (same DOI or title) is reused with its
-- charting and QA, otherwise a draft is created. No article is ever deleted here.

ALTER TABLE public.articles ADD COLUMN included boolean NOT NULL DEFAULT false;
CREATE INDEX articles_included_idx ON public.articles (review_id, included);

CREATE FUNCTION public.match_key_doi(p_doi text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT nullif(regexp_replace(lower(btrim(coalesce(p_doi, ''))), '^(https?://(dx\.)?doi\.org/|doi:\s*)', ''), '');
$$;

CREATE FUNCTION public.match_key_title(p_title text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT nullif(regexp_replace(lower(coalesce(p_title, '')), '[^[:alnum:]]', '', 'g'), '');
$$;

-- DOI first, then title. Among several, the one with the most charted data.
CREATE FUNCTION public.find_article_for_record(p_review_id uuid, p_doi text, p_title text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id FROM public.articles a
  WHERE a.review_id = p_review_id
    AND (public.match_key_doi(a.doi) = public.match_key_doi(p_doi)
      OR public.match_key_title(a.title) = public.match_key_title(p_title))
  ORDER BY coalesce(public.match_key_doi(a.doi) = public.match_key_doi(p_doi), false) DESC,
           a.charting_percent DESC, a.created_at
  LIMIT 1;
$$;

-- Same pattern as suggestStudyId in src/lib/screening.ts ("SCOPUS_22").
CREATE FUNCTION public.next_study_id(p_review_id uuid, p_source text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH p AS (
    SELECT CASE
      WHEN lower(p_source) LIKE 'scopus%' THEN 'SCOPUS'
      WHEN lower(p_source) LIKE 'ieee%' THEN 'IEEE'
      WHEN lower(p_source) LIKE 'acm%' THEN 'ACM'
      WHEN lower(p_source) LIKE 'pubmed%' THEN 'PUBMED'
      ELSE coalesce(nullif(left(upper(regexp_replace(coalesce(p_source, ''), '[^A-Za-z]', '', 'g')), 8), ''), 'STUDY')
    END AS prefix
  )
  SELECT p.prefix || '_' || (coalesce(max(substring(a.study_id FROM '(?i)^\s*' || p.prefix || '_(\d+)')::integer), 0) + 1)
  FROM p LEFT JOIN public.articles a ON a.review_id = p_review_id
  GROUP BY p.prefix;
$$;

CREATE FUNCTION public.link_included_article()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_article uuid;
  v_pdf text;
BEGIN
  -- Full text: reuse the PDF of a matching article instead of uploading it again.
  IF TG_OP = 'UPDATE' AND NEW.ta_outcome = 'advance' AND OLD.ta_outcome IS DISTINCT FROM 'advance' AND NEW.pdf_path IS NULL THEN
    v_article := public.find_article_for_record(NEW.review_id, NEW.doi, NEW.title);
    SELECT a.pdf_url INTO v_pdf FROM public.articles a WHERE a.id = v_article;
    IF coalesce(v_pdf, '') <> '' AND v_pdf NOT LIKE 'http%' THEN
      NEW.pdf_path := v_pdf;
      NEW.retrieval_status := 'retrieved';
    END IF;
  END IF;

  IF NEW.status <> 'accepted' THEN
    NEW.article_id := NULL;
    RETURN NEW;
  END IF;

  -- Only when the record becomes accepted, so that deleting an article does not recreate it.
  IF NEW.article_id IS NULL AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'accepted') THEN
    v_article := public.find_article_for_record(NEW.review_id, NEW.doi, NEW.title);
    IF v_article IS NULL THEN
      INSERT INTO public.articles (review_id, user_id, is_draft, title, abstract, doi, author, year,
                                   publication_place, source_database, pdf_url, pediatric_level, study_id)
      SELECT NEW.review_id, coalesce((SELECT auth.uid()), r.created_by), true, NEW.title, left(NEW.abstract, 10000),
             NEW.doi, left(NEW.authors, 2000), NEW.year, left(NEW.journal, 2000), NEW.source_database,
             NEW.pdf_path, NEW.pediatric_level, public.next_study_id(NEW.review_id, NEW.source_database)
      FROM public.reviews r WHERE r.id = NEW.review_id
      RETURNING id INTO v_article;
    ELSIF NEW.pediatric_level IS NOT NULL THEN
      UPDATE public.articles SET pediatric_level = NEW.pediatric_level WHERE id = v_article;
    END IF;
    NEW.article_id := v_article;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.refresh_article_included()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.articles a
  SET included = EXISTS (
    SELECT 1 FROM public.screening_records s WHERE s.article_id = a.id AND s.status = 'accepted'
  )
  WHERE a.id IN (
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.article_id END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.article_id END
  );
  RETURN NULL;
END;
$$;

-- Existing data: drop the links of records that are not accepted, link accepted records that
-- match an article, and compute the flag.
UPDATE public.screening_records SET article_id = NULL WHERE status <> 'accepted' AND article_id IS NOT NULL;
UPDATE public.screening_records
SET article_id = public.find_article_for_record(review_id, doi, title)
WHERE status = 'accepted' AND article_id IS NULL;
UPDATE public.articles a SET included = true
WHERE EXISTS (SELECT 1 FROM public.screening_records s WHERE s.article_id = a.id AND s.status = 'accepted');

-- Named to run after guard_screening_record (triggers run in alphabetical order).
CREATE TRIGGER link_included_article
  BEFORE INSERT OR UPDATE ON public.screening_records
  FOR EACH ROW EXECUTE FUNCTION public.link_included_article();
CREATE TRIGGER refresh_article_included
  AFTER INSERT OR UPDATE OR DELETE ON public.screening_records
  FOR EACH ROW EXECUTE FUNCTION public.refresh_article_included();

REVOKE ALL ON FUNCTION public.find_article_for_record(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_study_id(uuid, text) FROM PUBLIC, anon, authenticated;
