import * as XLSX from "xlsx";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeArticleWriteInput, type ArticleWriteInput } from "@/lib/article-schemas";
import { ARTICLE_EXPORT_HEADERS } from "@/lib/articles-export";
import { deriveSourceDatabaseFromStudyId } from "@/lib/protocol";
import { getActiveReviewId, requireActiveReviewId } from "@/lib/active-review";
import { inActiveReview } from "@/lib/articles";

type ExistingIdentifierRow = Pick<Database["public"]["Tables"]["articles"]["Row"], "doi" | "study_id">;

type DedupeField = "doi" | "study_id";

const ARRAY_FIELDS: Array<keyof ArticleWriteInput> = [
  "amputation_cause",
  "amputation_level",
  "control_strategy",
  "sensors",
  "feedback_modalities",
  "setting",
  "functional_tests",
  "research_questions",
  "evaluation_type",
];

const BOOLEAN_FIELDS: Array<keyof ArticleWriteInput> = ["is_draft", "verify_peer1", "verify_peer2", "verify_qa3", "verify_qa4"];
const INTEGER_FIELDS: Array<keyof ArticleWriteInput> = ["year", "sample_size"];
const NUMBER_FIELDS: Array<keyof ArticleWriteInput> = ["qa_score"];

const IGNORED_IMPORT_FIELDS = new Set(["id", "user_id", "created_at", "updated_at", "pdf_url", "linked_report_id"]);

type ImportInsertPayload = Omit<
  Database["public"]["Tables"]["articles"]["Insert"],
  "id" | "user_id" | "review_id" | "created_at" | "updated_at" | "pdf_url"
>;

export type ImportPreparedRow = {
  rowNumber: number;
  payload: ImportInsertPayload;
  duplicateField: DedupeField | null;
  duplicateValue: string | null;
};

export type ImportRowIssue = {
  rowNumber: number;
  reason: string;
};

export type DuplicateCandidate = {
  rowNumber: number;
  duplicateField: DedupeField;
  duplicateValue: string;
};

export type ImportPreview = {
  fileName: string;
  totalRows: number;
  validRows: ImportPreparedRow[];
  possibleDuplicateRows: ImportPreparedRow[];
  duplicateInFileRows: ImportPreparedRow[];
  invalidRows: ImportRowIssue[];
  duplicateCandidates: DuplicateCandidate[];
};

export type ImportExecutionMode = "skip_duplicates" | "import_all_duplicates" | "update_existing";

export type ImportExecutionFailure = {
  rowNumber: number;
  message: string;
};

export type ImportResult = {
  attempted: number;
  imported: number;
  updated: number;
  skippedDuplicates: number;
  invalid: number;
  failed: number;
  failures: ImportExecutionFailure[];
};

function toTrimmedString(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function normalizeDoi(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/^doi:\s*/i, "");
  return cleaned;
}

function parseArrayField(value: unknown): string[] | null {
  if (value == null) return null;
  if (Array.isArray(value)) {
    const items = value.map((item) => toTrimmedString(item)).filter(Boolean);
    return items.length > 0 ? items : null;
  }
  const text = toTrimmedString(value);
  if (!text) return null;
  const items = text
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length > 0 ? items : null;
}

function parseBooleanField(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    return undefined;
  }
  const text = toTrimmedString(value).toLowerCase();
  if (!text) return undefined;
  if (["true", "1", "yes", "y", "sim", "s"].includes(text)) return true;
  if (["false", "0", "no", "n", "nao", "não"].includes(text)) return false;
  return undefined;
}

