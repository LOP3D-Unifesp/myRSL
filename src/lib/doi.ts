export function normalizeDoi(value: unknown): string | null {
  const cleaned = (value == null ? "" : String(value).trim())
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/^doi:\s*/, "");
  return cleaned || null;
}
