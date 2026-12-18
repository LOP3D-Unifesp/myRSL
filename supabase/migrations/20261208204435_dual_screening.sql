-- Dual independent screening in two stages (title/abstract and full text), with calibration,
-- blinding until both reviewers have decided, conflict resolution and an append-only audit log.
-- screening_records.status stays as the final result, so PRISMA counts and article links keep working.

ALTER TABLE public.reviews ADD COLUMN dual_screening boolean NOT NULL DEFAULT false;

-- The adjudicator (third reviewer) resolves disagreements and never screens.
ALTER TABLE public.review_members ADD COLUMN is_adjudicator boolean NOT NULL DEFAULT false;
ALTER TABLE public.review_members
  ADD CONSTRAINT review_members_adjudicator_not_reviewer CHECK (NOT (is_adjudicator AND reviewer_slot IS NOT NULL));

ALTER TABLE public.screening_records
  ADD COLUMN calibration_batch integer,
  ADD COLUMN ta_outcome text CHECK (ta_outcome IN ('advance', 'exclude')),
  ADD COLUMN ft_outcome text CHECK (ft_outcome IN ('include', 'exclude', 'conflict')),
  ADD COLUMN pediatric_level text CHECK (pediatric_level IN ('L1', 'L2'));

CREATE TABLE public.screening_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  record_id uuid NOT NULL REFERENCES public.screening_records(id) ON DELETE CASCADE,
  stage text NOT NULL CHECK (stage IN ('calibration', 'title_abstract', 'full_text')),
  reviewer_slot smallint NOT NULL CHECK (reviewer_slot IN (1, 2)),
  reviewer_id uuid NOT NULL REFERENCES auth.users(id),
  decision text NOT NULL CHECK (decision IN ('include', 'uncertain', 'exclude')),
  criterion_code text,
  pediatric_level text CHECK (pediatric_level IN ('L1', 'L2')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_id, stage, reviewer_slot),
  UNIQUE (record_id, stage, reviewer_id),
  CONSTRAINT screening_decisions_full_text CHECK (
    stage <> 'full_text'
    OR (decision = 'include' AND pediatric_level IS NOT NULL AND criterion_code IS NULL)
    OR (decision = 'exclude' AND criterion_code IS NOT NULL AND pediatric_level IS NULL)
  )
);
CREATE INDEX screening_decisions_review_idx ON public.screening_decisions (review_id, stage);

-- Final answer for a full-text disagreement. Title/abstract has no conflicts: only two
-- exclusions remove a record, everything else goes to full text.
CREATE TABLE public.screening_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  record_id uuid NOT NULL UNIQUE REFERENCES public.screening_records(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('include', 'exclude')),
  criterion_code text,
  pediatric_level text CHECK (pediatric_level IN ('L1', 'L2')),
  method text NOT NULL CHECK (method IN ('consensus', 'adjudication')),
  note text,
  resolved_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT screening_resolutions_fields CHECK (
    (decision = 'include' AND pediatric_level IS NOT NULL AND criterion_code IS NULL)
    OR (decision = 'exclude' AND criterion_code IS NOT NULL AND pediatric_level IS NULL)
  )
);
CREATE INDEX screening_resolutions_review_idx ON public.screening_resolutions (review_id);

-- No foreign key to the record: the trail outlives it.
CREATE TABLE public.screening_decision_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  record_id uuid NOT NULL,
  stage text NOT NULL,
  source text NOT NULL CHECK (source IN ('decision', 'resolution')),
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE')),
  actor_id uuid,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX screening_decision_log_review_idx ON public.screening_decision_log (review_id, record_id);

-- Helpers. SECURITY DEFINER because they must count rows the caller cannot read yet.
CREATE FUNCTION public.screening_pair_complete(p_record_id uuid, p_stage text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*) = 2 FROM public.screening_decisions d
  WHERE d.record_id = p_record_id AND d.stage = p_stage;
$$;

CREATE FUNCTION public.screening_started(p_review_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.screening_decisions d
    WHERE d.review_id = p_review_id AND d.stage <> 'calibration'
  );
$$;

CREATE FUNCTION public.check_exclusion_code(p_review_id uuid, p_code text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF p_code IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.protocol_criteria c
    WHERE c.review_id = p_review_id AND c.code = p_code AND c.kind = 'exclusion'
  ) THEN
    RAISE EXCEPTION '% is not an exclusion criterion of this review', p_code;
  END IF;
END;
$$;

