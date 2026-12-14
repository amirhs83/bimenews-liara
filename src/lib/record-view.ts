import type { PrismaClient } from "@prisma/client";

export async function recordView(
  posts: Pick<PrismaClient["post"], "findFirst" | "updateManyAndReturn">,
  slug: string,
  shouldCount: () => boolean,
) {
  const where = {
    slug, status: "PUBLISHED" as const, publishedAt: { lte: new Date() }, hasOwnPage: true,
  };
  const select = { id: true, views: true, updatedAt: true } as const;
  const post = await posts.findFirst({ where, select });
  if (!post) {
    return null;
  }

  if (!shouldCount()) {
    return { views: post.views, counted: false };
  }

  // Explicitly preserve Prisma's @updatedAt. A simultaneous editorial save must
  // win, so retry against its new timestamp instead of restoring an old one.
  let version = post;
  for (let attempt = 0; attempt < 3; attempt++) {
    const [updated] = await posts.updateManyAndReturn({
      where: { ...where, id: post.id, updatedAt: version.updatedAt },
      data: { views: { increment: 1 }, updatedAt: version.updatedAt },
      select: { views: true },
    });
    if (updated) return { views: updated.views, counted: true };
    const latest = await posts.findFirst({ where: { ...where, id: post.id }, select });
    if (!latest) return null;
    version = latest;
  }
  return { views: version.views, counted: false };
}
