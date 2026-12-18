import { describe, expect, it } from "vitest";
import { buildDualFlow } from "@/lib/dual-screening";
import { buildPrismaSvg } from "@/lib/prisma-figure";
import type { ScreeningRecord } from "@/lib/screening";

const record = (id: string, patch: Partial<ScreeningRecord> = {}) =>
  ({ id, status: "unclassified", source_database: "Scopus", ta_outcome: null, ft_outcome: null, retrieval_status: null, ...patch }) as ScreeningRecord;

describe("PRISMA-ScR flow", () => {
  const records = [
    record("a", { ta_outcome: "advance", ft_outcome: "exclude", criterion_code: "EC8", retrieval_status: "not_retrieved" }),
    record("b", { ta_outcome: "advance", ft_outcome: "exclude", criterion_code: "EC5" }),
    record("c", { ta_outcome: "advance", ft_outcome: "include", pediatric_level: "L1" }),
  ];

  it("counts a report never obtained once", () => {
    expect(buildDualFlow(records)).toMatchObject({ identified: 3, fullText: 3, notRetrieved: 1, assessed: 2, ftExcluded: 1, included: 1 });
  });

  it("draws the figure with the total included", () => {
    const svg = buildPrismaSvg(records);
    expect(svg).toContain("Reports not retrieved (n = 1)");
    expect(svg).toContain("Studies included in the review (n = 1)");
  });
});
