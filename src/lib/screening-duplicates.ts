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

// Groups records that look like the same paper: same DOI, or (without a DOI) same title and year.
// Records already marked as duplicate are ignored. Nothing is changed here; the caller decides.
export function findDuplicateGroups(records: ScreeningRecord[]): DuplicateGroup[] {
  const buckets = new Map<string, { reason: "doi" | "title"; records: ScreeningRecord[] }>();

  for (const record of records) {
    if (record.status === "duplicate") continue;
    const doi = normalizeDoi(record.doi);
    let key: string | null = null;
    let reason: "doi" | "title" = "doi";
    if (doi) key = `doi:${doi}`;
    else if (record.title) {
      const title = normalizeTitle(record.title);
      if (title) {
        key = `title:${title}|${record.year ?? ""}`;
        reason = "title";
      }
    }
    if (!key) continue;
    const bucket = buckets.get(key) ?? { reason, records: [] };
    bucket.records.push(record);
    buckets.set(key, bucket);
  }

  return Array.from(buckets.entries())
    .filter(([, bucket]) => bucket.records.length > 1)
    .map(([key, bucket]) => ({ key, reason: bucket.reason, records: bucket.records, keepId: pickRecordToKeep(bucket.records).id }))
    .sort((x, y) => y.records.length - x.records.length || x.key.localeCompare(y.key));
}
