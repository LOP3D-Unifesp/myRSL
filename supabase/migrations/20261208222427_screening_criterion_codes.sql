-- A criterion can be recorded on any vote: inclusion criteria on "include", exclusion criteria
-- on "exclude". It stays mandatory only for a full-text exclusion.

ALTER TABLE public.screening_decisions DROP CONSTRAINT screening_decisions_full_text;
ALTER TABLE public.screening_decisions ADD CONSTRAINT screening_decisions_full_text CHECK (
  stage <> 'full_text'
  OR (decision = 'include' AND pediatric_level IS NOT NULL)
  OR (decision = 'exclude' AND criterion_code IS NOT NULL AND pediatric_level IS NULL)
);
ALTER TABLE public.screening_decisions ADD CONSTRAINT screening_decisions_uncertain_without_code CHECK (
  decision <> 'uncertain' OR criterion_code IS NULL
);

CREATE OR REPLACE FUNCTION public.prepare_screening_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.screening_records%ROWTYPE;
  uid uuid := (SELECT auth.uid());
  v_kind text;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.record_id, NEW.stage, NEW.reviewer_id, NEW.reviewer_slot)
     IS DISTINCT FROM (OLD.record_id, OLD.stage, OLD.reviewer_id, OLD.reviewer_slot) THEN
    RAISE EXCEPTION 'Only the decision itself can be changed';
  END IF;

  -- Locks the record so two simultaneous submissions are applied one after the other.
  SELECT * INTO rec FROM public.screening_records WHERE id = NEW.record_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Record not found';
  END IF;
  NEW.review_id := rec.review_id;
  IF uid IS NOT NULL AND TG_OP = 'INSERT' THEN
    NEW.reviewer_id := uid;
    NEW.reviewer_slot := public.my_reviewer_slot(rec.review_id);
    IF NEW.reviewer_slot IS NULL THEN
      RAISE EXCEPTION 'Only Reviewer 1 and Reviewer 2 can screen';
    END IF;
  END IF;

  IF NOT (SELECT r.dual_screening FROM public.reviews r WHERE r.id = rec.review_id) THEN
    RAISE EXCEPTION 'Dual screening is not enabled for this review';
  END IF;
  IF rec.status = 'duplicate' THEN
    RAISE EXCEPTION 'Duplicates are not screened';
  END IF;
  IF NEW.stage = 'calibration' AND rec.calibration_batch IS NULL THEN
    RAISE EXCEPTION 'This record is not in a calibration sample';
  END IF;
  IF NEW.stage = 'full_text' AND rec.ta_outcome IS DISTINCT FROM 'advance' THEN
    RAISE EXCEPTION 'This record has not passed title/abstract screening';
  END IF;

  IF NEW.criterion_code IS NOT NULL AND NEW.decision IN ('include', 'exclude') THEN
    v_kind := CASE NEW.decision WHEN 'include' THEN 'inclusion' ELSE 'exclusion' END;
    IF NOT EXISTS (
      SELECT 1 FROM public.protocol_criteria c
      WHERE c.review_id = rec.review_id AND c.code = NEW.criterion_code AND c.kind = v_kind
    ) THEN
      RAISE EXCEPTION '% is not an % criterion of this review', NEW.criterion_code, v_kind;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Different exclusion reasons or levels are a conflict; different inclusion criteria are not.
-- The record keeps the criterion when both reviewers chose the same one.
CREATE OR REPLACE FUNCTION public.apply_screening_outcome(p_record_id uuid, p_stage text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.screening_decisions%ROWTYPE;
  b public.screening_decisions%ROWTYPE;
  res public.screening_resolutions%ROWTYPE;
  v_decision text;
  v_code text;
  v_level text;
BEGIN
  IF p_stage = 'calibration' OR NOT public.screening_pair_complete(p_record_id, p_stage) THEN
    RETURN;
  END IF;
  SELECT * INTO a FROM public.screening_decisions WHERE record_id = p_record_id AND stage = p_stage AND reviewer_slot = 1;
  SELECT * INTO b FROM public.screening_decisions WHERE record_id = p_record_id AND stage = p_stage AND reviewer_slot = 2;

  PERFORM set_config('app.screening_apply', 'on', true);

  IF p_stage = 'title_abstract' THEN
    IF a.decision = 'exclude' AND b.decision = 'exclude' THEN
      UPDATE public.screening_records
      SET ta_outcome = 'exclude', status = 'rejected', screened_at = now(),
          criterion_code = CASE WHEN a.criterion_code = b.criterion_code THEN a.criterion_code END
      WHERE id = p_record_id;
    ELSE
      UPDATE public.screening_records SET ta_outcome = 'advance' WHERE id = p_record_id;
    END IF;
  ELSE
    SELECT * INTO res FROM public.screening_resolutions WHERE record_id = p_record_id;
    IF res.id IS NOT NULL THEN
      v_decision := res.decision; v_code := res.criterion_code; v_level := res.pediatric_level;
    ELSIF a.decision = b.decision
      AND a.pediatric_level IS NOT DISTINCT FROM b.pediatric_level
      AND (a.decision = 'include' OR a.criterion_code IS NOT DISTINCT FROM b.criterion_code) THEN
      v_decision := a.decision;
      v_code := CASE WHEN a.criterion_code = b.criterion_code THEN a.criterion_code END;
      v_level := a.pediatric_level;
    END IF;

    UPDATE public.screening_records
    SET ft_outcome = coalesce(v_decision, 'conflict'),
        status = CASE v_decision WHEN 'include' THEN 'accepted' WHEN 'exclude' THEN 'rejected' ELSE 'unclassified' END,
        criterion_code = v_code,
        pediatric_level = v_level,
        screened_at = now()
    WHERE id = p_record_id;
  END IF;

  PERFORM set_config('app.screening_apply', 'off', true);
END;
$$;
