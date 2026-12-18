import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { requireActiveReviewId } from "@/lib/active-review";
import { inActiveReview } from "@/lib/articles";
import type { ScreeningRecord } from "@/lib/screening";

export type DecisionRow = Database["public"]["Tables"]["screening_decisions"]["Row"];
export type ResolutionRow = Database["public"]["Tables"]["screening_resolutions"]["Row"];
export type ConsensusRow = Database["public"]["Tables"]["calibration_consensus"]["Row"];
export type DecisionLogRow = Database["public"]["Tables"]["screening_decision_log"]["Row"];

export type ScreeningStage = "calibration" | "title_abstract" | "full_text";
export type DualDecision = "include" | "uncertain" | "exclude";
export type PediatricLevel = "L1" | "L2";

export const STAGE_LABELS: Record<ScreeningStage, string> = {
  calibration: "Calibration",
  title_abstract: "Title and abstract",
  full_text: "Full text",
};

export const DECISION_LABELS: Record<DualDecision, string> = {
  include: "Include",
  uncertain: "Uncertain",
  exclude: "Exclude",
};

export function describeDecision(row: DecisionRow): string {
  return [DECISION_LABELS[row.decision as DualDecision] ?? row.decision, row.criterion_code, row.pediatric_level].filter(Boolean).join(" · ");
}

const PAGE = 1000;

// Supabase returns at most 1000 rows per request.
async function fetchAll<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await load(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return all;
  }
}

// Row level security hides the other reviewer's decision until both have decided.
export function fetchDecisions(): Promise<DecisionRow[]> {
  return fetchAll<DecisionRow>((from, to) =>
    inActiveReview(supabase.from("screening_decisions").select("*")).order("id").range(from, to));
}

export function fetchResolutions(): Promise<ResolutionRow[]> {
  return fetchAll<ResolutionRow>((from, to) =>
    inActiveReview(supabase.from("screening_resolutions").select("*")).order("id").range(from, to));
}

export function fetchConsensus(): Promise<ConsensusRow[]> {
  return fetchAll<ConsensusRow>((from, to) =>
    inActiveReview(supabase.from("calibration_consensus").select("*")).order("record_id").range(from, to));
}

export type ConsensusInput = {
  recordId: string;
  decision: DualDecision;
  criterionCode: string | null;
  note: string | null;
};

export async function saveConsensus(input: ConsensusInput, userId: string): Promise<void> {
  const { error } = await supabase.from("calibration_consensus").upsert(
    {
      review_id: requireActiveReviewId(),
      record_id: input.recordId,
      decision: input.decision,
      criterion_code: input.criterionCode,
      note: input.note,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "record_id" },
  );
  if (error) throw error;
}

export function fetchDecisionLog(): Promise<DecisionLogRow[]> {
  return fetchAll<DecisionLogRow>((from, to) =>
    inActiveReview(supabase.from("screening_decision_log").select("*")).order("id").range(from, to));
}

export type DecisionInput = {
  recordId: string;
  stage: ScreeningStage;
  decision: DualDecision;
  criterionCode: string | null;
  pediatricLevel: PediatricLevel | null;
  note: string | null;
};

export async function saveDualDecision(
  input: DecisionInput,
  reviewer: { userId: string; slot: number },
  existingId?: string,
): Promise<void> {
  const values = {
    decision: input.decision,
    criterion_code: input.criterionCode,
    pediatric_level: input.pediatricLevel,
    note: input.note,
  };
  if (existingId) {
    const { data, error } = await supabase.from("screening_decisions").update(values).eq("id", existingId).select("id");
    if (error) throw error;
    if (!data || data.length === 0) throw new Error("The other reviewer has already decided, so this decision is closed.");
    return;
  }
  const { error } = await supabase.from("screening_decisions").insert({
    ...values,
    review_id: requireActiveReviewId(),
    record_id: input.recordId,
    stage: input.stage,
    reviewer_id: reviewer.userId,
    reviewer_slot: reviewer.slot,
  });
  if (error) throw error;
}

