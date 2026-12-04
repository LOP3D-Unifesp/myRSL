export type ParsedRecord = {
  title: string | null;
  author: string | null;
  first_author: string | null;
  year: number | null;
  abstract: string | null;
  doi: string | null;
  publication_place: string | null;
  entry_type: string | null;
  keywords: string | null;
  url: string | null;
  document_type: string | null;
  citation_count: number | null;
};

// ── Helpers ──────────────────────────────────────────────────────────────────

// Scopus/WoS exports carry the count as "Cited by: 12" / "Times Cited: 12", or as a bare number
// in a dedicated field. Returns the first count found, or null.
export function extractCitationCount(values: Array<string | null | undefined>): number | null {
  for (const value of values) {
    if (!value) continue;
    const labelled = /(?:cited\s*by|times\s*cited)\s*[:=]?\s*(\d+)/i.exec(value);
    if (labelled) return parseInt(labelled[1], 10);
    if (/^\s*\d+\s*$/.test(value)) return parseInt(value, 10);
  }
  return null;
}

const RIS_TYPES: Record<string, string> = {
  JOUR: "article",
  CONF: "inproceedings",
  CPAPER: "inproceedings",
  BOOK: "book",
  CHAP: "incollection",
  THES: "phdthesis",
  RPRT: "techreport",
};

const normalizeNewlines = (content: string) => content.replace(/\r\n?/g, "\n");

// ── BibTeX ───────────────────────────────────────────────────────────────────

