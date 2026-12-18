import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ records: vi.fn(), decisions: vi.fn(), save: vi.fn(), bulk: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/contexts/current-review", () => ({
  useCurrentReview: () => ({ review: { id: "review-1", name: "Formal", role: "owner", dualScreening: true } }),
}));
vi.mock("@/lib/screening", async () => ({
  ...(await vi.importActual<typeof import("@/lib/screening")>("@/lib/screening")),
  fetchScreeningRecords: mocks.records,
  saveBulkScreeningDecision: mocks.bulk,
}));
vi.mock("@/lib/dual-screening", async () => ({
  ...(await vi.importActual<typeof import("@/lib/dual-screening")>("@/lib/dual-screening")),
  fetchDecisions: mocks.decisions,
  fetchResolutions: vi.fn().mockResolvedValue([]),
  fetchConsensus: vi.fn().mockResolvedValue([]),
  saveDualDecision: mocks.save,
}));
vi.mock("@/lib/protocol", async () => ({
  ...(await vi.importActual<typeof import("@/lib/protocol")>("@/lib/protocol")),
  fetchProtocolCriteria: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/reviews", () => ({
  fetchReviewMembers: vi.fn().mockResolvedValue([{ user_id: "user-1", role: "owner", email: "a@x.com", full_name: "A", reviewer_slot: 1 }]),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AuthUserIdProvider } from "@/contexts/auth-user-id";
import DualScreening from "@/pages/DualScreening";

const record = (id: string, title: string) => ({
  id, title, article_id: null, criterion_code: null, comments: null, abstract: "A", status: "unclassified", source_database: "Scopus", ta_outcome: null, ft_outcome: null, calibration_batch: null,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthUserIdProvider userId="user-1">
        <MemoryRouter>
          <DualScreening />
        </MemoryRouter>
      </AuthUserIdProvider>
    </QueryClientProvider>,
  );

describe("Dual screening page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.records.mockResolvedValue([record("r1", "Undecided record"), record("r2", "Already decided by me")]);
    mocks.decisions.mockResolvedValue([
      { id: "d1", record_id: "r2", stage: "title_abstract", reviewer_slot: 1, reviewer_id: "user-1", decision: "include" },
    ]);
    mocks.save.mockResolvedValue(undefined);
  });

  it("keeps the usual status filters and saves my decision", async () => {
    renderPage();
    expect(await screen.findByText("Undecided record")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Unclassified \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Waiting for reviewer \(1\)/ })).toBeInTheDocument();
    expect(await screen.findByText(/You are Reviewer 1/)).toBeInTheDocument();

    const card = within(screen.getByText("Undecided record").closest('[role="listitem"]') as HTMLElement);
    fireEvent.click(card.getByRole("button", { name: "Uncertain" }));
    fireEvent.click(card.getByRole("button", { name: "Save decision" }));

    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        expect.objectContaining({ recordId: "r1", stage: "title_abstract", decision: "uncertain" }),
        { userId: "user-1", slot: 1 },
        undefined,
      ));
  });

  it("starts on duplicates and blocks the calibration sample until they are removed", async () => {
    mocks.records.mockResolvedValue([record("r1", "Same paper"), record("r2", "Same paper")]);
    mocks.decisions.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByRole("button", { name: "Remove duplicates" })).toBeInTheDocument();

    const stages = within(screen.getByRole("navigation", { name: "Screening stages" }));
    fireEvent.click(stages.getByRole("button", { name: /Calibration/ }));
    expect(await screen.findByRole("button", { name: "Draw sample" })).toBeDisabled();
  });

  it("stays on duplicates after removing them", async () => {
    mocks.records.mockResolvedValue([record("r1", "Same paper"), record("r2", "Same paper")]);
    mocks.decisions.mockResolvedValue([]);
    mocks.bulk.mockImplementation(async () => {
      mocks.records.mockResolvedValue([record("r1", "Same paper"), { ...record("r2", "Same paper"), status: "duplicate" }]);
    });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Remove duplicates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark 1 extra copy as duplicate" }));

    expect(await screen.findByText("No extra copies left. Next step: calibration.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next: Calibration" }));
    expect(await screen.findByRole("button", { name: "Draw sample" })).toBeEnabled();

    // Leaving and coming back opens the same step.
    cleanup();
    renderPage();
    expect(await screen.findByRole("button", { name: "Draw sample" })).toBeInTheDocument();
  });

  it("opens on calibration while nothing has been screened", async () => {
    mocks.decisions.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByRole("button", { name: "Draw sample" })).toBeInTheDocument();
  });

  it("asks for the criterion before excluding several records", async () => {
    renderPage();
    const card = within((await screen.findByText("Undecided record")).closest('[role="listitem"]') as HTMLElement);
    fireEvent.click(card.getByRole("checkbox"));
    const bar = screen.getByText("1 selected").parentElement as HTMLElement;
    fireEvent.click(within(bar).getByRole("button", { name: "Exclude" }));

    expect(screen.getByRole("combobox", { name: "Exclusion criterion for the batch" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply exclude to 1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ recordId: "r1", decision: "exclude", criterionCode: null }),
      { userId: "user-1", slot: 1 },
      undefined,
    ));
  });

  it("offers the AI copy on every record", async () => {
    mocks.decisions.mockResolvedValue([
      { id: "d1", record_id: "r1", stage: "title_abstract", reviewer_slot: 1, reviewer_id: "user-1", decision: "include" },
      { id: "d2", record_id: "r2", stage: "title_abstract", reviewer_slot: 1, reviewer_id: "user-1", decision: "include" },
      { id: "d3", record_id: "r2", stage: "title_abstract", reviewer_slot: 2, reviewer_id: "user-2", decision: "exclude" },
    ]);
    renderPage();
    const card = async (title: string) => within((await screen.findByText(title)).closest('[role="listitem"]') as HTMLElement);
    expect((await card("Already decided by me")).getByRole("button", { name: "Copy for AI" })).toBeInTheDocument();
    expect((await card("Undecided record")).getByRole("button", { name: "Copy for AI" })).toBeInTheDocument();
  });
});
