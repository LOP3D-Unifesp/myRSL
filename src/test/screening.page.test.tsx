import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRecordsMock: vi.fn(),
  fetchCriteriaMock: vi.fn(),
  saveDecisionMock: vi.fn(),
  saveBulkMock: vi.fn(),
  createArticleMock: vi.fn(),
  linkMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

vi.mock("@/lib/screening", async () => {
  const actual = await vi.importActual<typeof import("@/lib/screening")>("@/lib/screening");
  return {
    ...actual,
    fetchScreeningRecords: mocks.fetchRecordsMock,
    saveScreeningDecision: mocks.saveDecisionMock,
    saveBulkScreeningDecision: mocks.saveBulkMock,
    linkRecordToArticle: mocks.linkMock,
  };
});

vi.mock("@/lib/protocol", async () => {
  const actual = await vi.importActual<typeof import("@/lib/protocol")>("@/lib/protocol");
  return { ...actual, fetchProtocolCriteria: mocks.fetchCriteriaMock };
});

vi.mock("@/lib/articles", async () => {
  const actual = await vi.importActual<typeof import("@/lib/articles")>("@/lib/articles");
  return { ...actual, createArticle: mocks.createArticleMock, fetchArticleSummaries: vi.fn().mockResolvedValue([{ study_id: "SCOPUS_4 / x" }]) };
});

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import Screening from "@/pages/Screening";
import { AuthUserIdProvider } from "@/contexts/auth-user-id";

const record = (overrides: Record<string, unknown>) => ({
  id: "r1", review_id: "rev", source_database: "Scopus", title: "Record", authors: "A", journal: "J", year: 2020,
  doi: "10.1/x", url: null, abstract: "Abstract", keywords: null, document_type: null, status: "unclassified",
  criterion_code: null, comments: null, screened_by: null, screened_at: null, article_id: null, created_at: "", updated_at: "",
  ...overrides,
});

function renderPage(entry = "/screening") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthUserIdProvider userId="user-1">
        <MemoryRouter initialEntries={[entry]}>
          <Screening />
        </MemoryRouter>
      </AuthUserIdProvider>
    </QueryClientProvider>,
  );
}

