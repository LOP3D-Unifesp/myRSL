-- Discarding the calibration now also works after voting: the app asks for confirmation and the
-- practice votes are erased. The decision log keeps what had been recorded.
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
  DELETE FROM public.screening_decisions d
  USING public.screening_records s
  WHERE s.id = d.record_id AND s.review_id = p_review_id AND d.stage = 'calibration';
  UPDATE public.screening_records SET calibration_batch = NULL
  WHERE review_id = p_review_id AND calibration_batch IS NOT NULL;
END;
$$;
