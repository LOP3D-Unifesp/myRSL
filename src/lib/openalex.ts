export type OpenAlexWork = {
  doi: string;
  citation_count: number;
  abstract: string | null;
};

const OPENALEX_WORKS_URL = "https://api.openalex.org/works";
const BATCH_SIZE = 50;

// OpenAlex ships abstracts as an inverted index ({ word: [positions] }); rebuild the text.
export function rebuildAbstract(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word;
  }
  const text = words.filter((word) => word !== undefined).join(" ").trim();
  return text || null;
}

type OpenAlexResponse = {
  results?: Array<{
    doi?: string | null;
    cited_by_count?: number | null;
    abstract_inverted_index?: Record<string, number[]> | null;
  }>;
};

// DOIs must already be normalized (lowercase, no URL prefix). Returns works keyed by DOI.
export async function fetchOpenAlexWorks(dois: string[]): Promise<Map<string, OpenAlexWork>> {
  const found = new Map<string, OpenAlexWork>();
  const unique = Array.from(new Set(dois));

  for (let i = 0; i < unique.length; i += BATCH_SIZE) {
    const batch = unique.slice(i, i + BATCH_SIZE);
    const params = new URLSearchParams({
      filter: `doi:${batch.join("|")}`,
      "per-page": String(BATCH_SIZE),
      select: "doi,cited_by_count,abstract_inverted_index",
    });
    const response = await fetch(`${OPENALEX_WORKS_URL}?${params.toString()}`);
    if (!response.ok) throw new Error(`OpenAlex responded with ${response.status}`);
    const body = (await response.json()) as OpenAlexResponse;

    for (const work of body.results ?? []) {
      const doi = work.doi?.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
      if (!doi || work.cited_by_count == null) continue;
      found.set(doi, {
        doi,
        citation_count: work.cited_by_count,
        abstract: rebuildAbstract(work.abstract_inverted_index),
      });
    }
  }

  return found;
}
