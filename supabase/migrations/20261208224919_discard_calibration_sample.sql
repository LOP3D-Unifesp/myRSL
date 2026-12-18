-- Lets a sample be drawn again, for example after duplicates are removed. Refused once anyone
-- has voted on it; the check runs here because a reviewer cannot see the other one's vote.
CREATE FUNCTION public.discard_calibration_samples(p_review_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_review_member(p_review_id) THEN
    RAISE EXCEPTION 'Not a member of this review';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.screening_decisions d
    JOIN public.screening_records s ON s.id = d.record_id
    WHERE s.review_id = p_review_id AND d.stage = 'calibration'
  ) THEN
    RAISE EXCEPTION 'Calibration already has decisions, so the sample is kept';
  END IF;
  UPDATE public.screening_records SET calibration_batch = NULL
  WHERE review_id = p_review_id AND calibration_batch IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.discard_calibration_samples(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discard_calibration_samples(uuid) TO authenticated;