CREATE FUNCTION public.prepare_screening_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.screening_records%ROWTYPE;
  uid uuid := (SELECT auth.uid());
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
  IF NEW.stage = 'full_text' THEN
    PERFORM public.check_exclusion_code(rec.review_id, NEW.criterion_code);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Writes the final result on the record. The flag lets this update through guard_screening_record.
CREATE FUNCTION public.apply_screening_outcome(p_record_id uuid, p_stage text)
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
      SET ta_outcome = 'exclude', status = 'rejected', screened_at = now()
      WHERE id = p_record_id;
    ELSE
      UPDATE public.screening_records SET ta_outcome = 'advance' WHERE id = p_record_id;
    END IF;
  ELSE
    SELECT * INTO res FROM public.screening_resolutions WHERE record_id = p_record_id;
    IF res.id IS NOT NULL THEN
      v_decision := res.decision; v_code := res.criterion_code; v_level := res.pediatric_level;
    ELSIF a.decision = b.decision
      AND a.criterion_code IS NOT DISTINCT FROM b.criterion_code
      AND a.pediatric_level IS NOT DISTINCT FROM b.pediatric_level THEN
      v_decision := a.decision; v_code := a.criterion_code; v_level := a.pediatric_level;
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

CREATE FUNCTION public.after_screening_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.screening_decision_log (review_id, record_id, stage, source, action, actor_id, data)
  VALUES (NEW.review_id, NEW.record_id, NEW.stage, 'decision', TG_OP, coalesce((SELECT auth.uid()), NEW.reviewer_id), to_jsonb(NEW));
  PERFORM public.apply_screening_outcome(NEW.record_id, NEW.stage);
  RETURN NEW;
END;
$$;

CREATE TRIGGER prepare_screening_decision
  BEFORE INSERT OR UPDATE ON public.screening_decisions
  FOR EACH ROW EXECUTE FUNCTION public.prepare_screening_decision();
CREATE TRIGGER after_screening_decision
  AFTER INSERT OR UPDATE ON public.screening_decisions
  FOR EACH ROW EXECUTE FUNCTION public.after_screening_decision();

CREATE FUNCTION public.prepare_screening_resolution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.screening_records%ROWTYPE;
  uid uuid := (SELECT auth.uid());
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.record_id IS DISTINCT FROM OLD.record_id THEN
    RAISE EXCEPTION 'Only the resolution itself can be changed';
  END IF;
  SELECT * INTO rec FROM public.screening_records WHERE id = NEW.record_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Record not found';
  END IF;
  NEW.review_id := rec.review_id;
  IF TG_OP = 'INSERT' AND rec.ft_outcome IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'This record has no full-text conflict';
  END IF;

  IF uid IS NOT NULL THEN
    NEW.resolved_by := uid;
    IF NEW.method = 'adjudication' AND NOT EXISTS (
      SELECT 1 FROM public.review_members m
      WHERE m.review_id = rec.review_id AND m.user_id = uid AND m.is_adjudicator
    ) THEN
      RAISE EXCEPTION 'Only the adjudicator can adjudicate';
    END IF;
    IF NEW.method = 'consensus' AND NOT EXISTS (
      SELECT 1 FROM public.screening_decisions d
      WHERE d.record_id = rec.id AND d.stage = 'full_text' AND d.reviewer_id = uid
    ) THEN
      RAISE EXCEPTION 'Only the two reviewers can record a consensus';
    END IF;
  END IF;

  PERFORM public.check_exclusion_code(rec.review_id, NEW.criterion_code);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.after_screening_resolution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.screening_decision_log (review_id, record_id, stage, source, action, actor_id, data)
  VALUES (NEW.review_id, NEW.record_id, 'full_text', 'resolution', TG_OP, coalesce((SELECT auth.uid()), NEW.resolved_by), to_jsonb(NEW));
  PERFORM public.apply_screening_outcome(NEW.record_id, 'full_text');
  RETURN NEW;
END;
$$;

CREATE TRIGGER prepare_screening_resolution
  BEFORE INSERT OR UPDATE ON public.screening_resolutions
  FOR EACH ROW EXECUTE FUNCTION public.prepare_screening_resolution();
CREATE TRIGGER after_screening_resolution
  AFTER INSERT OR UPDATE ON public.screening_resolutions
  FOR EACH ROW EXECUTE FUNCTION public.after_screening_resolution();

-- In a dual-screening review nobody sets a result by hand. Marking duplicates stays possible
-- until the record has been screened.
CREATE FUNCTION public.guard_screening_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rid uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.review_id ELSE NEW.review_id END;
  dual boolean;
  screened boolean := false;
