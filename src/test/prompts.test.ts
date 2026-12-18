import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildAiMessage, describePromptFile, systemPromptOf } from "@/lib/prompts";

const file = "# P01 Title and Abstract Screening\r\n\r\nPrompt version: v1.2\r\nStage: 1 (title and abstract)\r\n\r\n---\r\n\r\n## SYSTEM PROMPT\r\n\r\nYou assist.\r\n\r\n---\r\n\r\n## USER MESSAGE TEMPLATE\r\n\r\nRecord ID:";

const record = {
  id: "6dff8b78-ad73", source_database: "Scopus", title: "A study", authors: "Doe, J and Roe, R", year: 2020, journal: "J", document_type: "Article",
  doi: "10.1/a", abstract: "Text", keywords: "emg", retrieval_status: "not_retrieved", retrieval_note: "Asked the authors",
} as never;

describe("AI prompts", () => {
  it("reads the header of a prompt file and copies only its system prompt", () => {
    expect(describePromptFile(file, "p.md")).toEqual({ name: "P01 Title and Abstract Screening", version: "v1.2", stage: "title_abstract" });
    expect(systemPromptOf(file)).toBe("You assist.");
    expect(systemPromptOf("Just text")).toBe("Just text");
  });

  it("fills the message with the record, per stage", () => {
    const message = buildAiMessage(record, false, [{ source_database: "ACM" } as never]);
    expect(message).toContain("Record ID: Scopus-6dff8b78");
    expect(message).toContain("Authors: Doe, J; Roe, R");
    expect(message).toContain("also exported from ACM");
    expect(message).toContain("Abstract and keywords:\nText\nKeywords: emg");

    const fullText = buildAiMessage(record, true, []);
    expect(fullText).toContain("Full-text retrieval status: Unavailable after reasonable attempts");
    expect(fullText).toContain("Retrieval attempts: Asked the authors");
    expect(fullText).not.toContain("Abstract and keywords");
  });
});
