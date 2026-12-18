import type { FetchArticlesPageParams } from "@/lib/articles";

const NO_USER_SCOPE = "no-user";

function scope(userId: string | null | undefined): string {
  return userId ?? NO_USER_SCOPE;
}

export const protocolKeys = {
  protocol: (userId: string | null | undefined) => ["protocol", scope(userId)] as const,
  databases: (userId: string | null | undefined) => ["protocol-databases", scope(userId)] as const,
  databaseFiles: (userId: string | null | undefined, databaseId: string) =>
    ["protocol-database-files", scope(userId), databaseId] as const,
};

export const screeningKeys = {
  records: (userId: string | null | undefined) => ["screening-records", userId ?? "no-user"] as const,
  decisions: (userId: string | null | undefined) => ["screening-decisions", userId ?? "no-user"] as const,
  resolutions: (userId: string | null | undefined) => ["screening-resolutions", userId ?? "no-user"] as const,
  consensus: (userId: string | null | undefined) => ["calibration-consensus", userId ?? "no-user"] as const,
};

export const articleKeys = {
  all: (userId: string | null | undefined) => ["articles", scope(userId)] as const,
  page: (userId: string | null | undefined, params: FetchArticlesPageParams) => ["articles", scope(userId), "page", params] as const,
  filterOptions: (userId: string | null | undefined) => ["articles", scope(userId), "filters-options"] as const,
  detail: (userId: string | null | undefined, articleId: string | undefined) => ["article", scope(userId), articleId ?? "unknown"] as const,
};
