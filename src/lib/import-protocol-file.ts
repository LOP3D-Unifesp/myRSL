import { supabase } from "@/integrations/supabase/client";
import { requireActiveReviewId } from "@/lib/active-review";
import { inActiveReview } from "@/lib/articles";
import type { Database } from "@/integrations/supabase/types";
import { detectAndParse } from "@/lib/bib-parsers";
import { normalizeDoi } from "@/lib/doi";
import { normalizeTitle } from "@/lib/screening-duplicates";

export type ImportResult = {
  total: number;
  imported: number;
  skipped: number;
  crossdb: number;
  by_type: Record<string, number>;
  file_id: string;
  storage_path: string;
};

function guessFileType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'bib') return 'bibtex';
  if (ext === 'nbib') return 'nbib';
  if (ext === 'ris') return 'ris';
  if (ext === 'csv') return 'csv';
  return 'other';
}

// The record's page on the source (e.g. a Scopus record id) without tracking parameters.
function normalizeSourceUrl(url: string | null | undefined): string | null {
  // Scopus links the same record in two formats: ...record.uri?eid=2-s2.0-<id> and .../publications/<id>
  const scopusId = /eid=2-s2\.0-(\d+)/i.exec(url ?? "")?.[1] ?? /scopus\.com\/pages\/publications\/(\d+)/i.exec(url ?? "")?.[1];
  if (scopusId) return `scopus:${scopusId}`;
  const clean = (url ?? "").trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "");
  return clean || null;
}

// Records without a DOI that share a title are only the same record when their source URLs do not
// disagree: proceedings volumes ("CBEB 2024", vol. 125/126/127) share a title but not an identifier.
export function isSameTitleRecord(knownUrls: Array<string | null> | undefined, url: string | null | undefined): boolean {
  if (!knownUrls || knownUrls.length === 0) return false;
  const incoming = normalizeSourceUrl(url);
  return knownUrls.some((known) => {
    const normalized = normalizeSourceUrl(known);
    return normalized === null || incoming === null || normalized === incoming;
  });
}

// ── Main export ───────────────────────────────────────────────────────────────

export async function importProtocolFile(
  file: File,
  databaseId: string,
  databaseName: string,
): Promise<ImportResult> {
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) throw new Error("Not authenticated");
  const reviewId = requireActiveReviewId();

  // 1. Parse
  const content = await file.text();
  const parsed = detectAndParse(content, file.name);
  if (parsed.length === 0) {
    throw new Error(
      "No records found in this file. Use BibTeX, RIS or NBIB (on PubMed choose Save > Format: PubMed). Text summaries and CSV are not supported.",
    );
  }

  // 2. Fetch existing screening records' doi + title + source_database for dedup
  const { data: existing, error: existingError } = await inActiveReview(
    supabase.from("screening_records").select("doi, title, url, source_database"),
  );
  if (existingError) throw existingError;

  type ExistingRow = { doi: string | null; title: string | null; url: string | null; source_database: string | null };
  const existingRows = (existing ?? []) as ExistingRow[];

  // Build sets for dedup:
  //   sameSourceSet: "doi|source" — exact duplicate in same DB
  //   titlesBySource: titles (with their source URL) per DB, for records without a DOI
  //   anySourceSet:  doi alone — same paper from another DB (cross-db)
  const sameSourceSet = new Set<string>();
  const anySourceSet = new Set<string>();
  const titlesBySource = new Map<string, Array<string | null>>();
  const addTitle = (titleKey: string, src: string, url: string | null | undefined) => {
    const key = `${titleKey}|${src}`;
    titlesBySource.set(key, [...(titlesBySource.get(key) ?? []), normalizeSourceUrl(url)]);
  };
  for (const row of existingRows) {
    const src = (row.source_database ?? '').toLowerCase();
    const rowDoi = normalizeDoi(row.doi);
    if (rowDoi) {
      sameSourceSet.add(`doi:${rowDoi}|${src}`);
      anySourceSet.add(rowDoi);
    }
    if (row.title) addTitle(normalizeTitle(row.title), src, row.url);
  }

  // 3. Categorize
  type ScreeningInsert = Database["public"]["Tables"]["screening_records"]["Insert"];
  const toInsert: ScreeningInsert[] = [];
  let skipped = 0;
  let crossdb = 0;
  const by_type: Record<string, number> = {};

  for (const rec of parsed) {
    const doiKey = normalizeDoi(rec.doi);
    const titleKey = rec.title ? normalizeTitle(rec.title) : null;
    const src = databaseName.toLowerCase();
    if (rec.entry_type) by_type[rec.entry_type] = (by_type[rec.entry_type] ?? 0) + 1;

    // Skip if already exists in this same database (by DOI or title)
    if (doiKey && sameSourceSet.has(`doi:${doiKey}|${src}`)) { skipped++; continue; }
    if (!doiKey && titleKey && isSameTitleRecord(titlesBySource.get(`${titleKey}|${src}`), rec.url)) { skipped++; continue; }

    if (doiKey && anySourceSet.has(doiKey)) {
      crossdb++;
    }

    // Register this record so duplicates inside the same file are also skipped
    if (doiKey) { sameSourceSet.add(`doi:${doiKey}|${src}`); anySourceSet.add(doiKey); }
    else if (titleKey) addTitle(titleKey, src, rec.url);

    toInsert.push({
      review_id: reviewId,
      source_database: databaseName,
      title: rec.title,
      authors: rec.author ?? null,
      year: rec.year ?? null,
      abstract: rec.abstract ?? null,
      doi: doiKey,
      journal: rec.publication_place ?? null,
      keywords: rec.keywords ?? null,
      url: rec.url ?? null,
      document_type: rec.document_type ?? null,
      citation_count: rec.citation_count ?? null,
      citation_source: rec.citation_count != null ? "file" : null,
      status: "unclassified",
    });
  }

  // 4. Upload file to storage
  const storagePath = `${user.id}/${reviewId}/${databaseId}/${Date.now()}_${file.name}`;
  const { error: uploadError } = await supabase.storage
    .from("protocol-files")
    .upload(storagePath, file, { upsert: false });
  if (uploadError) throw uploadError;

  // 5. Record the import first so we have the file id to stamp on screening records
  const { data: fileRecord, error: recordError } = await supabase
    .from("protocol_database_files")
    .insert({
      review_id: reviewId,
      database_id: databaseId,
      user_id: user.id,
      file_name: file.name,
      storage_path: storagePath,
      file_type: guessFileType(file.name),
      records_total: parsed.length,
      records_imported: toInsert.length,
      records_skipped: skipped,
      records_crossdb: crossdb,
    })
    .select("id")
    .single();
  if (recordError) throw recordError;

  // 6. Bulk insert screening records with source_file_id (in batches of 200)
  const BATCH = 200;
  for (let i = 0; i < toInsert.length; i += BATCH) {
    const batch = toInsert.slice(i, i + BATCH).map((r) => ({ ...r, source_file_id: fileRecord.id }));
    const { error: insertError } = await supabase.from("screening_records").insert(batch);
    if (insertError) throw insertError;
  }

  return {
    total: parsed.length,
    imported: toInsert.length,
    skipped,
    crossdb,
    by_type,
    file_id: fileRecord.id,
    storage_path: storagePath,
  };
}