BEGIN
  SELECT r.dual_screening INTO dual FROM public.reviews r WHERE r.id = rid;
  -- No row means the whole review is being deleted.
  IF NOT coalesce(dual, false) OR current_setting('app.screening_apply', true) = 'on' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP <> 'INSERT' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.screening_decisions d WHERE d.record_id = OLD.id AND d.stage <> 'calibration'
    ) INTO screened;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF screened THEN
      RAISE EXCEPTION 'A screened record cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('unclassified', 'duplicate') OR NEW.criterion_code IS NOT NULL
       OR NEW.ta_outcome IS NOT NULL OR NEW.ft_outcome IS NOT NULL OR NEW.pediatric_level IS NOT NULL THEN
      RAISE EXCEPTION 'In dual screening, records are added without a decision';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.criterion_code, NEW.ta_outcome, NEW.ft_outcome, NEW.pediatric_level)
     IS DISTINCT FROM (OLD.criterion_code, OLD.ta_outcome, OLD.ft_outcome, OLD.pediatric_level) THEN
    RAISE EXCEPTION 'In dual screening, the result comes from the two reviewers';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND (screened OR OLD.status NOT IN ('unclassified', 'duplicate') OR NEW.status NOT IN ('unclassified', 'duplicate')) THEN
    RAISE EXCEPTION 'In dual screening, the result comes from the two reviewers';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_screening_record
  BEFORE INSERT OR UPDATE OR DELETE ON public.screening_records
  FOR EACH ROW EXECUTE FUNCTION public.guard_screening_record();