export type ResolutionInput = {
  recordId: string;
  decision: "include" | "exclude";
  criterionCode: string | null;
  pediatricLevel: PediatricLevel | null;
  method: "consensus" | "adjudication";
  note: string | null;
};

export async function saveResolution(input: ResolutionInput, userId: string): Promise<void> {
  const { error } = await supabase.from("screening_resolutions").upsert(
    {
      review_id: requireActiveReviewId(),
      record_id: input.recordId,
      decision: input.decision,
      criterion_code: input.criterionCode,
      pediatric_level: input.pediatricLevel,
      method: input.method,
      note: input.note,
      resolved_by: userId,
    },
    { onConflict: "record_id" },
  );
  if (error) throw error;
}

export async function drawCalibrationSample(reviewId: string, size: number): Promise<number> {
  const { data, error } = await supabase.rpc("draw_calibration_sample", { p_review_id: reviewId, p_size: size });
  if (error) throw error;
  return data;
}

export async function discardCalibrationSamples(reviewId: string): Promise<void> {
  const { error } = await supabase.rpc("discard_calibration_samples", { p_review_id: reviewId });
  if (error) throw error;
}

export function recordsForStage(records: ScreeningRecord[], stage: ScreeningStage): ScreeningRecord[] {
  return records.filter((record) => {
    if (record.status === "duplicate") return false;
    if (stage === "calibration") return record.calibration_batch != null;
    if (stage === "full_text") return record.ta_outcome === "advance";
    return true;
  });
}

export type QueueView = "todo" | "waiting" | "done";

// "waiting": I decided and the other reviewer has not (their decision is hidden, so only mine is here).
export function queueState(recordId: string, stage: ScreeningStage, decisions: DecisionRow[], userId: string): QueueView {
  const rows = decisions.filter((row) => row.record_id === recordId && row.stage === stage);
  if (rows.length >= 2) return "done";
  return rows.some((row) => row.reviewer_id === userId) ? "waiting" : "todo";
}

export type StageStatus = "accepted" | "uncertain" | "rejected" | "duplicate" | "unclassified" | "waiting" | "conflict";

// Where a record stands in one stage, from my point of view. "waiting" means I voted and the
// other reviewer has not. Calibration has no result, so agreement or disagreement stands for it.
export function stageStatus(record: ScreeningRecord, stage: ScreeningStage, rows: DecisionRow[], userId: string): StageStatus {
  if (record.status === "duplicate") return "duplicate";
  if (stage === "title_abstract") {
    // Goes to full text either way; shown apart when someone was not sure.
    if (record.ta_outcome === "advance") return rows.some((row) => row.decision === "uncertain") ? "uncertain" : "accepted";
    if (record.ta_outcome === "exclude") return "rejected";
  } else if (stage === "full_text") {
    if (record.ft_outcome === "include") return "accepted";
    if (record.ft_outcome === "exclude") return "rejected";
    if (record.ft_outcome === "conflict") return "conflict";
  } else if (rows.length >= 2) {
    if (rows[0].decision !== rows[1].decision) return "conflict";
    if (rows[0].decision === "uncertain") return "uncertain";
    return rows[0].decision === "exclude" ? "rejected" : "accepted";
  }
  return rows.some((row) => row.reviewer_id === userId) ? "waiting" : "unclassified";
}

export type Agreement = {
  pairs: number;
  agreed: number;
  percent: number | null;
  kappa: number | null;
};

// Percent agreement and Cohen's kappa over pairs of categories. Kappa is null when it cannot be
// estimated (no pairs, or both reviewers used a single and identical category).
export function cohenKappa(pairs: Array<[string, string]>): Agreement {
  const n = pairs.length;
  if (n === 0) return { pairs: 0, agreed: 0, percent: null, kappa: null };
  const agreed = pairs.filter(([a, b]) => a === b).length;
  const categories = new Set(pairs.flat());
  let expected = 0;
  for (const category of categories) {
    const first = pairs.filter(([a]) => a === category).length / n;
    const second = pairs.filter(([, b]) => b === category).length / n;
    expected += first * second;
  }
  const observed = agreed / n;
  const kappa = Math.abs(1 - expected) < 1e-9 ? null : (observed - expected) / (1 - expected);
  return { pairs: n, agreed, percent: observed * 100, kappa };
}

