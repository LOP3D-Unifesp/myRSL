-- AI prompts kept with the review, so both reviewers use the same text and version.
CREATE TABLE public.review_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  version text,
  stage text NOT NULL DEFAULT 'other' CHECK (stage IN ('title_abstract', 'full_text', 'other')),
  content text NOT NULL CHECK (btrim(content) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX review_prompts_review_idx ON public.review_prompts (review_id);

ALTER TABLE public.review_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view prompts" ON public.review_prompts FOR SELECT TO authenticated
  USING (public.is_review_member(review_id));
CREATE POLICY "Members can insert prompts" ON public.review_prompts FOR INSERT TO authenticated
  WITH CHECK (public.is_review_member(review_id));
CREATE POLICY "Members can update prompts" ON public.review_prompts FOR UPDATE TO authenticated
  USING (public.is_review_member(review_id)) WITH CHECK (public.is_review_member(review_id));
CREATE POLICY "Members can delete prompts" ON public.review_prompts FOR DELETE TO authenticated
  USING (public.is_review_member(review_id));