function parseNumber(value: unknown): number | null | undefined {
  if (value == null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  const text = toTrimmedString(value);
  if (!text) return null;
  const normalized = text.replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseInteger(value: unknown): number | null | undefined {
  const parsed = parseNumber(value);
  if (parsed == null) return parsed;
  return Number.isInteger(parsed) ? parsed : undefined;
}

function parseJsonObject(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function normalizeRawRow(raw: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};

  for (const header of ARTICLE_EXPORT_HEADERS) {
    if (IGNORED_IMPORT_FIELDS.has(header)) continue;

    const value = raw[header];

    if (ARRAY_FIELDS.includes(header as keyof ArticleWriteInput)) {
      normalized[header] = parseArrayField(value);
      continue;
    }

    if (BOOLEAN_FIELDS.includes(header as keyof ArticleWriteInput)) {
      normalized[header] = parseBooleanField(value);
      continue;
    }

    if (INTEGER_FIELDS.includes(header as keyof ArticleWriteInput)) {
      normalized[header] = parseInteger(value);
      continue;
    }

    if (NUMBER_FIELDS.includes(header as keyof ArticleWriteInput)) {
      normalized[header] = parseNumber(value);
      continue;
    }

    const text = toTrimmedString(value);
    // Exported as a JSON object; an empty cell leaves the column at its default.
    if (header === "qa_notes") {
      if (text) normalized[header] = parseJsonObject(text);
      continue;
    }

    normalized[header] = text ? text : null;
  }

  return normalized;
}

function getDuplicateInfo(payload: ImportInsertPayload): { field: DedupeField; value: string } | null {
  const doi = typeof payload.doi === "string" ? normalizeDoi(payload.doi) : "";
  if (doi) return { field: "doi", value: doi };

  const studyId = typeof payload.study_id === "string" ? payload.study_id.trim().toLowerCase() : "";
  if (studyId) return { field: "study_id", value: studyId };

  return null;
}

function hasAnyMeaningfulValue(payload: ImportInsertPayload): boolean {
  return Object.values(payload).some((value) => {
    if (value == null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.trim().length > 0;
    return true;
  });
}

function zodErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "issues" in error && Array.isArray((error as { issues?: unknown[] }).issues)) {
    const issue = (error as { issues: Array<{ path?: unknown[]; message?: string }> }).issues[0];
    const path = Array.isArray(issue?.path) && issue.path.length > 0 ? String(issue.path[0]) : "row";
    const message = issue?.message ?? "Invalid value";
    return `${path}: ${message}`;
  }
  if (error instanceof Error) return error.message;
  return "Invalid row format";
}

async function fetchExistingIdentifiers(): Promise<{ doi: Set<string>; studyId: Set<string> }> {
  const { data, error } = await inActiveReview(supabase.from("articles").select("doi,study_id"));
  if (error) throw error;

  const rows = (data ?? []) as ExistingIdentifierRow[];
  const doi = new Set<string>();
  const studyId = new Set<string>();

  for (const row of rows) {
    if (row.doi) {
      const normalized = normalizeDoi(row.doi);
      if (normalized) doi.add(normalized);
    }
    if (row.study_id) {
      const normalized = row.study_id.trim().toLowerCase();
      if (normalized) studyId.add(normalized);
    }
  }

  return { doi, studyId };
}

async function readFileToArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") {
    return file.arrayBuffer();
  }

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("Failed to read Excel file."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read Excel file."));
    reader.readAsArrayBuffer(file);
  });
}

export async function previewArticlesExcelImport(file: File): Promise<ImportPreview> {
  const arrayBuffer = await readFileToArrayBuffer(file);
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error("Excel file has no sheets.");

  const worksheet = workbook.Sheets[firstSheetName];
  const headerRows = XLSX.utils.sheet_to_json<Array<unknown>>(worksheet, { header: 1, blankrows: false });
  const headers = (headerRows[0] ?? []).map((value) => toTrimmedString(value));
  const recognizedHeaders = headers.filter((header) => ARTICLE_EXPORT_HEADERS.includes(header));

  if (recognizedHeaders.length < 5) {
    throw new Error("Invalid import file format. Use an Excel file generated by Export Excel.");
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    raw: true,
    defval: null,
    blankrows: false,
  });

  const existing = await fetchExistingIdentifiers();
  const seenInFile = new Set<string>();

  const validRows: ImportPreparedRow[] = [];
  const possibleDuplicateRows: ImportPreparedRow[] = [];
  const duplicateInFileRows: ImportPreparedRow[] = [];
  const invalidRows: ImportRowIssue[] = [];
  const duplicateCandidates: DuplicateCandidate[] = [];

  rawRows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const normalized = normalizeRawRow(rawRow);
    let payload: ImportInsertPayload;

    try {
      payload = sanitizeArticleWriteInput(normalized) as ImportInsertPayload;
      if (!payload.source_database) payload.source_database = deriveSourceDatabaseFromStudyId(payload.study_id);
    } catch (error) {
      invalidRows.push({ rowNumber, reason: zodErrorMessage(error) });
      return;
    }

    if (!hasAnyMeaningfulValue(payload)) {
      invalidRows.push({ rowNumber, reason: "Row has no importable values." });
      return;
    }

    const duplicateInfo = getDuplicateInfo(payload);
    const prepared: ImportPreparedRow = {
      rowNumber,
      payload,
      duplicateField: duplicateInfo?.field ?? null,
      duplicateValue: duplicateInfo?.value ?? null,
    };

    if (!duplicateInfo) {
      validRows.push(prepared);
      return;
    }

    const key = `${duplicateInfo.field}:${duplicateInfo.value}`;
    if (seenInFile.has(key)) {
      duplicateInFileRows.push(prepared);
      duplicateCandidates.push({
        rowNumber,
        duplicateField: duplicateInfo.field,
        duplicateValue: duplicateInfo.value,
      });
      return;
    }
    seenInFile.add(key);

    const existsInDatabase = duplicateInfo.field === "doi"
      ? existing.doi.has(duplicateInfo.value)
      : existing.studyId.has(duplicateInfo.value);

    if (existsInDatabase) {
      possibleDuplicateRows.push(prepared);
      duplicateCandidates.push({
        rowNumber,
        duplicateField: duplicateInfo.field,
        duplicateValue: duplicateInfo.value,
      });
      return;
    }

    validRows.push(prepared);
  });

  return {
    fileName: file.name,
    totalRows: rawRows.length,
    validRows,
    possibleDuplicateRows,
    duplicateInFileRows,
    invalidRows,
    duplicateCandidates,
  };
}

