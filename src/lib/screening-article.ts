import { createArticle } from "@/lib/articles";
import { linkRecordToArticle, suggestStudyId, type ScreeningRecord } from "@/lib/screening";

// Draft article from an accepted record, linked back to it.
export async function createArticleFromRecord(record: ScreeningRecord, existingStudyIds: Array<string | null>): Promise<string> {
  const article = await createArticle({
    is_draft: true,
    title: record.title,
    abstract: record.abstract?.slice(0, 10000) ?? null,
    doi: record.doi,
    author: record.authors?.slice(0, 2000) ?? null,
    year: record.year,
    publication_place: record.journal?.slice(0, 2000) ?? null,
    source_database: record.source_database,
    pdf_url: record.pdf_path,
    pediatric_level: record.pediatric_level as "L1" | "L2" | null,
    study_id: suggestStudyId(record.source_database, existingStudyIds),
  });
  await linkRecordToArticle(record.id, article.id);
  return article.id;
}
