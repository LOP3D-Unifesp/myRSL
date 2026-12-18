import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { findDuplicateGroups, normalizeTitle, pickRecordToKeep, findKeptCopy } from "@/lib/screening-duplicates";

const rec = (overrides: Record<string, unknown>) =>
  ({ id: "r", title: "Title", doi: null, year: 2020, status: "unclassified", article_id: null, abstract: null, citation_count: null, source_database: "ACM", ...overrides }) as never;

describe("normalizeTitle", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(normalizeTitle("A  Study: of EMG!")).toBe("a study of emg");
  });
});

describe("findDuplicateGroups", () => {
  it("groups by DOI even with a URL prefix and different case", () => {
    const groups = findDuplicateGroups([
      rec({ id: "a", doi: "10.1/ABC" }),
      rec({ id: "b", doi: "https://doi.org/10.1/abc", source_database: "Scopus" }),
      rec({ id: "c", doi: "10.1/other" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe("doi");
    expect(groups[0].records.map((r) => r.id).sort()).toEqual(["a", "b"]);
  });

  it("groups by title and year when there is no DOI, but not across years", () => {
    const groups = findDuplicateGroups([
      rec({ id: "a", title: "Same title." }),
      rec({ id: "b", title: "same title" }),
      rec({ id: "c", title: "Same title", year: 2019 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe("title");
    expect(groups[0].records.map((r) => r.id).sort()).toEqual(["a", "b"]);
  });

  it("ignores records already marked as duplicate", () => {
    const groups = findDuplicateGroups([rec({ id: "a", doi: "10.1/x" }), rec({ id: "b", doi: "10.1/x", status: "duplicate" })]);
    expect(groups).toHaveLength(0);
  });
});

describe("pickRecordToKeep", () => {
  it("prefers a linked article, then accepted, then richer metadata", () => {
    expect(pickRecordToKeep([rec({ id: "a", abstract: "x" }), rec({ id: "b", article_id: "art" })]).id).toBe("b");
    expect(pickRecordToKeep([rec({ id: "a", abstract: "x" }), rec({ id: "b", status: "accepted" })]).id).toBe("b");
    expect(pickRecordToKeep([rec({ id: "a" }), rec({ id: "b", abstract: "x", citation_count: 3 })]).id).toBe("b");
  });
});

describe("findKeptCopy", () => {
  const row = (id: string, values: Record<string, unknown>) =>
    ({ id, status: "unclassified", doi: null, title: "A study", year: 2020, article_id: null, abstract: null, citation_count: null, ...values }) as never;

  it("finds the remaining copy by DOI, or by title and year when a copy has no DOI", () => {
    const records = [row("dup", { status: "duplicate", doi: "10.1/a" }), row("kept", { doi: "https://doi.org/10.1/A" })];
    expect(findKeptCopy(records[0], records)).toMatchObject({ id: "kept" });

    const mixed = [row("dup", { status: "duplicate", doi: "10.1/a" }), row("kept", { title: "A Study." })];
    expect(findKeptCopy(mixed[0], mixed)).toMatchObject({ id: "kept" });
  });

  it("returns nothing when every copy was marked", () => {
    const records = [row("a", { status: "duplicate" }), row("b", { status: "duplicate" })];
    expect(findKeptCopy(records[0], records)).toBeNull();
  });
});
