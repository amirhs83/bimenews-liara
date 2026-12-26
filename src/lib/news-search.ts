import type { Prisma } from "@prisma/client";
import { archivePath } from "./seo";

export const MAX_NEWS_SEARCH_LENGTH = 120;

export function newsSearchQuery(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "")
    .replaceAll("\0", "")
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/^[\s\u200c\u200d]+|[\s\u200c\u200d]+$/gu, "")
    .slice(0, MAX_NEWS_SEARCH_LENGTH)
    .trimEnd();
}

export function newsSearchFilter(query: string): Prisma.PostWhereInput {
  const terms = [...new Set(query.split(/[\s\u200c\u200d]+/u).filter(Boolean))];
  if (!terms.length) return {};

  return {
    AND: terms.map((term) => {
      const spellings = [...new Set([
        term,
        term.replace(/[يى]/gu, "ی").replace(/ك/gu, "ک"),
        term.replace(/[یى]/gu, "ي").replace(/ک/gu, "ك"),
      ])];

      return {
        OR: spellings.flatMap((spelling) => {
          // Prisma's contains uses LIKE/ILIKE on PostgreSQL.
          const literal = spelling.replace(/[\\%_]/gu, "\\$&");
          const match = { contains: literal, mode: "insensitive" as const };
          return [{ title: match }, { lead: match }, { kicker: match }];
        }),
      };
    }),
  };
}

export function newsSearchPageUrl(query: string, page: number): string {
  const path = archivePath(page);
  if (!query) return path;
  const params = new URLSearchParams({ q: query });
  return path + (page > 1 ? "&" : "?") + params.toString();
}
