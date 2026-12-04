import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { inActiveReview } from "@/lib/articles";
import { normalizeDoi } from "@/lib/doi";
import { fetchOpenAlexWorks } from "@/lib/openalex";

export type ScreeningRecord = Database["public"]["Tables"]["screening_records"]["Row"];

export const SCREENING_STATUSES = ["accepted", "rejected", "duplicate", "unclassified"] as const;
export type ScreeningStatus = (typeof SCREENING_STATUSES)[number];

export const SCREENING_STATUS_LABELS: Record<ScreeningStatus, string> = {
  accepted: "Accepted",
  rejected: "Rejected",
  duplicate: "Duplicate",
  unclassified: "Unclassified",
};

export function isScreeningStatus(value: string): value is ScreeningStatus {
  return (SCREENING_STATUSES as readonly string[]).includes(value);
}

const FETCH_PAGE_SIZE = 1000;

// Supabase returns at most 1000 rows per request, so large reviews are read in pages.
export async function fetchScreeningRecords(): Promise<ScreeningRecord[]> {
  const all: ScreeningRecord[] = [];
  for (let from = 0; ; from += FETCH_PAGE_SIZE) {
    const { data, error } = await inActiveReview(supabase.from("screening_records").select("*"))
      .order("source_database")
      .order("title")
      .order("id")
      .range(from, from + FETCH_PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < FETCH_PAGE_SIZE) break;
  }
  return all;
}

export type SourceCounts = Record<ScreeningStatus, number> & { total: number };

export const NO_SOURCE_LABEL = "Not specified";

// Counts per source_database and status, keyed by the database name.
export function buildSourceCounts(records: ScreeningRecord[]): Map<string, SourceCounts> {
  const result = new Map<string, SourceCounts>();
  for (const record of records) {
    const source = record.source_database?.trim() || NO_SOURCE_LABEL;
    const entry = result.get(source) ?? { total: 0, accepted: 0, rejected: 0, duplicate: 0, unclassified: 0 };
    entry.total += 1;
    if (isScreeningStatus(record.status)) entry[record.status] += 1;
    result.set(source, entry);
  }
  return result;
}

export type ScreeningDecision = {
  status: ScreeningStatus;
  criterion_code: string | null;
  comments: string | null;
};

export async function saveScreeningDecision(
  id: string,
  decision: ScreeningDecision,
  currentStatus?: ScreeningStatus,
  currentArticleId?: string | null,
): Promise<ScreeningRecord> {
  const { data: authData } = await supabase.auth.getUser();

  const payload: Record<string, unknown> = {
    ...decision,
    screened_by: authData.user?.id ?? null,
    screened_at: new Date().toISOString(),
  };

  // Moving away from accepted while a linked article exists → unlink (article is kept, not deleted)
  if (currentStatus === "accepted" && decision.status !== "accepted" && currentArticleId) {
    payload.article_id = null;
  }

  const { data, error } = await supabase
    .from("screening_records")
    .update(payload)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export type BulkScreeningTarget = { id: string; status: string; article_id: string | null };

const BULK_CHUNK = 200;

// Applies one decision to many records. Records leaving "accepted" lose their article link
// (the article itself is kept), the same rule as saveScreeningDecision.
export async function saveBulkScreeningDecision(
  targets: BulkScreeningTarget[],
  decision: Pick<ScreeningDecision, "status" | "criterion_code">,
): Promise<number> {
  if (targets.length === 0) return 0;
  const { data: authData } = await supabase.auth.getUser();
  const payload = {
    status: decision.status,
    criterion_code: decision.criterion_code,
    screened_by: authData.user?.id ?? null,
    screened_at: new Date().toISOString(),
  };

  for (let i = 0; i < targets.length; i += BULK_CHUNK) {
    const chunk = targets.slice(i, i + BULK_CHUNK);
    const { error } = await supabase.from("screening_records").update(payload).in("id", chunk.map((t) => t.id));
    if (error) throw error;

    if (decision.status !== "accepted") {
      const unlink = chunk.filter((t) => t.status === "accepted" && t.article_id).map((t) => t.id);
      if (unlink.length > 0) {
        const { error: unlinkError } = await supabase.from("screening_records").update({ article_id: null }).in("id", unlink);
        if (unlinkError) throw unlinkError;
      }
    }
  }
  return targets.length;
}

export type CitationEnrichmentResult = { checked: number; updated: number };

// Fills citation_count, a missing abstract and a missing document type from OpenAlex for records that have a DOI.
// Values that came from the imported file are never overwritten; records already looked up for citations are skipped.
export async function enrichScreeningRecords(): Promise<CitationEnrichmentResult> {
  const { data, error } = await inActiveReview(
    supabase
      .from("screening_records")
      .select("id, doi, abstract, document_type, citation_count, citations_checked_at")
      .not("doi", "is", null)
      .or("document_type.is.null,and(citation_count.is.null,citations_checked_at.is.null)"),
  );
  if (error) throw error;
  const candidates = (data ?? []).filter((row) => row.doi);
  if (candidates.length === 0) return { checked: 0, updated: 0 };

  const works = await fetchOpenAlexWorks(candidates.map((row) => normalizeDoi(row.doi) as string));
  const checkedAt = new Date().toISOString();
  let updated = 0;

  const CONCURRENCY = 10;
  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    await Promise.all(
      candidates.slice(i, i + CONCURRENCY).map(async (row) => {
        const work = works.get(normalizeDoi(row.doi) as string);
        const needsCitations = row.citation_count == null && row.citations_checked_at == null;
        const payload: Record<string, unknown> = needsCitations ? { citations_checked_at: checkedAt } : {};
        if (work) {
          if (needsCitations) {
            payload.citation_count = work.citation_count;
            payload.citation_source = "openalex";
          }
          if (!row.abstract && work.abstract) payload.abstract = work.abstract;
          if (!row.document_type && work.document_type) payload.document_type = work.document_type;
          if (Object.keys(payload).length > 0) updated += 1;
        }
        if (Object.keys(payload).length === 0) return;
        const { error: updateError } = await supabase.from("screening_records").update(payload).eq("id", row.id);
        if (updateError) throw updateError;
      }),
    );
  }

  return { checked: candidates.length, updated };
}