export function parseBibtex(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  const raw = normalizeNewlines(content).split(/(?=@\w+\s*\{)/);
  for (const chunk of raw) {
    if (!/^@\w+\s*\{/i.test(chunk)) continue;
    const entryType = /^@(\w+)\s*\{/i.exec(chunk)?.[1]?.toLowerCase() ?? null;

    const getField = (name: string): string | null => {
      // field = {…} (one level of nested braces), field = "…", or a bare value (year = 2020,)
      const re = new RegExp(
        `\\b${name}\\s*=\\s*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|\\b${name}\\s*=\\s*"([^"]*)"|\\b${name}\\s*=\\s*([\\w.-]+)\\s*[,}\\n]`,
        "i",
      );
      const m = re.exec(chunk);
      const v = m ? (m[1] ?? m[2] ?? m[3] ?? "").replace(/\s+/g, " ").trim() : null;
      return v || null;
    };

    const authorRaw = getField("author");
    const firstAuthor = authorRaw ? authorRaw.split(/\s+and\s+/i)[0]?.trim() ?? null : null;
    const yearStr = getField("year");

    records.push({
      title: getField("title"),
      author: authorRaw,
      first_author: firstAuthor,
      year: yearStr ? parseInt(yearStr, 10) || null : null,
      abstract: getField("abstract"),
      doi: getField("doi"),
      publication_place: getField("journal") ?? getField("booktitle"),
      entry_type: entryType,
      keywords: getField("keywords") ?? getField("author_keywords"),
      url: getField("url"),
      // Scopus states the real type in a `type` field ("Review", "Conference paper"); @ARTICLE is too coarse.
      document_type: getField("document_type") ?? getField("type") ?? entryType,
      citation_count: extractCitationCount([
        getField("times-cited"),
        getField("cited-by"),
        getField("citations"),
        getField("note"),
        getField("annote"),
      ]),
    });
  }
  return records.filter((r) => r.title);
}

// ── NBIB (MEDLINE) ───────────────────────────────────────────────────────────

// A MEDLINE record lists several publication types ("Journal Article", "Review", "Research Support, ...").
// Prefer the one that says what kind of study it is over the generic ones.
const INFORMATIVE_PUBLICATION_TYPE = /review|meta-analysis|case report|clinical trial|randomi[sz]ed|editorial|letter|comment|guideline|book|conference|congress|preprint/i;

export function pickPublicationType(types: string[]): string | null {
  return (
    types.find((type) => INFORMATIVE_PUBLICATION_TYPE.test(type))
    ?? types.find((type) => !/^research support/i.test(type))
    ?? null
  );
}

export function parseNbib(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  const chunks = normalizeNewlines(content).split(/\n\n+/);

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;

    // Index lines by tag; lines starting with 6 spaces continue the previous value
    const tagged: Record<string, string[]> = {};
    let lastTag: string | null = null;
    for (const line of chunk.split("\n")) {
      const m = /^([A-Z]{2,4})\s*-\s+(.*)/.exec(line);
      if (m) {
        lastTag = m[1];
        (tagged[lastTag] ??= []).push(m[2].trim());
      } else if (lastTag && /^\s{6}\S/.test(line)) {
        const values = tagged[lastTag];
        values[values.length - 1] = `${values[values.length - 1]} ${line.trim()}`;
      }
    }

    const single = (tag: string) => tagged[tag]?.[0] ?? null;
    const joined = (tag: string) => tagged[tag]?.join(", ") ?? null;

    // DOI is in AID lines like "10.xxx/yyy [doi]"
    const doi = (tagged["AID"] ?? []).map((l) => /^(.+?)\s*\[doi\]/i.exec(l)?.[1]?.trim()).find(Boolean) ?? null;

    const dp = single("DP");
    const pmid = single("PMID");

    records.push({
      title: single("TI"),
      author: joined("AU"),
      first_author: tagged["FAU"]?.[0] ?? tagged["AU"]?.[0] ?? null,
      year: dp ? parseInt(dp, 10) || null : null,
      abstract: single("AB"),
      doi,
      publication_place: single("JT") ?? single("TA") ?? single("SO"),
      entry_type: null,
      keywords: joined("OT") ?? joined("MH"),
      url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null,
      document_type: pickPublicationType(tagged["PT"] ?? []),
      citation_count: null,
    });
  }

  return records.filter((r) => r.title);
}

// ── RIS ──────────────────────────────────────────────────────────────────────

export function parseRis(content: string): ParsedRecord[] {
  const records: ParsedRecord[] = [];
  const chunks = normalizeNewlines(content).split(/\nER\s*-\s*\n?/);

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;

    const tagged: Record<string, string[]> = {};
    for (const line of chunk.split("\n")) {
      const m = /^([A-Z][A-Z0-9])\s+-\s+(.+)/.exec(line.trimEnd());
      if (m) (tagged[m[1]] ??= []).push(m[2].trim());
    }

    const single = (tag: string) => tagged[tag]?.[0] ?? null;
    const joined = (tag: string) => tagged[tag]?.join(", ") ?? null;

    const pyRaw = single("PY") ?? single("Y1");
    const type = single("TY");

    records.push({
      title: single("TI") ?? single("T1"),
      author: joined("AU") ?? joined("A1"),
      first_author: tagged["AU"]?.[0] ?? tagged["A1"]?.[0] ?? null,
      year: pyRaw ? parseInt(pyRaw.substring(0, 4), 10) || null : null,
      abstract: single("AB") ?? single("N2"),
      doi: single("DO"),
      publication_place: single("JO") ?? single("JF") ?? single("T2"),
      entry_type: null,
      keywords: joined("KW"),
      url: single("UR"),
      document_type: type ? RIS_TYPES[type.toUpperCase()] ?? type.toLowerCase() : null,
      citation_count: extractCitationCount([single("TC"), ...(tagged["N1"] ?? [])]),
    });
  }

  return records.filter((r) => r.title);
}

export function detectAndParse(content: string, filename: string): ParsedRecord[] {
  const ext = filename.split(".").pop()?.toLowerCase();
  const trimmed = content.trimStart();
  if (ext === "bib" || trimmed.startsWith("@")) return parseBibtex(content);
  if (ext === "nbib" || /^(PMID|TI|AU|AB)\s*-/m.test(trimmed.substring(0, 300))) return parseNbib(content);
  if (ext === "ris" || /^TY\s+-/m.test(trimmed)) return parseRis(content);
  return parseBibtex(content);
}
