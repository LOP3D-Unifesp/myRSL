import type { Article } from "@/lib/articles";

export type ChartingSection = "general" | "publication" | "pediatric" | "technical" | "testing" | "research";

type Field = { key: keyof Article; label: string; applies?: (article: Article) => boolean };

// Fields every study is expected to have. "Not reported" counts as filled; the linked report is optional.
const FIELDS: Record<ChartingSection, Field[]> = {
  general: [
    { key: "doi", label: "DOI" },
    { key: "title", label: "Title" },
    { key: "abstract", label: "Abstract" },
    { key: "study_id", label: "Study ID" },
    { key: "source_database", label: "Database" },
    { key: "author", label: "Authors" },
    { key: "first_author", label: "First author" },
    { key: "last_author", label: "Last author" },
    { key: "universities", label: "Universities" },
    { key: "country", label: "Country" },
    { key: "year", label: "Year" },
    { key: "publication_place", label: "Place of publication" },
  ],
  publication: [
    { key: "publication_type", label: "Publication type" },
    { key: "study_design", label: "Study design" },
  ],
  pediatric: [
    { key: "pediatric_level", label: "Pediatric level" },
    { key: "sample_composition", label: "Sample composition" },
    { key: "has_pediatric_participants", label: "Pediatric participants" },
    { key: "sample_size", label: "Number of participants" },
    { key: "age_range", label: "Age range" },
    { key: "amputation_cause", label: "Cause of limb absence" },
    { key: "amputation_level", label: "Level of limb absence" },
    { key: "pediatric_approach", label: "Pediatric approach" },
  ],
  technical: [
    { key: "sensors_used", label: "EMG sensing" },
    { key: "prosthesis_name", label: "Prosthesis name" },
    { key: "prosthesis_level", label: "Prosthesis level" },
    { key: "dof", label: "Degrees of freedom" },
    { key: "control_strategy", label: "Control strategy" },
    { key: "sensors", label: "Additional sensors" },
    { key: "feedback_modalities", label: "Feedback" },
    { key: "manufacturing_method", label: "Manufacturing" },
    { key: "growth_accommodation", label: "Growth accommodation" },
    { key: "technical_innovation", label: "Technical innovation" },
    { key: "technical_challenges", label: "Technical challenges" },
  ],
  testing: [
    { key: "evaluation_type", label: "Evaluation type" },
    { key: "setting", label: "Setting" },
    { key: "functional_tests", label: "Functional tests" },
    { key: "statistical_tests_performed", label: "Inferential tests" },
    { key: "statistical_tests_specified", label: "Which tests", applies: (article) => article.statistical_tests_performed === "Yes" },
    { key: "quantitative_results", label: "Quantitative results" },
    { key: "usage_outcomes", label: "Usage outcomes" },
    { key: "adverse_events", label: "Adverse events" },
    { key: "gaps", label: "Limitations and gaps" },
  ],
  research: [
    { key: "primary_research_question", label: "Primary question" },
    { key: "research_questions", label: "Applicable questions" },
  ],
};

export type Progress = { filled: number; total: number; missing: string[] };

function isFilled(value: unknown) {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim() !== "";
  return value !== null && value !== undefined;
}

export function sectionProgress(article: Article, section: ChartingSection): Progress {
  const fields = FIELDS[section].filter((field) => !field.applies || field.applies(article));
  const missing = fields.filter((field) => !isFilled(article[field.key])).map((field) => field.label);
  return { filled: fields.length - missing.length, total: fields.length, missing };
}

export function chartingProgress(article: Article): Progress {
  const sections = (Object.keys(FIELDS) as ChartingSection[]).map((section) => sectionProgress(article, section));
  return {
    filled: sections.reduce((sum, item) => sum + item.filled, 0),
    total: sections.reduce((sum, item) => sum + item.total, 0),
    missing: sections.flatMap((item) => item.missing),
  };
}