export async function linkRecordToArticle(recordId: string, articleId: string): Promise<void> {
  const { error } = await supabase.from("screening_records").update({ article_id: articleId }).eq("id", recordId);
  if (error) throw error;
}

export type PrismaCriterionCount = { code: string; text: string; count: number };

export type PrismaCounts = {
  identified: number;
  bySource: Array<{ source: string; count: number }>;
  duplicates: number;
  screened: number;
  excluded: number;
  excludedByCriterion: PrismaCriterionCount[];
  unclassified: number;
  included: number;
  extracted: number;
};

// Numbers for the PRISMA flow: identified -> duplicates removed -> screened -> excluded / included.
export function buildPrismaCounts(
  records: Array<Pick<ScreeningRecord, "status" | "source_database" | "criterion_code" | "article_id">>,
  criteria: Array<{ code: string; text: string }>,
): PrismaCounts {
  const bySource = new Map<string, number>();
  const reasons = new Map<string, number>();
  let duplicates = 0;
  let excluded = 0;
  let unclassified = 0;
  let included = 0;
  let extracted = 0;

  for (const record of records) {
    const source = record.source_database?.trim() || "Not specified";
    bySource.set(source, (bySource.get(source) ?? 0) + 1);

    if (record.status === "duplicate") duplicates += 1;
    else if (record.status === "rejected") {
      excluded += 1;
      const key = record.criterion_code?.trim() || "";
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    } else if (record.status === "accepted") {
      included += 1;
      if (record.article_id) extracted += 1;
    } else unclassified += 1;
  }

  const textFor = (code: string) => criteria.find((item) => item.code === code)?.text ?? (code ? code : "No criterion recorded");

  return {
    identified: records.length,
    bySource: Array.from(bySource, ([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)),
    duplicates,
    screened: records.length - duplicates,
    excluded,
    excludedByCriterion: Array.from(reasons, ([code, count]) => ({ code, text: textFor(code), count })).sort((a, b) => b.count - a.count),
    unclassified,
    included,
    extracted,
  };
}

const SOURCE_PREFIXES: Record<string, string> = { scopus: "SCOPUS", ieee: "IEEE", acm: "ACM", pubmed: "PUBMED" };

// Next free study id for a source, following the existing "SCOPUS_22" pattern.
export function suggestStudyId(source: string | null | undefined, existingStudyIds: Array<string | null>): string {
  const key = (source ?? "").toLowerCase();
  const known = Object.entries(SOURCE_PREFIXES).find(([name]) => key.startsWith(name))?.[1];
  const prefix = known ?? ((source ?? "").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 8) || "STUDY");
  const pattern = new RegExp(String.raw`^\s*${prefix}_(\d+)`, "i");
  const used = existingStudyIds.map((id) => Number(pattern.exec(id ?? "")?.[1] ?? 0));
  return `${prefix}_${Math.max(0, ...used) + 1}`;
}
