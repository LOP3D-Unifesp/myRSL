import { beforeEach, describe, expect, it, vi } from "vitest";


const state = vi.hoisted(() => ({
  files: [] as Array<{ id: string; database_id: string; records_total: number | null }>,
  databaseUpdates: [] as Array<{ id: string; results_count: number | null }>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const filesTable = () => ({
    select: (columns: string) => ({
      eq: (column: string, value: string) => {
        const rows = state.files.filter((row) => (row as Record<string, unknown>)[column] === value);
        const result = { data: columns === "records_total" ? rows.map((r) => ({ records_total: r.records_total })) : rows.map((r) => ({ database_id: r.database_id })), error: null };
        return { maybeSingle: async () => ({ data: result.data[0] ?? null, error: null }), then: (resolve: (v: unknown) => void) => resolve(result) };
      },
    }),
    delete: () => ({
      eq: async (_column: string, value: string) => {
        state.files = state.files.filter((row) => row.id !== value);
        return { error: null };
      },
    }),
  });
  return {
    supabase: {
      storage: { from: () => ({ remove: async () => ({ error: null }) }) },
      from: (table: string) =>
        table === "protocol_database_files"
          ? filesTable()
          : {
              update: (payload: { results_count: number | null }) => ({
                eq: async (_column: string, id: string) => {
                  state.databaseUpdates.push({ id, results_count: payload.results_count });
                  return { error: null };
                },
              }),
            },
    },
  };
});

import { deleteProtocolDatabaseFile } from "@/lib/protocol";

describe("deleteProtocolDatabaseFile", () => {
  beforeEach(() => {
    state.files = [
      { id: "f1", database_id: "db1", records_total: 110 },
      { id: "f2", database_id: "db1", records_total: 40 },
    ];
    state.databaseUpdates = [];
  });

  it("sets Results to the largest remaining file", async () => {
    expect(await deleteProtocolDatabaseFile("f1", "path/f1")).toBe(40);
    expect(state.databaseUpdates).toEqual([{ id: "db1", results_count: 40 }]);
  });

  it("clears Results when no file is left", async () => {
    await deleteProtocolDatabaseFile("f2", "path/f2");
    expect(await deleteProtocolDatabaseFile("f1", "path/f1")).toBeNull();
    expect(state.databaseUpdates.at(-1)).toEqual({ id: "db1", results_count: null });
  });
});
