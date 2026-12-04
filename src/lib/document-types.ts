// Databases name publication types differently ("article", "Journal Article", "Conference paper",
// "inproceedings"...). Screening groups them into a few categories so they can be filtered and compared.

export type KnownDocumentCategory =
  | "article"
  | "review"
  | "conference_paper"
  | "proceedings"
  | "book"
  | "book_chapter"
  | "case_report"
  | "clinical_trial"
  | "unspecified";

// Types that fit no group keep the name the database gave them ("raw:note" -> "Note").
export type DocumentCategory = KnownDocumentCategory | `raw:${string}`;

// Display order for filters.
export const KNOWN_DOCUMENT_CATEGORIES: KnownDocumentCategory[] = [
  "article",
  "review",
  "conference_paper",
  "proceedings",
  "book_chapter",
  "book",
  "case_report",
  "clinical_trial",
  "unspecified",
];

const KNOWN_LABELS: Record<KnownDocumentCategory, string> = {
  article: "Article",
  review: "Review",
  conference_paper: "Conference paper",
  proceedings: "Proceedings",
  book: "Book",
  book_chapter: "Book chapter",
  case_report: "Case report",
  clinical_trial: "Clinical trial",
  unspecified: "Not specified",
};

export function isDocumentCategory(value: string | null | undefined): value is DocumentCategory {
  return KNOWN_DOCUMENT_CATEGORIES.includes(value as KnownDocumentCategory) || (value ?? "").startsWith("raw:");
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function categoryLabel(category: DocumentCategory): string {
  return category.startsWith("raw:") ? capitalize(category.slice(4)) : KNOWN_LABELS[category as KnownDocumentCategory];
}

// Known groups first in a fixed order, then the database's own names alphabetically.
export function sortCategories(categories: Iterable<DocumentCategory>): DocumentCategory[] {
  const present = new Set(categories);
  return [
    ...KNOWN_DOCUMENT_CATEGORIES.filter((category) => present.has(category)),
    ...Array.from(present).filter((category) => category.startsWith("raw:")).sort(),
  ];
}

export function documentCategory(raw: string | null | undefined): DocumentCategory {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return "unspecified";
  // "Conference review" is a Scopus label for a proceedings volume, not a review study.
  if (value === "proceedings" || value === "proceeding" || value.includes("conference review")) return "proceedings";
  if (value.includes("review") || value.includes("meta-analysis")) return "review";
  if (value.includes("case report")) return "case_report";
  if (value.includes("clinical trial") || value.includes("randomized") || value.includes("randomised")) return "clinical_trial";
  if (value.includes("chapter") || value === "incollection" || value === "inbook") return "book_chapter";
  if (value.includes("conference") || value.includes("inproceedings")) return "conference_paper";
  if (value === "book" || value === "monograph") return "book";
  if (value.includes("article")) return "article";
  return `raw:${value.replace(/\s+/g, " ")}`;
}

export function documentCategoryLabel(raw: string | null | undefined): string {
  return categoryLabel(documentCategory(raw));
}
