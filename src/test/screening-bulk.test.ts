import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: Array<{ payload: Record<string, unknown>; ids: string[] }> = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      update: (payload: Record<string, unknown>) => ({
        in: async (_column: string, ids: string[]) => {
          calls.push({ payload, ids });
          return { error: null };
        },
      }),
    }),
  },
}));

import { saveBulkScreeningDecision } from "@/lib/screening";

const target = (id: string, status: string, article_id: string | null = null) => ({ id, status, article_id });

describe("saveBulkScreeningDecision", () => {
  beforeEach(() => { calls.length = 0; });

  it("updates every record and unlinks accepted ones that leave accepted", async () => {
    const count = await saveBulkScreeningDecision(
      [target("a", "accepted", "art-1"), target("b", "unclassified"), target("c", "accepted")],
      { status: "rejected", criterion_code: "EC1" },
    );
    expect(count).toBe(3);
    expect(calls[0].ids).toEqual(["a", "b", "c"]);
    expect(calls[0].payload).toMatchObject({ status: "rejected", criterion_code: "EC1", screened_by: "u1" });
    expect(calls[1]).toEqual({ payload: { article_id: null }, ids: ["a"] });
  });

  it("keeps article links when the new status is accepted", async () => {
    await saveBulkScreeningDecision([target("a", "accepted", "art-1")], { status: "accepted", criterion_code: null });
    expect(calls).toHaveLength(1);
  });

  it("splits large batches into chunks of 200", async () => {
    const many = Array.from({ length: 450 }, (_, i) => target(`id${i}`, "unclassified"));
    await saveBulkScreeningDecision(many, { status: "duplicate", criterion_code: null });
    expect(calls.map((c) => c.ids.length)).toEqual([200, 200, 50]);
  });

  it("does nothing for an empty selection", async () => {
    expect(await saveBulkScreeningDecision([], { status: "accepted", criterion_code: null })).toBe(0);
    expect(calls).toHaveLength(0);
  });
});
