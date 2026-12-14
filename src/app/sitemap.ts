import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { absoluteUrl, postUrl } from "@/lib/site";
import {
  ARCHIVE_SIZE, CATEGORY_SIZE, archivePath, categoryPath, isSelfCanonical,
} from "@/lib/seo";
import { deletedNewsSlugs } from "@/lib/deleted-news-slugs";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const published = { status: "PUBLISHED" as const, publishedAt: { lte: new Date() } };
  // Propagate fetch failures rather than serving a successful, truncated sitemap.
  const [posts, categories, galleryCount] = await Promise.all([
    db.post.findMany({
      where: published,
      orderBy: { publishedAt: "desc" },
      select: {
        slug: true, publishedAt: true, updatedAt: true, hasOwnPage: true, canonicalUrl: true,
        categoryId: true, categories: { select: { categoryId: true } },
      },
    }),
    db.category.findMany({ select: { id: true, slug: true } }),
    db.post.count({ where: { ...published, placements: { some: { section: { key: "gallery" } } } } }),
  ]);

  const counts = new Map<string, number>();
  const entries: MetadataRoute.Sitemap = ["/", "/about", "/contact", "/privacy"].map(path => ({
    url: absoluteUrl(path),
  }));
  for (const post of posts) {
    // Primary and additional categories can contain the same ID.
    for (const id of new Set([post.categoryId, ...post.categories.map(c => c.categoryId)])) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    if (!post.hasOwnPage || deletedNewsSlugs.has(post.slug) || !isSelfCanonical(post)) continue;
    entries.push({
      url: new URL(postUrl(post.slug)).href,
      lastModified: post.updatedAt > post.publishedAt ? post.updatedAt : post.publishedAt,
    });
  }

  const addPages = (total: number, size: number, path: (page: number) => string) => {
    for (let page = 1; page <= Math.max(1, Math.ceil(total / size)); page++) {
      // Next's sitemap serializer writes the URL directly into <loc>.
      entries.push({ url: new URL(absoluteUrl(path(page))).href.replaceAll("&", "&amp;") });
    }
  };
  addPages(posts.length, ARCHIVE_SIZE, n => archivePath(n));
  if (galleryCount) addPages(galleryCount, ARCHIVE_SIZE, n => archivePath(n, true));
  for (const category of categories) {
    if (category.slug === "regulation" || category.slug === "reports") continue;
    addPages(counts.get(category.id) ?? 0, CATEGORY_SIZE, n => categoryPath(category.slug, n));
  }
  return entries;
}
