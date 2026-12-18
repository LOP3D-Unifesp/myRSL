-- What the reviewers agreed after comparing a calibration disagreement. The two original votes stay
-- untouched, so agreement and kappa still come from independent decisions.
CREATE TABLE public.calibration_consensus (
  record_id uuid PRIMARY KEY REFERENCES public.screening_records(id) ON DELETE CASCADE,
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('include', 'uncertain', 'exclude')),
  criterion_code text CHECK (criterion_code IS NULL OR decision = 'exclude'),
  note text,
  updated_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX calibration_consensus_review_idx ON public.calibration_consensus (review_id);

ALTER TABLE public.calibration_consensus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view calibration consensus" ON public.calibration_consensus FOR SELECT TO authenticated
  USING (public.is_review_member(review_id));
-- Only once both have voted on a record of this review.
CREATE POLICY "Members can insert calibration consensus" ON public.calibration_consensus FOR INSERT TO authenticated
  WITH CHECK (
    public.is_review_member(review_id)
    AND EXISTS (SELECT 1 FROM public.screening_records s WHERE s.id = record_id AND s.review_id = calibration_consensus.review_id)
    AND public.screening_pair_complete(record_id, 'calibration')
  );
CREATE POLICY "Members can update calibration consensus" ON public.calibration_consensus FOR UPDATE TO authenticated
  USING (public.is_review_member(review_id))
  WITH CHECK (public.is_review_member(review_id));

-- Discarding the calibration erases the agreed answers along with the votes.
CREATE OR REPLACE FUNCTION public.discard_calibration_samples(p_review_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_review_member(p_review_id) THEN
    RAISE EXCEPTION 'Not a member of this review';
  END IF;
  DELETE FROM public.calibration_consensus WHERE review_id = p_review_id;
  DELETE FROM public.screening_decisions d
  USING public.screening_records s
  WHERE s.id = d.record_id AND s.review_id = p_review_id AND d.stage = 'calibration';
  UPDATE public.screening_records SET calibration_batch = NULL
  WHERE review_id = p_review_id AND calibration_batch IS NOT NULL;
END;
$$;