describe("Screening page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchCriteriaMock.mockResolvedValue([
      { id: "c1", review_id: "rev", kind: "exclusion", code: "EC1", text: "Does not involve EMG", position: 0 },
    ]);
    mocks.fetchRecordsMock.mockResolvedValue([
      record({ id: "r1", title: "First accepted", status: "accepted" }),
      record({ id: "r2", title: "Second rejected", status: "rejected", criterion_code: "EC1", source_database: "IEEE" }),
      record({ id: "r3", title: "Third duplicate", status: "duplicate", year: 2018 }),
      record({ id: "r4", title: "Fourth linked", status: "accepted", article_id: "a-4", year: 2022 }),
    ]);
  });

  it("shows counts and filters by status", async () => {
    renderPage();
    expect(await screen.findByText("First accepted")).toBeInTheDocument();
    expect(screen.getByText("Second rejected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Rejected/ }));
    expect(screen.queryByText("First accepted")).not.toBeInTheDocument();
    expect(screen.getByText("Second rejected")).toBeInTheDocument();
  });

  it("applies filters from the address and clears them", async () => {
    renderPage("/screening?article=unlinked&year_from=2020&criterion=EC1");
    expect(await screen.findByText("Second rejected")).toBeInTheDocument();
    expect(screen.queryByText("First accepted")).not.toBeInTheDocument();
    expect(screen.queryByText("Fourth linked")).not.toBeInTheDocument();
    expect(screen.getByText("1 of 4 records")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Toggle advanced filters" })).toHaveTextContent("3");

    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(await screen.findByText("First accepted")).toBeInTheDocument();
    expect(screen.getByText("4 of 4 records")).toBeInTheDocument();
  });

  it("filters by search text and year range", async () => {
    renderPage("/screening?year_to=2019");
    expect(await screen.findByText("Third duplicate")).toBeInTheDocument();
    expect(screen.queryByText("First accepted")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search records"), { target: { value: "nothing matches" } });
    expect(screen.getByText("No records match these filters")).toBeInTheDocument();
  });

  it("filters by publication type and shows it on the card", async () => {
    // jsdom lacks the pointer/scroll APIs Radix Select relies on
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.HTMLElement.prototype.hasPointerCapture = vi.fn();
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();
    mocks.fetchRecordsMock.mockResolvedValue([
      record({ id: "r1", title: "A journal paper", document_type: "article" }),
      record({ id: "r2", title: "A literature review", document_type: "Review" }),
      record({ id: "r3", title: "A conference paper", document_type: "inproceedings" }),
      record({ id: "r4", title: "Not typed", document_type: null }),
    ]);
    renderPage();
    expect(await screen.findByText("A literature review")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Toggle advanced filters" }));
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Type" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Review (1)" }));
    expect(screen.getByText("A literature review")).toBeInTheDocument();
    expect(screen.queryByText("A journal paper")).not.toBeInTheDocument();
    expect(screen.getByText("1 of 4 records")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Type" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Not specified (1)" }));
    expect(screen.getByText("Not typed")).toBeInTheDocument();
    expect(screen.queryByText("A literature review")).not.toBeInTheDocument();
  });

  it("counts each option on top of the other active filters", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.HTMLElement.prototype.hasPointerCapture = vi.fn();
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();
    mocks.fetchRecordsMock.mockResolvedValue([
      record({ id: "r1", title: "Accepted review", document_type: "Review", status: "accepted", source_database: "Scopus" }),
      record({ id: "r2", title: "Pending article", document_type: "article", source_database: "Scopus" }),
      record({ id: "r3", title: "Pending review", document_type: "Review", source_database: "IEEE" }),
      record({ id: "r4", title: "Pending book", document_type: "book", source_database: "IEEE" }),
    ]);
    renderPage("/screening?status=unclassified&type=review");
    expect(await screen.findByText("Pending review")).toBeInTheDocument();

    // status chips count the review type only; the type filter's own count ignores itself
    expect(screen.getByRole("button", { name: "All (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accepted (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unclassified (1)" })).toBeInTheDocument();
    // database chips: unclassified reviews only
    expect(screen.getByRole("button", { name: "IEEE (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scopus (0)" })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Type" }), { key: "Enter" });
    expect(await screen.findByRole("option", { name: "Review (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Article (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Book (1)" })).toBeInTheDocument();
  });

  it("applies the type filter from the address", async () => {
    mocks.fetchRecordsMock.mockResolvedValue([
      record({ id: "r1", title: "A journal paper", document_type: "article" }),
      record({ id: "r2", title: "A conference paper", document_type: "Conference paper" }),
    ]);
    renderPage("/screening?type=conference_paper");
    expect(await screen.findByText("A conference paper")).toBeInTheDocument();
    expect(screen.queryByText("A journal paper")).not.toBeInTheDocument();
  });

  it("saves a decision with the chosen status", async () => {
    mocks.saveDecisionMock.mockResolvedValue({});
    renderPage();
    const row = (await screen.findByText("Third duplicate")).closest('[role="listitem"]') as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Duplicate" }));

    fireEvent.change(within(row).getByLabelText("Comments"), { target: { value: "same as r1" } });
    fireEvent.click(within(row).getByRole("button", { name: "Save decision" }));

    await waitFor(() => expect(mocks.saveDecisionMock).toHaveBeenCalled());
    expect(mocks.saveDecisionMock).toHaveBeenCalledWith("r3", { status: "duplicate", criterion_code: null, comments: "same as r1" }, "duplicate", null);
  });

  it("creates an article from an accepted record with the next study id", async () => {
    mocks.createArticleMock.mockResolvedValue({ id: "article-9" });
    mocks.linkMock.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Create article from First accepted" }));
    await waitFor(() => expect(mocks.createArticleMock).toHaveBeenCalled());
    expect(mocks.createArticleMock.mock.calls[0][0]).toMatchObject({
      title: "First accepted",
      doi: "10.1/x",
      source_database: "Scopus",
      study_id: "SCOPUS_5",
      is_draft: true,
    });
    await waitFor(() => expect(mocks.linkMock).toHaveBeenCalledWith("r1", "article-9"));
  });

  it("applies a bulk decision to the selected records", async () => {
    mocks.saveBulkMock.mockResolvedValue(2);
    renderPage();
    const first = (await screen.findByText("First accepted")).closest('[role="listitem"]') as HTMLElement;
    const third = screen.getByText("Third duplicate").closest('[role="listitem"]') as HTMLElement;
    fireEvent.click(within(first).getByRole("checkbox"));
    fireEvent.click(within(third).getByRole("checkbox"));

    expect(await screen.findByText("2 selected")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("toolbar", { name: "Bulk actions" })).getByRole("button", { name: "Duplicate" }));
    // both records already have a different decision, so the batch asks for confirmation first
    fireEvent.click(await screen.findByRole("button", { name: "Apply" }));

    await waitFor(() => expect(mocks.saveBulkMock).toHaveBeenCalled());
    const [targets, decision] = mocks.saveBulkMock.mock.calls[0];
    expect(targets.map((t: { id: string }) => t.id).sort()).toEqual(["r1", "r3"]);
    expect(decision).toEqual({ status: "duplicate", criterion_code: null });
  });

  it("offers only the matching criterion kind when accepting or rejecting in bulk", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.HTMLElement.prototype.hasPointerCapture = vi.fn();
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();
    mocks.fetchCriteriaMock.mockResolvedValue([
      { id: "c1", review_id: "rev", kind: "inclusion", code: "IC1", text: "Reports on control", position: 0 },
      { id: "c2", review_id: "rev", kind: "exclusion", code: "EC1", text: "Does not involve EMG", position: 1 },
    ]);
    mocks.saveBulkMock.mockResolvedValue(1);
    mocks.fetchRecordsMock.mockResolvedValue([record({ id: "r1", title: "Only unclassified" })]);
    renderPage();
    const card = (await screen.findByText("Only unclassified")).closest('[role="listitem"]') as HTMLElement;
    fireEvent.click(within(card).getByRole("checkbox"));
    const bar = await screen.findByRole("toolbar", { name: "Bulk actions" });

    fireEvent.click(within(bar).getByRole("button", { name: "Rejected" }));
    fireEvent.keyDown(within(bar).getByRole("combobox", { name: "Exclusion criterion for the batch" }), { key: "Enter" });
    expect(await screen.findByRole("option", { name: /EC1 - Does not involve EMG/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /IC1/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: /EC1 - Does not involve EMG/ }));
    fireEvent.click(within(bar).getByRole("button", { name: "Apply rejected to 1" }));

    await waitFor(() => expect(mocks.saveBulkMock).toHaveBeenCalled());
    expect(mocks.saveBulkMock.mock.calls[0][1]).toEqual({ status: "rejected", criterion_code: "EC1" });
  });
});

