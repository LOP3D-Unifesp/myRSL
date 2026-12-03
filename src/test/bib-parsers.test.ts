import { describe, expect, it } from "vitest";
import { detectAndParse, extractCitationCount, parseBibtex, parseNbib, parseRis } from "@/lib/bib-parsers";

describe("extractCitationCount", () => {
  it("reads labelled and bare counts", () => {
    expect(extractCitationCount(["Cited by: 12"])).toBe(12);
    expect(extractCitationCount([null, "Times Cited: 7"])).toBe(7);
    expect(extractCitationCount(["34"])).toBe(34);
    expect(extractCitationCount(["no numbers", undefined])).toBeNull();
  });
});

describe("parseBibtex", () => {
  it("extracts keywords, url, type, citations and bare years", () => {
    const [r] = parseBibtex(`@article{a1,
  title = {A {Great} Study},
  author = {Doe, Jane and Roe, Rick},
  year = 2021,
  doi = {10.1/abc},
  journal = {J Test},
  keywords = {prosthesis; children},
  url = {https://x.org/1},
  note = {Cited by: 15},
  abstract = {Line one
   line two}
}`);
    expect(r.title).toBe("A {Great} Study");
    expect(r.year).toBe(2021);
    expect(r.keywords).toBe("prosthesis; children");
    expect(r.url).toBe("https://x.org/1");
    expect(r.document_type).toBe("article");
    expect(r.citation_count).toBe(15);
    expect(r.abstract).toBe("Line one line two");
  });
});

describe("parseNbib", () => {
  it("joins continuation lines and builds the PubMed url", () => {
    const [r] = parseNbib(`PMID- 123
TI  - A long title that
      continues here
AB  - First part
      second part
DP  - 2020 Jan
AID - 10.1/xyz [doi]
OT  - alpha
OT  - beta
PT  - Journal Article
JT  - Journal`);
    expect(r.title).toBe("A long title that continues here");
    expect(r.abstract).toBe("First part second part");
    expect(r.keywords).toBe("alpha, beta");
    expect(r.url).toBe("https://pubmed.ncbi.nlm.nih.gov/123/");
    expect(r.document_type).toBe("Journal Article");
    expect(r.doi).toBe("10.1/xyz");
  });
});

describe("parseRis", () => {
  it("reads keywords, url, type and citation notes with CRLF", () => {
    const [r] = parseRis("TY  - JOUR\r\nTI  - Title\r\nKW  - a\r\nKW  - b\r\nUR  - https://u.org\r\nN1  - Cited By: 9\r\nER  - \r\n");
    expect(r.keywords).toBe("a, b");
    expect(r.url).toBe("https://u.org");
    expect(r.document_type).toBe("article");
    expect(r.citation_count).toBe(9);
  });
});

describe("detectAndParse", () => {
  it("falls back by content sniffing", () => {
    expect(detectAndParse("TY  - JOUR\nTI  - T\nER  - \n", "x.txt")).toHaveLength(1);
  });
});