export type CalibrationResult = {
  batch: number;
  size: number;
  threeWay: Agreement;
  // What matters at title/abstract: excluded versus kept (include or uncertain).
  excludeOrKeep: Agreement;
  disagreements: Array<{ record: ScreeningRecord; first: DecisionRow; second: DecisionRow }>;
};

export function calibrationResults(records: ScreeningRecord[], decisions: DecisionRow[]): CalibrationResult[] {
  const batches = new Map<number, ScreeningRecord[]>();
  for (const record of records) {
    if (record.calibration_batch == null) continue;
    batches.set(record.calibration_batch, [...(batches.get(record.calibration_batch) ?? []), record]);
  }
  return Array.from(batches, ([batch, rows]) => {
    const pairs: CalibrationResult["disagreements"] = [];
    for (const record of rows) {
      const mine = decisions.filter((row) => row.record_id === record.id && row.stage === "calibration");
      const first = mine.find((row) => row.reviewer_slot === 1);
      const second = mine.find((row) => row.reviewer_slot === 2);
      if (first && second) pairs.push({ record, first, second });
    }
    const keep = (decision: string) => (decision === "exclude" ? "exclude" : "keep");
    return {
      batch,
      size: rows.length,
      threeWay: cohenKappa(pairs.map((p) => [p.first.decision, p.second.decision])),
      excludeOrKeep: cohenKappa(pairs.map((p) => [keep(p.first.decision), keep(p.second.decision)])),
      disagreements: pairs.filter((p) => p.first.decision !== p.second.decision),
    };
  }).sort((a, b) => a.batch - b.batch);
}

export type DualFlowCounts = {
  identified: number;
  bySource: Array<{ source: string; count: number }>;
  duplicates: number;
  toScreen: number;
  taPending: number;
  taExcluded: number;
  // Reports sought for full text, the ones never obtained and the ones read.
  fullText: number;
  notRetrieved: number;
  assessed: number;
  ftPending: number;
  ftConflicts: number;
  ftExcluded: number;
  ftExcludedByCode: Array<{ code: string; count: number }>;
  included: number;
  includedL1: number;
  includedL2: number;
};

// PRISMA-ScR numbers. Only final results are counted, so nothing unrevealed shows through.
export function buildDualFlow(records: ScreeningRecord[]): DualFlowCounts {
  const bySource = new Map<string, number>();
  for (const record of records) {
    const source = record.source_database?.trim() || "Not specified";
    bySource.set(source, (bySource.get(source) ?? 0) + 1);
  }
  const unique = records.filter((r) => r.status !== "duplicate");
  const advanced = unique.filter((r) => r.ta_outcome === "advance");
  const assessed = advanced.filter((r) => r.retrieval_status !== "not_retrieved");
  // A report never obtained is counted once, as not retrieved, not also among the exclusions.
  const ftExcluded = assessed.filter((r) => r.ft_outcome === "exclude");
  const byCode = new Map<string, number>();
  for (const record of ftExcluded) {
    const code = record.criterion_code ?? "";
    byCode.set(code, (byCode.get(code) ?? 0) + 1);
  }
  const included = advanced.filter((r) => r.ft_outcome === "include");
  return {
    identified: records.length,
    bySource: Array.from(bySource, ([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)),
    duplicates: records.length - unique.length,
    toScreen: unique.length,
    taPending: unique.filter((r) => !r.ta_outcome).length,
    taExcluded: unique.filter((r) => r.ta_outcome === "exclude").length,
    fullText: advanced.length,
    notRetrieved: advanced.length - assessed.length,
    assessed: assessed.length,
    ftPending: advanced.filter((r) => !r.ft_outcome).length,
    ftConflicts: advanced.filter((r) => r.ft_outcome === "conflict").length,
    ftExcluded: ftExcluded.length,
    ftExcludedByCode: Array.from(byCode, ([code, count]) => ({ code, count })).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })),
    included: included.length,
    includedL1: included.filter((r) => r.pediatric_level === "L1").length,
    includedL2: included.filter((r) => r.pediatric_level === "L2").length,
  };
}
