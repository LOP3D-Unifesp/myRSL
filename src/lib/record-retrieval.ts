import { supabase } from "@/integrations/supabase/client";
import type { ScreeningRecord } from "@/lib/screening";

// Full-text retrieval of a record.

export const RETRIEVAL_STATUSES = ["requested", "retrieved", "not_retrieved"] as const;
export type RetrievalStatus = (typeof RETRIEVAL_STATUSES)[number];

export const RETRIEVAL_LABELS: Record<RetrievalStatus, string> = {
  requested: "Requested (library or author)",
  retrieved: "Retrieved",
  not_retrieved: "Not retrieved",
};

export async function updateRetrieval(
  id: string,
  patch: Partial<Pick<ScreeningRecord, "retrieval_status" | "retrieval_note" | "pdf_path">>,
): Promise<void> {
  const { error } = await supabase.from("screening_records").update(patch).eq("id", id);
  if (error) throw error;
}

// The file goes in the uploader's own folder, like article PDFs.
export async function uploadRecordPdf(recordId: string, file: File, userId: string): Promise<void> {
  const path = `${userId}/${crypto.randomUUID()}.pdf`;
  const { error } = await supabase.storage.from("research-pdfs").upload(path, file, { upsert: false });
  if (error) throw error;
  await updateRetrieval(recordId, { pdf_path: path, retrieval_status: "retrieved" });
}
