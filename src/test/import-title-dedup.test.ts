import { describe, expect, it } from "vitest";
import { isSameTitleRecord } from "@/lib/import-protocol-file";

const scopus = (id: string) => `https://www.scopus.com/pages/publications/${id}?origin=resultslist`;

describe("isSameTitleRecord", () => {
  it("is not a duplicate when nothing with that title exists yet", () => {
    expect(isSameTitleRecord(undefined, scopus("1"))).toBe(false);
    expect(isSameTitleRecord([], scopus("1"))).toBe(false);
  });

  it("treats the same source record as a duplicate, ignoring tracking parameters", () => {
    expect(isSameTitleRecord([scopus("105020069636").replace(/\?.*$/, "")], scopus("105020069636"))).toBe(true);
  });

  it("recognises the same Scopus record in its old and new link formats", () => {
    const old = "https://www.scopus.com/inward/record.uri?eid=2-s2.0-85162988177&partnerID=40&md5=abc";
    expect(isSameTitleRecord([old], scopus("85162988177"))).toBe(true);
    expect(isSameTitleRecord([old], scopus("85162988178"))).toBe(false);
  });

  it("keeps proceedings volumes with the same title but different source ids", () => {
    const known = [scopus("105020069636").replace(/\?.*$/, ""), scopus("105014431252").replace(/\?.*$/, "")];
    expect(isSameTitleRecord(known, scopus("105015621418"))).toBe(false);
  });

  it("falls back to the title alone when either side has no URL", () => {
    expect(isSameTitleRecord([null], scopus("1"))).toBe(true);
    expect(isSameTitleRecord([scopus("1")], null)).toBe(true);
  });
});