-- Dual screening starts from a review without decisions and cannot be switched off once used.
CREATE FUNCTION public.guard_dual_screening()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.dual_screening AND NOT OLD.dual_screening AND EXISTS (
    SELECT 1 FROM public.screening_records s
    WHERE s.review_id = NEW.id AND s.status IN ('accepted', 'rejected')
  ) THEN
    RAISE EXCEPTION 'This review already has screening decisions; start dual screening in a new review';
  END IF;
  IF OLD.dual_screening AND NOT NEW.dual_screening AND EXISTS (
    SELECT 1 FROM public.screening_decisions d WHERE d.review_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Dual screening cannot be turned off after decisions were recorded';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_dual_screening
  BEFORE UPDATE OF dual_screening ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.guard_dual_screening();

ALTER TABLE public.screening_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screening_resolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screening_decision_log ENABLE ROW LEVEL SECURITY;

-- Blind: each person sees their own decision; the others appear once both reviewers have decided.
-- This applies to owners and to the adjudicator too.
CREATE POLICY "Members view own or completed decisions" ON public.screening_decisions FOR SELECT TO authenticated
  USING (public.is_review_member(review_id)
    AND (reviewer_id = (SELECT auth.uid()) OR public.screening_pair_complete(record_id, stage)));
CREATE POLICY "Reviewers insert their own decision" ON public.screening_decisions FOR INSERT TO authenticated
  WITH CHECK (public.is_review_member(review_id) AND reviewer_id = (SELECT auth.uid())
    AND reviewer_slot = public.my_reviewer_slot(review_id));
-- A decision can be corrected only while the other reviewer has not decided. No delete policy.
CREATE POLICY "Reviewers correct a decision before the pair is complete" ON public.screening_decisions FOR UPDATE TO authenticated
  USING (public.is_review_member(review_id) AND reviewer_id = (SELECT auth.uid())
    AND NOT public.screening_pair_complete(record_id, stage))
  WITH CHECK (reviewer_id = (SELECT auth.uid()));

CREATE POLICY "Members view resolutions" ON public.screening_resolutions FOR SELECT TO authenticated
  USING (public.is_review_member(review_id));
CREATE POLICY "Members insert resolutions" ON public.screening_resolutions FOR INSERT TO authenticated
  WITH CHECK (public.is_review_member(review_id));
CREATE POLICY "Members update resolutions" ON public.screening_resolutions FOR UPDATE TO authenticated
  USING (public.is_review_member(review_id)) WITH CHECK (public.is_review_member(review_id));

-- Written only by the triggers; same blinding as the decisions.
CREATE POLICY "Members view the allowed log" ON public.screening_decision_log FOR SELECT TO authenticated
  USING (public.is_review_member(review_id)
    AND (actor_id = (SELECT auth.uid()) OR source = 'resolution' OR public.screening_pair_complete(record_id, stage)));

CREATE FUNCTION public.set_adjudicator(p_review_id uuid, p_user_id uuid, p_is_adjudicator boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_review_owner(p_review_id) THEN
    RAISE EXCEPTION 'Only the review owner can assign the adjudicator';
  END IF;
  UPDATE public.review_members SET is_adjudicator = p_is_adjudicator
  WHERE review_id = p_review_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That person is not a member of this review';
  END IF;
END;
$$;

-- Random records not yet used for calibration, as a new batch.
CREATE FUNCTION public.draw_calibration_sample(p_review_id uuid, p_size integer DEFAULT 50)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  batch integer;
BEGIN
  IF NOT public.is_review_member(p_review_id) THEN
    RAISE EXCEPTION 'Not a member of this review';
  END IF;
  IF NOT (SELECT r.dual_screening FROM public.reviews r WHERE r.id = p_review_id) THEN
    RAISE EXCEPTION 'Dual screening is not enabled for this review';
  END IF;
  IF p_size IS NULL OR p_size < 1 THEN
    RAISE EXCEPTION 'The sample needs at least one record';
  END IF;
  SELECT coalesce(max(s.calibration_batch), 0) + 1 INTO batch
  FROM public.screening_records s WHERE s.review_id = p_review_id;

  UPDATE public.screening_records SET calibration_batch = batch
  WHERE id IN (
    SELECT s.id FROM public.screening_records s
    WHERE s.review_id = p_review_id AND s.status = 'unclassified'
      AND s.calibration_batch IS NULL AND s.ta_outcome IS NULL
    ORDER BY random()
    LIMIT p_size
  );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'There are no records left to sample';
  END IF;
  RETURN batch;
END;
$$;

DROP FUNCTION public.list_review_members(uuid);
CREATE FUNCTION public.list_review_members(p_review_id uuid)
RETURNS TABLE (user_id uuid, role text, email text, full_name text, reviewer_slot smallint, is_adjudicator boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_review_member(p_review_id) THEN
    RAISE EXCEPTION 'Not a member of this review';
  END IF;
  RETURN QUERY
  SELECT m.user_id, m.role, u.email::text, p.full_name, m.reviewer_slot, m.is_adjudicator
  FROM public.review_members m
  JOIN auth.users u ON u.id = m.user_id
  LEFT JOIN public.profiles p ON p.user_id = m.user_id
  WHERE m.review_id = p_review_id
  ORDER BY m.reviewer_slot NULLS LAST, m.role, u.email;
END;
$$;

-- Same function as before, plus: once screening has started, criteria codes are frozen
-- (decisions store the code). Their wording can still be clarified.
CREATE OR REPLACE FUNCTION public.save_protocol_lists(
  p_review_id uuid,
  p_criteria jsonb,
  p_questions jsonb,
  p_qa jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF public.screening_started(p_review_id) AND (
    SELECT coalesce(array_agg(kind || ':' || code ORDER BY kind, code), '{}')
    FROM public.protocol_criteria WHERE review_id = p_review_id
  ) IS DISTINCT FROM (
    SELECT coalesce(array_agg(c.kind || ':' || c.code ORDER BY c.kind, c.code), '{}')
    FROM jsonb_to_recordset(p_criteria) AS c(kind text, code text)
  ) THEN
    RAISE EXCEPTION 'Screening has started: criteria cannot be added or removed, only reworded';
  END IF;

  DELETE FROM public.protocol_criteria WHERE review_id = p_review_id;
  INSERT INTO public.protocol_criteria (review_id, kind, code, text, position)
  SELECT p_review_id, c.kind, c.code, c.text, c.position
  FROM jsonb_to_recordset(p_criteria) AS c(kind text, code text, text text, position integer);

  DELETE FROM public.protocol_questions WHERE review_id = p_review_id;
  INSERT INTO public.protocol_questions (review_id, code, label, text, is_main, position)
  SELECT p_review_id, q.code, q.label, q.text, coalesce(q.is_main, false), q.position
  FROM jsonb_to_recordset(p_questions) AS q(code text, label text, text text, is_main boolean, position integer);

  DELETE FROM public.protocol_qa_items WHERE review_id = p_review_id;
  INSERT INTO public.protocol_qa_items (review_id, slot, label, description)
  SELECT p_review_id, i.slot, i.label, i.description
  FROM jsonb_to_recordset(p_qa) AS i(slot text, label text, description text);
END;
$$;

REVOKE ALL ON FUNCTION public.screening_pair_complete(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.screening_started(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_screening_outcome(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_adjudicator(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.draw_calibration_sample(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_review_members(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.screening_pair_complete(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.screening_started(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_adjudicator(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.draw_calibration_sample(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_review_members(uuid) TO authenticated;
