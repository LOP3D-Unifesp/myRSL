import { supabase } from "@/integrations/supabase/client";
import { requireActiveReviewId } from "@/lib/active-review";
import { inActiveReview } from "@/lib/articles";
import { sanitizeArticleWriteInput } from "@/lib/article-schemas";
import type { Database } from "@/integrations/supabase/types";

export type ImportResult = {
  total: number;
  imported: number;
  skipped: number;
  crossdb: number;
};

type ParsedRecord = {
  title: string | null;
  author: string | null;
  first_author: string | null;
  year: number | null;
  abstract: string | null;
  doi: string | null;
  publication_place: string | null;
};

// ── Parsers ──────────────────────────────────────────────────────────────────

function parseBibtex(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  // Split on entry starts, keeping the delimiter
  const raw = content.split(/(?=@\w+\s*\{)/);
  for (const chunk of raw) {
    if (!/@\w+\s*\{/.test(chunk)) continue;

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

  // 2. Fetch existing articles' doi + source_database for this review
  const { data: existing, error: existingError } = await inActiveReview(
    supabase.from("articles").select("doi, source_database"),
  );
  if (existingError) throw existingError;

  type ExistingRow = { doi: string | null; source_database: string | null };
  const existingRows = (existing ?? []) as ExistingRow[];

  // Build a set of "doi|source_database" for quick same-source lookup
  const sameSourceSet = new Set<string>();
  const anySourceSet = new Set<string>();
  for (const row of existingRows) {
    if (row.doi) {
      sameSourceSet.add(`${row.doi.toLowerCase()}|${(row.source_database ?? '').toLowerCase()}`);
      anySourceSet.add(row.doi.toLowerCase());
    }
  }

  // 3. Categorize
  const toInsert: Array<Database["public"]["Tables"]["articles"]["Insert"]> = [];
  let skipped = 0;
  let crossdb = 0;

  for (const rec of parsed) {
    const doiKey = rec.doi?.trim().toLowerCase() ?? null;

    if (doiKey) {
      const sameKey = `${doiKey}|${databaseName.toLowerCase()}`;
      if (sameSourceSet.has(sameKey)) {
        skipped++;
        continue;
      }
      if (anySourceSet.has(doiKey)) {
        crossdb++;
      }
    }

    toInsert.push(sanitizeArticleWriteInput({
      title: rec.title,
      author: rec.author,
      first_author: rec.first_author,
      year: rec.year,
      abstract: rec.abstract,
      doi: rec.doi ?? null,
      publication_place: rec.publication_place,
      source_database: databaseName,
      is_draft: false,
    }) as Database["public"]["Tables"]["articles"]["Insert"] & {
      user_id: string;
      review_id: string;
    });
  }

  // Attach user_id and review_id to each record
  const insertPayload = toInsert.map((r) => ({ ...r, user_id: user.id, review_id: reviewId }));

  // 4. Bulk insert articles (in batches of 200 to stay within Supabase limits)
  const BATCH = 200;
  for (let i = 0; i < insertPayload.length; i += BATCH) {
    const batch = insertPayload.slice(i, i + BATCH);
    const { error: insertError } = await supabase.from("articles").insert(batch);
    if (insertError) throw insertError;
  }

  // 5. Upload file to storage
  const storagePath = `${user.id}/${reviewId}/${databaseId}/${Date.now()}_${file.name}`;
  const { error: uploadError } = await supabase.storage
    .from("protocol-files")
    .upload(storagePath, file, { upsert: false });
  if (uploadError) throw uploadError;

  // 6. Record the import
  const result: ImportResult = {
    total: parsed.length,
    imported: toInsert.length,
    skipped,
    crossdb,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: recordError } = await (supabase as any)
    .from("protocol_database_files")
    .insert({
      review_id: reviewId,
      database_id: databaseId,
      user_id: user.id,
      file_name: file.name,
      storage_path: storagePath,
      file_type: guessFileType(file.name),
      records_total: result.total,
      records_imported: result.imported,
      records_skipped: result.skipped,
      records_crossdb: result.crossdb,
    });
  if (recordError) throw recordError;

  return result;
}
