import { normalizeDoi } from "@/lib/doi";
import type { ScreeningRecord } from "@/lib/screening";

export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
}

export type DuplicateGroup = {
  key: string;
  reason: "doi" | "title";
  records: ScreeningRecord[];
  // Record to keep; the others are the ones proposed as duplicates.
  keepId: string;
};

// Higher is better: a linked article wins, then accepted, then richer metadata.
function keepScore(record: ScreeningRecord): number {
  return (
    (record.article_id ? 1000 : 0)
    + (record.status === "accepted" ? 500 : 0)
    + (record.abstract ? 100 : 0)
    + (record.citation_count != null ? 10 : 0)
    + (record.status !== "unclassified" ? 5 : 0)
  );
}

export function pickRecordToKeep(records: ScreeningRecord[]): ScreeningRecord {
  return records.reduce((best, record) => (keepScore(record) > keepScore(best) ? record : best), records[0]);
}

// Same DOI, or (without a DOI) same title and year.
function duplicateKey(record: ScreeningRecord): { key: string; reason: "doi" | "title" } | null {
  const doi = normalizeDoi(record.doi);
  if (doi) return { key: `doi:${doi}`, reason: "doi" };
  const title = record.title ? normalizeTitle(record.title) : "";
  return title ? { key: `title:${title}|${record.year ?? ""}`, reason: "title" } : null;
}

// The copy that stayed in the list for a record marked as duplicate. Falls back to title and
// year, because one of the copies may have no DOI.
export function findKeptCopy(duplicate: ScreeningRecord, records: ScreeningRecord[]): ScreeningRecord | null {
  const others = records.filter((record) => record.id !== duplicate.id && record.status !== "duplicate");
  const key = duplicateKey(duplicate)?.key;
  let matches = others.filter((record) => duplicateKey(record)?.key === key);
  if (matches.length === 0 && duplicate.title) {
    const title = normalizeTitle(duplicate.title);
    matches = others.filter((record) => record.year === duplicate.year && normalizeTitle(record.title ?? "") === title);
  }
  return matches.length > 0 ? pickRecordToKeep(matches) : null;
}

// Groups records that look like the same paper: same DOI, or (without a DOI) same title and year.
// Records already marked as duplicate are ignored. Nothing is changed here; the caller decides.
export function findDuplicateGroups(records: ScreeningRecord[]): DuplicateGroup[] {
  const buckets = new Map<string, { reason: "doi" | "title"; records: ScreeningRecord[] }>();

  for (const record of records) {
    if (record.status === "duplicate") continue;
    const match = duplicateKey(record);
    if (!match) continue;
    const { key, reason } = match;
    const bucket = buckets.get(key) ?? { reason, records: [] };
    bucket.records.push(record);
    buckets.set(key, bucket);
  }

  return Array.from(buckets.entries())
    .filter(([, bucket]) => bucket.records.length > 1)
    .map(([key, bucket]) => ({ key, reason: bucket.reason, records: bucket.records, keepId: pickRecordToKeep(bucket.records).id }))
    .sort((x, y) => y.records.length - x.records.length || x.key.localeCompare(y.key));
}

// Extra copies that "Find duplicates" would still mark (copies with an article are never marked).
export function countExtraCopies(records: ScreeningRecord[]): number {
  return findDuplicateGroups(records).reduce(
    (total, group) => total + group.records.filter((record) => record.id !== group.keepId && !record.article_id).length,
    0,
  );
}
