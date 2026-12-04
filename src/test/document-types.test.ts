import { describe, expect, it } from "vitest";
import { categoryLabel, documentCategory, documentCategoryLabel, isDocumentCategory, sortCategories } from "@/lib/document-types";
import { openAlexDocumentType } from "@/lib/openalex";
import { parseBibtex, parseNbib, pickPublicationType } from "@/lib/bib-parsers";

describe("documentCategory", () => {
  it.each([
    ["article", "article"],
    ["Journal Article", "article"],
    ["Review", "review"],
    ["Systematic Review", "review"],
    ["Conference paper", "conference_paper"],
    ["Conference", "conference_paper"],
    ["inproceedings", "conference_paper"],
    ["proceedings", "proceedings"],
    ["Conference review", "proceedings"],
    ["Book chapter", "book_chapter"],
    ["book", "book"],
    ["Case Reports", "case_report"],
    ["Randomized Controlled Trial", "clinical_trial"],
    ["Note", "raw:note"],
    ["Data  paper", "raw:data paper"],
    [null, "unspecified"],
    ["  ", "unspecified"],
  ])("%s -> %s", (raw, expected) => {
    expect(documentCategory(raw)).toBe(expected);
  });
});

describe("unrecognized types keep their own name", () => {
  it("labels and orders them after the known groups", () => {
    expect(categoryLabel(documentCategory("Note"))).toBe("Note");
    expect(categoryLabel(documentCategory("data paper"))).toBe("Data paper");
    expect(documentCategoryLabel("Comparative Study")).toBe("Comparative study");
    expect(isDocumentCategory("raw:note")).toBe(true);
    expect(isDocumentCategory("nonsense")).toBe(false);
    expect(sortCategories(["raw:note", "unspecified", "raw:data paper", "review", "article"])).toEqual([
      "article",
      "review",
      "unspecified",
      "raw:data paper",
      "raw:note",
    ]);
  });
});

describe("openAlexDocumentType", () => {
  it("maps OpenAlex work types to the wording used for imported files", () => {
    expect(openAlexDocumentType("proceedings-article")).toBe("conference paper");
    expect(openAlexDocumentType("book-chapter")).toBe("book chapter");
    expect(openAlexDocumentType("review")).toBe("review");
    expect(openAlexDocumentType("preprint")).toBe("preprint");
    expect(openAlexDocumentType(null)).toBeNull();
    expect(documentCategory(openAlexDocumentType("proceedings-article"))).toBe("conference_paper");
  });
});

describe("document type parsing", () => {
  it("reads the Scopus type field instead of the coarse entry type", () => {
    const [record] = parseBibtex("@ARTICLE{a,\n\ttitle = {Some review},\n\ttype = {Review},\n\tyear = {2024},\n}");
    expect(record.document_type).toBe("Review");
    expect(record.entry_type).toBe("article");
  });

  it("falls back to the entry type when there is no type field", () => {
    const [record] = parseBibtex("@inproceedings{a,\n  title = {Paper},\n  year = {2020},\n}");
    expect(record.document_type).toBe("inproceedings");
  });

  it("picks the informative PubMed publication type", () => {
    expect(pickPublicationType(["Journal Article", "Research Support, N.I.H., Extramural", "Review"])).toBe("Review");
    expect(pickPublicationType(["Research Support, U.S. Gov't", "Journal Article"])).toBe("Journal Article");
    expect(pickPublicationType([])).toBeNull();
  });

  it("uses it for NBIB records", () => {
    const [record] = parseNbib("PMID- 1\nTI  - A study\nPT  - Journal Article\nPT  - Case Reports\nDP  - 2020\n");
    expect(record.document_type).toBe("Case Reports");
  });
});
