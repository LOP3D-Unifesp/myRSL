import { supabase } from "@/integrations/supabase/client";

export type ReviewRole = "owner" | "reviewer";

export type Review = {
  id: string;
  name: string;
  role: ReviewRole;
  dualScreening?: boolean;
};

export type ReviewMember = {
  user_id: string;
  role: ReviewRole;
  email: string;
  full_name: string | null;
  reviewer_slot: 1 | 2 | null;
  is_adjudicator?: boolean;
};

export async function fetchMyReviews(userId: string): Promise<Review[]> {
  const { data, error } = await supabase
    .from("review_members")
    .select("role, reviews(id, name, created_at, dual_screening)")
    .eq("user_id", userId);
  if (error) throw error;

  return (data ?? [])
    .flatMap((row) => {
      const review = Array.isArray(row.reviews) ? row.reviews[0] : row.reviews;
      return review ? [{ id: review.id, name: review.name, role: row.role as ReviewRole, createdAt: review.created_at, dualScreening: review.dual_screening }] : [];
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(({ id, name, role, dualScreening }) => ({ id, name, role, dualScreening }));
}

export async function renameReview(reviewId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Review name is required.");
  const { data, error } = await supabase.from("reviews").update({ name: trimmed }).eq("id", reviewId).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Only the owner can rename the review.");
}

export async function createReview(name: string): Promise<string> {
  const { data, error } = await supabase.rpc("create_review", { p_name: name });
  if (error) throw error;
  return data;
}

export async function fetchReviewMembers(reviewId: string): Promise<ReviewMember[]> {
  const { data, error } = await supabase.rpc("list_review_members", { p_review_id: reviewId });
  if (error) throw error;
  return (data ?? []) as ReviewMember[];
}

export async function addReviewMember(reviewId: string, email: string): Promise<void> {
  const { error } = await supabase.rpc("add_review_member", { p_review_id: reviewId, p_email: email });
  if (error) throw error;
}

export async function setReviewerSlot(reviewId: string, userId: string, slot: 1 | 2 | null): Promise<void> {
  const { error } = await supabase.rpc("set_reviewer_slot", { p_review_id: reviewId, p_user_id: userId, p_slot: slot });
  if (error) throw error;
}

export async function setAdjudicator(reviewId: string, userId: string, isAdjudicator: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_adjudicator", { p_review_id: reviewId, p_user_id: userId, p_is_adjudicator: isAdjudicator });
  if (error) throw error;
}

export async function enableDualScreening(reviewId: string): Promise<void> {
  const { data, error } = await supabase.from("reviews").update({ dual_screening: true }).eq("id", reviewId).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Only the owner can turn on dual screening.");
}

export async function removeReviewMember(reviewId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("review_members").delete().eq("review_id", reviewId).eq("user_id", userId);
  if (error) throw error;
}
