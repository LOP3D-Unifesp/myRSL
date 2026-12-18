import * as XLSX from "xlsx";
import type { ConsensusRow, DecisionLogRow, DecisionRow, ResolutionRow } from "@/lib/dual-screening";
import type { ScreeningRecord } from "@/lib/screening";

type AuditInput = {
  records: ScreeningRecord[];
  decisions: DecisionRow[];
  resolutions: ResolutionRow[];
  consensus: ConsensusRow[];
  log: DecisionLogRow[];
  memberName: (userId: string | null) => string;
};

// One sheet per kind of evidence. Record id ties them together.
export function buildAuditSheets({ records, decisions, resolutions, consensus, log, memberName }: AuditInput) {
  const byId = new Map(records.map((record) => [record.id, record]));
  const title = (id: string) => byId.get(id)?.title ?? "";
  return {
    Records: records.map((r) => ({
      record_id: r.id,
      database: r.source_database ?? "",
      title: r.title ?? "",
      doi: r.doi ?? "",
      year: r.year ?? "",
      calibration_batch: r.calibration_batch ?? "",
      status: r.status,
      title_abstract_result: r.ta_outcome ?? "",
      full_text_result: r.ft_outcome ?? "",
      exclusion_criterion: r.criterion_code ?? "",
      pediatric_level: r.pediatric_level ?? "",
    })),
    Decisions: decisions.map((d) => ({
      record_id: d.record_id,
      title: title(d.record_id),
      stage: d.stage,
      reviewer: `Reviewer ${d.reviewer_slot}`,
      name: memberName(d.reviewer_id),
      decision: d.decision,
      exclusion_criterion: d.criterion_code ?? "",
      pediatric_level: d.pediatric_level ?? "",
      note: d.note ?? "",
      decided_at: d.created_at,
      updated_at: d.updated_at,
    })),
    Resolutions: resolutions.map((r) => ({
      record_id: r.record_id,
      title: title(r.record_id),
      method: r.method,
      resolved_by: memberName(r.resolved_by),
      decision: r.decision,
      exclusion_criterion: r.criterion_code ?? "",
      pediatric_level: r.pediatric_level ?? "",
      note: r.note ?? "",
      resolved_at: r.updated_at,
    })),
    Consensus: consensus.map((c) => ({
      record_id: c.record_id,
      title: title(c.record_id),
      decision: c.decision,
      exclusion_criterion: c.criterion_code ?? "",
      note: c.note ?? "",
      saved_by: memberName(c.updated_by),
      saved_at: c.updated_at,
    })),
    Log: log.map((entry) => ({
      entry: entry.id,
      at: entry.created_at,
      record_id: entry.record_id,
      stage: entry.stage,
      source: entry.source,
      action: entry.action,
      by: memberName(entry.actor_id),
      data: JSON.stringify(entry.data),
    })),
  };
}

export function downloadAuditTrail(input: AuditInput): void {
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(buildAuditSheets(input))) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), name);
  }
  XLSX.writeFile(workbook, `screening-audit-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
