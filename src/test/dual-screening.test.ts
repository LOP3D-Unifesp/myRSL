import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildDualFlow, calibrationResults, cohenKappa, queueState, recordsForStage, type DecisionRow, stageStatus } from "@/lib/dual-screening";
import type { ScreeningRecord } from "@/lib/screening";

const record = (id: string, values: Partial<ScreeningRecord> = {}) =>
  ({ id, status: "unclassified", source_database: "Scopus", ta_outcome: null, ft_outcome: null, calibration_batch: null, ...values }) as ScreeningRecord;

const decision = (recordId: string, slot: 1 | 2, value: string, stage = "calibration") =>
  ({ id: `${recordId}-${slot}`, record_id: recordId, stage, reviewer_slot: slot, reviewer_id: `u${slot}`, decision: value }) as DecisionRow;

describe("cohenKappa", () => {
  it("discounts the agreement expected by chance", () => {
    // 20 both include, 15 both exclude, 5 + 10 disagreements: the textbook value is 0.4.
    const pairs: Array<[string, string]> = [
      ...Array(20).fill(["include", "include"]),
      ...Array(5).fill(["include", "exclude"]),
      ...Array(10).fill(["exclude", "include"]),
      ...Array(15).fill(["exclude", "exclude"]),
    ];
    const result = cohenKappa(pairs);
    expect(result.percent).toBeCloseTo(70);
    expect(result.kappa).toBeCloseTo(0.4);
  });

  it("is not estimable without pairs or with a single category", () => {
    expect(cohenKappa([]).kappa).toBeNull();
    expect(cohenKappa([["exclude", "exclude"]])).toMatchObject({ percent: 100, kappa: null });
  });
});

describe("calibrationResults", () => {
  it("counts only completed pairs and treats uncertain as kept", () => {
    const records = [record("a", { calibration_batch: 1 }), record("b", { calibration_batch: 1 }), record("c", { calibration_batch: 1 })];
    const [result] = calibrationResults(records, [
      decision("a", 1, "include"), decision("a", 2, "uncertain"),
      decision("b", 1, "exclude"), decision("b", 2, "exclude"),
      decision("c", 1, "include"),
    ]);
    expect(result.size).toBe(3);
    expect(result.threeWay).toMatchObject({ pairs: 2, agreed: 1 });
    expect(result.excludeOrKeep).toMatchObject({ pairs: 2, agreed: 2 });
    expect(result.disagreements.map((d) => d.record.id)).toEqual(["a"]);
  });
});

describe("queues", () => {
  it("separates what is mine to decide from what waits for the other reviewer", () => {
    const rows = [decision("a", 1, "include", "title_abstract"), decision("b", 1, "include", "title_abstract"), decision("b", 2, "exclude", "title_abstract")];
    expect(queueState("a", "title_abstract", rows, "u1")).toBe("waiting");
    expect(queueState("b", "title_abstract", rows, "u1")).toBe("done");
    expect(queueState("a", "full_text", rows, "u1")).toBe("todo");
  });

  it("only sends advanced records to full text and never screens duplicates", () => {
    const records = [record("a", { ta_outcome: "advance" }), record("b", { ta_outcome: "exclude" }), record("c", { status: "duplicate" })];
    expect(recordsForStage(records, "full_text").map((r) => r.id)).toEqual(["a"]);
    expect(recordsForStage(records, "title_abstract").map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("buildDualFlow", () => {
  it("follows the records through the stages", () => {
    const flow = buildDualFlow([
      record("a", { status: "duplicate" }),
      record("b"),
      record("c", { ta_outcome: "exclude", status: "rejected" }),
      record("d", { ta_outcome: "advance" }),
      record("e", { ta_outcome: "advance", ft_outcome: "conflict" }),
      record("f", { ta_outcome: "advance", ft_outcome: "exclude", criterion_code: "EC7", status: "rejected" }),
      record("g", { ta_outcome: "advance", ft_outcome: "include", pediatric_level: "L2", status: "accepted" }),
    ]);
    expect(flow).toMatchObject({
      identified: 7, duplicates: 1, toScreen: 6, taPending: 1, taExcluded: 1,
      fullText: 4, ftPending: 1, ftConflicts: 1, ftExcluded: 1, included: 1, includedL1: 0, includedL2: 1,
      ftExcludedByCode: [{ code: "EC7", count: 1 }],
    });
  });
});

describe("uncertain records", () => {
  const rows = (a: string, b: string) => [{ decision: a, reviewer_id: "u1" }, { decision: b, reviewer_id: "u2" }] as never;
  const advanced = { status: "unclassified", ta_outcome: "advance", ft_outcome: null } as never;

  it("are listed apart from the accepted ones", () => {
    expect(stageStatus(advanced, "title_abstract", rows("include", "uncertain"), "u1")).toBe("uncertain");
    expect(stageStatus(advanced, "title_abstract", rows("include", "include"), "u1")).toBe("accepted");
    expect(stageStatus(advanced, "calibration", rows("uncertain", "uncertain"), "u1")).toBe("uncertain");
  });
});

