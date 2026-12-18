import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { inActiveReview } from "@/lib/articles";
import { requireActiveReviewId } from "@/lib/active-review";
import type { ScreeningRecord } from "@/lib/screening";

export type ReviewPrompt = Database["public"]["Tables"]["review_prompts"]["Row"];
export type PromptStage = "title_abstract" | "full_text" | "other";
export type PromptInput = { name: string; version: string | null; stage: PromptStage; content: string };

export const PROMPT_STAGE_LABELS: Record<PromptStage, string> = {
  title_abstract: "Title/abstract",
  full_text: "Full text",
  other: "Other",
};

export const promptKeys = { all: (reviewId: string | undefined) => ["review-prompts", reviewId] as const };

export async function fetchPrompts(): Promise<ReviewPrompt[]> {
  const { data, error } = await inActiveReview(supabase.from("review_prompts").select("*")).order("name");
  if (error) throw error;
  return data ?? [];
}

export async function savePrompt(input: PromptInput, id?: string): Promise<void> {
  const { error } = id
    ? await supabase.from("review_prompts").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id)
    : await supabase.from("review_prompts").insert({ ...input, review_id: requireActiveReviewId() });
  if (error) throw error;
}

export async function deletePrompt(id: string): Promise<void> {
  const { error } = await supabase.from("review_prompts").delete().eq("id", id);
  if (error) throw error;
}

// The part of a prompt file that goes in as the system prompt; the whole text when it has no such section.
export function systemPromptOf(content: string): string {
  const text = content.replace(/\r\n/g, "\n");
  const section = text.split(/^## SYSTEM PROMPT[ \t]*$/m)[1];
  if (section === undefined) return text.trim();
  return section.split(/^## USER MESSAGE TEMPLATE/m)[0].trim().replace(/\n-{3,}$/, "").trim();
}

// Name, version and stage written in the header of a prompt file.
export function describePromptFile(content: string, fileName: string): Omit<PromptInput, "content"> {
  const field = (label: string) => content.match(new RegExp(`^${label}:[ \\t]*(.+)$`, "m"))?.[1].trim();
  const heading = content.match(/^# (.+)$/m)?.[1].trim();
  const stage = field("Stage") ?? "";
  return {
    name: heading ?? fileName.replace(/\.(md|txt)$/i, ""),
    version: field("Prompt version") ?? null,
    stage: /full[ -]text/i.test(stage) ? "full_text" : /title/i.test(stage) ? "title_abstract" : "other",
  };
}

export const aiRecordId = (record: ScreeningRecord) => `${record.source_database ?? "Record"}-${record.id.slice(0, 8)}`;

const RETRIEVAL: Record<string, string> = { retrieved: "Available", not_retrieved: "Unavailable after reasonable attempts" };

// One record filled into the "user message template" of the screening prompts.
export function buildAiMessage(record: ScreeningRecord, fullText: boolean, duplicates: ScreeningRecord[]): string {
  const missing = "not reported";
  const metadata = [
    `Title: ${record.title ?? missing}`,
    `Authors: ${record.authors?.replace(/ and /g, "; ") ?? missing}`,
    `Year: ${record.year ?? missing}`,
    `Journal or conference: ${record.journal ?? missing}`,
    `Publication type: ${record.document_type ?? missing}`,
    `DOI: ${record.doi ?? missing}`,
  ];
  const notes = duplicates.length
    ? `same record also exported from ${duplicates.map((copy) => copy.source_database ?? "another source").join(", ")} (marked duplicate)`
    : "none";
  const head = [
    `Record ID: ${aiRecordId(record)}`,
    `Database: ${record.source_database ?? missing}`,
    "Metadata:",
    ...metadata,
  ];
  const tail = fullText
    ? [
        `Full-text retrieval status: ${RETRIEVAL[record.retrieval_status ?? ""] ?? "Pending"}`,
        `Retrieval attempts: ${record.retrieval_note || "not applicable"}`,
        `Reviewer notes on duplicates or linked reports: ${notes}`,
        "Text provided: full text (attached)",
      ]
    : [
        `Reviewer notes on duplicates or linked reports: ${notes}`,
        "",
        "Abstract and keywords:",
        record.abstract ?? missing,
        `Keywords: ${record.keywords ?? missing}`,
      ];
  return [...head, ...tail].join("\n");
}
