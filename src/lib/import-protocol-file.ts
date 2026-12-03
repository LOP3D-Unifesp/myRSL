import { supabase } from "@/integrations/supabase/client";
import { requireActiveReviewId } from "@/lib/active-review";
import { inActiveReview } from "@/lib/articles";
import type { Database } from "@/integrations/supabase/types";

export type ImportResult = {
  total: number;
  imported: number;
  skipped: number;
  crossdb: number;
  by_type: Record<string, number>;
  file_id: string;
  storage_path: string;
};

type ParsedRecord = {
  title: string | null;
  author: string | null;
  first_author: string | null;
  year: number | null;
  abstract: string | null;
  doi: string | null;
  publication_place: string | null;
  entry_type: string | null;
};

// ── Parsers ──────────────────────────────────────────────────────────────────

function parseBibtex(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  const raw = content.split(/(?=@\w+\s*\{)/);
  for (const chunk of raw) {
    if (!/^@\w+\s*\{/i.test(chunk)) continue;
    const entryType = /^@(\w+)\s*\{/i.exec(chunk)?.[1]?.toLowerCase() ?? null;

    const getField = (name: string): string | null => {
      // Matches field = {…} with one level of nested braces, or field = "…"
      const re = new RegExp(`\\b${name}\\s*=\\s*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|\\b${name}\\s*=\\s*"([^"]*)"`, 'i');
      const m = re.exec(chunk);
      const v = m ? (m[1] ?? m[2] ?? '').replace(/\s+/g, ' ').trim() : null;
      return v || null;
    };

    const authorRaw = getField('author');
    const firstAuthor = authorRaw ? authorRaw.split(/\s+and\s+/i)[0]?.trim() ?? null : null;
    const yearStr = getField('year');

    records.push({
      title: getField('title'),
      author: authorRaw,
      first_author: firstAuthor,
      year: yearStr ? (parseInt(yearStr, 10) || null) : null,
      abstract: getField('abstract'),
      doi: getField('doi'),
      publication_place: getField('journal') ?? getField('booktitle'),
      entry_type: entryType,
    });
  }
  return records.filter((r) => r.title);
}

function parseNbib(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  // MEDLINE/NBIB records are separated by blank lines; each record may also start with PMID-
  const chunks = content.split(/\n\n+/);

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    const lines = chunk.split('\n');

    // Index lines by tag
    const tagged: Record<string, string[]> = {};
    for (const line of lines) {
      const m = /^([A-Z]{2,4})\s*-\s+(.*)/.exec(line);
      if (m) {
        const tag = m[1];
        const val = m[2].trim();
        (tagged[tag] ??= []).push(val);
      }
    }

    const single = (tag: string) => tagged[tag]?.[0] ?? null;
    const joined = (tag: string) => tagged[tag]?.join(', ') ?? null;

    // DOI is in AID lines like "10.xxx/yyy [doi]"
    const aidLines = tagged['AID'] ?? [];
    const doi = aidLines.map((l) => /^(.+?)\s*\[doi\]/i.exec(l)?.[1]?.trim()).find(Boolean) ?? null;

    const dp = single('DP');
    const year = dp ? (parseInt(dp, 10) || null) : null;

    const authors = joined('AU');
    const firstAuthor = tagged['FAU']?.[0] ?? tagged['AU']?.[0] ?? null;

    records.push({
      title: single('TI'),
      author: authors,
      first_author: firstAuthor,
      year,
      abstract: single('AB'),
      doi,
      publication_place: single('JT') ?? single('TA') ?? single('SO'),
      entry_type: null,
    });
  }

  return records.filter((r) => r.title);
}

function parseRis(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  const chunks = content.split(/\nER\s*-\s*\n?/);

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    const lines = chunk.split('\n');

    const tagged: Record<string, string[]> = {};
    for (const line of lines) {
      const m = /^([A-Z][A-Z0-9])\s+-\s+(.+)/.exec(line.trimEnd());
      if (m) {
        (tagged[m[1]] ??= []).push(m[2].trim());
      }
    }

    const single = (tag: string) => tagged[tag]?.[0] ?? null;
    const joined = (tag: string) => tagged[tag]?.join(', ') ?? null;

    const pyRaw = single('PY') ?? single('Y1');
    const year = pyRaw ? (parseInt(pyRaw.substring(0, 4), 10) || null) : null;
    const authors = joined('AU') ?? joined('A1');
    const firstAuthor = tagged['AU']?.[0] ?? tagged['A1']?.[0] ?? null;

    records.push({
      title: single('TI') ?? single('T1'),
      author: authors,
      first_author: firstAuthor,
      year,
      abstract: single('AB') ?? single('N2'),
      doi: single('DO'),
      publication_place: single('JO') ?? single('JF') ?? single('T2'),
      entry_type: null,
    });
  }

  return records.filter((r) => r.title);
}

function detectAndParse(content: string, filename: string): ParsedRecord[] {
  const ext = filename.split('.').pop()?.toLowerCase();
  const trimmed = content.trimStart();
  if (ext === 'bib' || trimmed.startsWith('@')) return parseBibtex(content);
  if (ext === 'nbib' || /^(PMID|TI|AU|AB)\s*-/m.test(trimmed.substring(0, 300))) return parseNbib(content);
  if (ext === 'ris' || /^TY\s+-/m.test(trimmed)) return parseRis(content);
  // Try BibTeX as fallback
  return parseBibtex(content);
}

function guessFileType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'bib') return 'bibtex';
  if (ext === 'nbib') return 'nbib';
  if (ext === 'ris') return 'ris';
  if (ext === 'csv') return 'csv';
  return 'other';
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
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
    if (row.doi) {
      sameSourceSet.add(`doi:${row.doi.toLowerCase()}|${src}`);
      anySourceSet.add(row.doi.toLowerCase());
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
    const doiKey = rec.doi?.trim().toLowerCase() ?? null;
    const titleKey = rec.title ? normalizeTitle(rec.title) : null;
    const src = databaseName.toLowerCase();
    if (rec.entry_type) by_type[rec.entry_type] = (by_type[rec.entry_type] ?? 0) + 1;

    // Skip if already exists in this same database (by DOI or title)
    if (doiKey && sameSourceSet.has(`doi:${doiKey}|${src}`)) { skipped++; continue; }
    if (!doiKey && titleKey && sameSourceSet.has(`title:${titleKey}|${src}`)) { skipped++; continue; }

    if (doiKey && anySourceSet.has(doiKey)) {
      crossdb++;
    }

    toInsert.push({
      review_id: reviewId,
      source_database: databaseName,
      title: rec.title,
      authors: rec.author ?? null,
      year: rec.year ?? null,
      abstract: rec.abstract ?? null,
      doi: rec.doi ?? null,
      journal: rec.publication_place ?? null,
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
