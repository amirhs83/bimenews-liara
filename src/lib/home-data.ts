// Data layer for the public homepage.
// Sections with manual layout come from SectionPlacement (ordered by position);
// automatic sections (latest / most-viewed) are plain queries.
// Only PUBLISHED posts whose publishedAt is in the past are ever returned.

import { db } from "./db";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { newsPath } from "./news-path";
import { faDate, faTime, faDuration } from "./post-format";

export interface HomePost {
  id: string;
  title: string;
  lead: string;
  kicker: string | null;
  category: string;
  categoryKey: string;
  date: string;
  time: string;
  publishedAt: string; // ISO timestamp — used for relative-time display
  href: string | null; // null when the post has no dedicated page
  imageUrl?: string;
  imageAlt: string;
  videoUrl: string | null;
  isUploadedVideo: boolean;
  videoDuration: string | null;
}

function toHomePost(p: Prisma.PostGetPayload<{ select: typeof postSelect }>): HomePost {
  const publishedAt = new Date(p.publishedAt);
  return {
    id: p.id,
    title: p.title,
    lead: p.lead,
    kicker: p.kicker,
    category: p.category?.name ?? "",
    categoryKey: p.category?.slug ?? "insurance-market",
    date: faDate(publishedAt),
    time: faTime(publishedAt),
    publishedAt: publishedAt.toISOString(),
    href: p.hasOwnPage ? newsPath(p.slug) : null,
    imageUrl: p.homeImage?.url ?? undefined,
    imageAlt: p.homeImageAlt || p.title,
    videoUrl: p.videoUrl ?? null,
    isUploadedVideo: p.videoType === "UPLOAD" && Boolean(p.videoUrl),
    videoDuration: faDuration(p.videoDuration),
  };
}

const postSelect = {
  id: true, slug: true, title: true, lead: true, kicker: true, publishedAt: true,
  hasOwnPage: true, homeImageAlt: true, videoUrl: true, videoType: true, videoDuration: true,
  category: { select: { name: true, slug: true } },
  homeImage: { select: { url: true } },
} as const;

const publishedWhere = () => ({
  status: "PUBLISHED" as const,
  publishedAt: { lte: new Date() },
});

/** Fetch the visible homepage sections together, without fetching article bodies. */
export async function getHomeSections() {
  const sections: Record<string, HomePost[]> = {
    breaking: [], hero: [], videos: [], energy: [], economy: [], magazine: [],
  };
  try {
    const placements = await db.sectionPlacement.findMany({
      where: {
        section: { key: { in: Object.keys(sections) } },
        post: publishedWhere(),
      },
      orderBy: { position: "asc" },
      select: { section: { select: { key: true } }, post: { select: postSelect } },
    });
    for (const { section, post } of placements) {
      sections[section.key].push(toHomePost(post));
    }
  } catch {
    // Keep the existing offline fallback.
  }
  return sections;
}

/** "آخرین مقالات" — automatic, newest first. */
export async function getLatestPosts(limit = 4): Promise<HomePost[]> {
  try {
    const posts = await db.post.findMany({
      where: publishedWhere(),
      orderBy: { publishedAt: "desc" },
      take: limit,
      select: postSelect,
    });
    return posts.map(toHomePost);
  } catch {
    return [];
  }
}

/** "پربازدیدترین" — automatic, by view counter. */
export async function getMostViewedPosts(limit = 5): Promise<HomePost[]> {
  try {
    const posts = await db.post.findMany({
      where: publishedWhere(),
      orderBy: [{ views: "desc" }, { publishedAt: "desc" }],
      take: limit,
      select: postSelect,
    });
    return posts.map(toHomePost);
  } catch {
    return [];
  }
}

export interface NavItem {
  label: string;
  href: string;
  hot?: boolean;
}

/** Navigation items: home and public categories in admin-managed order. */
// Request-scoped only. The header, loading state and footer share one ordered list.
export const getPublicCategories = cache(async () => {
  try {
    return await db.category.findMany({
      where: { slug: { not: "reports" } },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true },
    });
  } catch {
    return [];
  }
});

export async function getNavCategories(): Promise<NavItem[]> {
  const cats = await getPublicCategories();
  return [
    { label: "صفحه اصلی", href: "/", hot: true },
    ...cats.map((c) => ({ label: c.name, href: `/category/${c.slug}` })),
  ];
}