describe("Screening card", () => {
  it("shows the full abstract and saves a new decision in place", async () => {
    // jsdom lacks the pointer/scroll APIs Radix Select relies on
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.HTMLElement.prototype.hasPointerCapture = vi.fn();
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();
    mocks.fetchCriteriaMock.mockResolvedValue([
      { id: "c1", review_id: "rev", kind: "inclusion", code: "IC1", text: "Reports on control", position: 0 },
    ]);
    mocks.fetchRecordsMock.mockResolvedValue([record({ id: "r9", title: "Open case", abstract: "Full abstract text", keywords: "emg; children" })]);
    mocks.saveDecisionMock.mockResolvedValue({});
    renderPage();
    const card = (await screen.findByText("Open case")).closest('[role="listitem"]') as HTMLElement;
    expect(within(card).getByText("Full abstract text")).toBeInTheDocument();
    expect(within(card).getByText("emg")).toBeInTheDocument();
    expect(within(card).getByText("children")).toBeInTheDocument();

    expect(within(card).getByRole("button", { name: "Save decision" })).toBeDisabled();
    fireEvent.click(within(card).getByRole("button", { name: "Accept" }));
    // the criterion is a dropdown whose options carry the full text
    fireEvent.keyDown(within(card).getByRole("combobox", { name: "Inclusion criterion" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /IC1 - Reports on control/ }));
    fireEvent.click(within(card).getByRole("button", { name: "Save decision" }));
    await waitFor(() => expect(mocks.saveDecisionMock).toHaveBeenCalledWith("r9", { status: "accepted", criterion_code: "IC1", comments: null }, "unclassified", null));
  });
});
