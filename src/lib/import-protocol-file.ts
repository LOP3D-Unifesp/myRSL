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
    supabase.from("screening_records").select("doi, title, source_database"),
  );
  if (existingError) throw existingError;

  type ExistingRow = { doi: string | null; title: string | null; source_database: string | null };
  const existingRows = (existing ?? []) as ExistingRow[];

  // Build sets for dedup:
  //   sameSourceSet: "doi|source" or "title|source" — exact duplicate in same DB
  //   anySourceSet:  doi alone — same paper from another DB (cross-db)
  const sameSourceSet = new Set<string>();
  const anySourceSet = new Set<string>();
  for (const row of existingRows) {
    const src = (row.source_database ?? '').toLowerCase();
    const rowDoi = normalizeDoi(row.doi);
    if (rowDoi) {
      sameSourceSet.add(`doi:${rowDoi}|${src}`);
      anySourceSet.add(rowDoi);
    }
    if (row.title) {
      sameSourceSet.add(`title:${normalizeTitle(row.title)}|${src}`);
    }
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
    if (!doiKey && titleKey && sameSourceSet.has(`title:${titleKey}|${src}`)) { skipped++; continue; }

    if (doiKey && anySourceSet.has(doiKey)) {
      crossdb++;
    }

    // Register this record so duplicates inside the same file are also skipped
    if (doiKey) { sameSourceSet.add(`doi:${doiKey}|${src}`); anySourceSet.add(doiKey); }
    else if (titleKey) sameSourceSet.add(`title:${titleKey}|${src}`);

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

  // "Results" is what the database search returned; a file with more records proves it was higher.
  const { error: resultsError } = await supabase
    .from("protocol_databases")
    .update({ results_count: parsed.length })
    .eq("id", databaseId)
    .or(`results_count.is.null,results_count.lt.${parsed.length}`);
  if (resultsError) throw resultsError;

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