function isEmptyImportValue(value: unknown): boolean {
  return value == null || value === "" || (Array.isArray(value) && value.length === 0);
}

// Maps normalized DOI / study_id of the current user's articles to their row id.
async function fetchExistingIdsByIdentifier(): Promise<Map<string, string>> {
  const { data, error } = await inActiveReview(supabase.from("articles").select("id,doi,study_id"));
  if (error) throw error;

  const ids = new Map<string, string>();
  for (const row of data ?? []) {
    const doi = row.doi ? normalizeDoi(row.doi) : "";
    if (doi && !ids.has(`doi:${doi}`)) ids.set(`doi:${doi}`, row.id);
    const studyId = row.study_id ? row.study_id.trim().toLowerCase() : "";
    if (studyId && !ids.has(`study_id:${studyId}`)) ids.set(`study_id:${studyId}`, row.id);
  }
  return ids;
}

export async function executeArticlesExcelImport(preview: ImportPreview, mode: ImportExecutionMode = "skip_duplicates"): Promise<ImportResult> {
  const rowsToInsert = mode === "import_all_duplicates"
    ? [...preview.validRows, ...preview.possibleDuplicateRows, ...preview.duplicateInFileRows]
    : [...preview.validRows];

  rowsToInsert.sort((a, b) => a.rowNumber - b.rowNumber);

  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) throw new Error("Not authenticated");

  let imported = 0;
  let updated = 0;
  const failures: ImportExecutionFailure[] = [];

  if (mode === "update_existing") {
    // Existing articles (matched by DOI, else study_id) get the non-empty file values; empty cells keep the current value.
    const existingIds = await fetchExistingIdsByIdentifier();
    for (const row of preview.possibleDuplicateRows) {
      const id = existingIds.get(`${row.duplicateField}:${row.duplicateValue}`);
      if (!id) {
        rowsToInsert.push(row);
        continue;
      }
      const changes = Object.fromEntries(Object.entries(row.payload).filter(([, value]) => !isEmptyImportValue(value)));
      const { error } = await supabase.from("articles").update(changes).eq("id", id);
      if (error) {
        failures.push({ rowNumber: row.rowNumber, message: error.message });
        continue;
      }
      updated += 1;
    }
    rowsToInsert.sort((a, b) => a.rowNumber - b.rowNumber);
  }

  for (const row of rowsToInsert) {
    const { error } = await supabase.from("articles").insert({
      ...row.payload,
      user_id: user.id,
      review_id: requireActiveReviewId(),
    });
    if (error) {
      failures.push({
        rowNumber: row.rowNumber,
        message: error.message,
      });
      continue;
    }
    imported += 1;
  }

  const skippedDuplicates = mode === "skip_duplicates"
    ? preview.possibleDuplicateRows.length + preview.duplicateInFileRows.length
    : mode === "update_existing"
      ? preview.duplicateInFileRows.length
      : 0;

  return {
    attempted: rowsToInsert.length + updated,
    imported,
    updated,
    skippedDuplicates,
    invalid: preview.invalidRows.length,
    failed: failures.length,
    failures,
  };
}
