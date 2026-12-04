import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOpenAlexWorks, rebuildAbstract } from "@/lib/openalex";

describe("rebuildAbstract", () => {
  it("orders words by position", () => {
    expect(rebuildAbstract({ world: [1], Hello: [0], again: [2] })).toBe("Hello world again");
  });
  it("returns null for empty input", () => {
    expect(rebuildAbstract(null)).toBeNull();
    expect(rebuildAbstract({})).toBeNull();
  });
});

describe("fetchOpenAlexWorks", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("maps results by normalized DOI and skips works without a count", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          { doi: "https://doi.org/10.1/ABC", cited_by_count: 5, abstract_inverted_index: { Hi: [0] }, type: "proceedings-article" },
          { doi: "https://doi.org/10.1/none", cited_by_count: null },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const works = await fetchOpenAlexWorks(["10.1/abc", "10.1/abc", "10.1/none"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(works.get("10.1/abc")).toEqual({ doi: "10.1/abc", citation_count: 5, abstract: "Hi", document_type: "conference paper" });
    expect(works.has("10.1/none")).toBe(false);
  });

  it("throws when the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(fetchOpenAlexWorks(["10.1/x"])).rejects.toThrow("500");
  });
});
