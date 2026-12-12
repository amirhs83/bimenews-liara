import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

export class CategoryTransferError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function previewCategoryTransfer(
  tx: Prisma.TransactionClient, sourceId: string, targetId: string,
) {
  if (sourceId === targetId) throw new CategoryTransferError("دستهٔ مبدأ و مقصد باید متفاوت باشند");
  const categories = await tx.category.findMany({
    where: { id: { in: [sourceId, targetId] } }, select: { id: true, name: true },
  });
  const source = categories.find(c => c.id === sourceId);
  const target = categories.find(c => c.id === targetId);
  if (!source || !target) throw new CategoryTransferError("دسته‌بندی مبدأ یا مقصد پیدا نشد", 404);
  const posts = await tx.post.findMany({
    where: { OR: [{ categoryId: sourceId }, { categories: { some: { categoryId: sourceId } } }] },
    orderBy: { id: "asc" },
    select: {
      id: true, categoryId: true, status: true, updatedAt: true,
      categories: { select: { categoryId: true }, orderBy: { categoryId: "asc" } },
    },
  });
  // Reject a stale confirmation, including changes to secondary memberships.
  const revision = createHash("sha256").update(JSON.stringify({ source, target, posts })).digest("hex");
  return {
    source, target, revision, total: posts.length,
    published: posts.filter(p => p.status === "PUBLISHED").length,
    draft: posts.filter(p => p.status === "DRAFT").length,
    scheduled: posts.filter(p => p.status === "SCHEDULED").length,
  };
}

/** Caller must use one Serializable transaction. Only taxonomy is modified. */
export async function transferCategoryPosts(
  tx: Prisma.TransactionClient, sourceId: string, targetId: string, revision: string,
) {
  if (sourceId === targetId) throw new CategoryTransferError("دستهٔ مبدأ و مقصد باید متفاوت باشند");
  await tx.$queryRaw(Prisma.sql`
    SELECT p."id" FROM "Post" p
    WHERE p."categoryId" = ${sourceId} OR EXISTS (
      SELECT 1 FROM "PostCategory" pc WHERE pc."postId" = p."id" AND pc."categoryId" = ${sourceId}
    ) ORDER BY p."id" FOR UPDATE
  `);
  const preview = await previewCategoryTransfer(tx, sourceId, targetId);
  if (preview.revision !== revision) {
    throw new CategoryTransferError("خبرها یا دسته‌بندی‌ها تغییر کرده‌اند؛ تعداد را دوباره بررسی و تأیید کنید", 409);
  }
  if (preview.total === 0) return preview;

  // Add target links first; posts already in both categories remain single entries.
  await tx.$executeRaw(Prisma.sql`
    INSERT INTO "PostCategory" ("postId", "categoryId")
    SELECT p."id", ${targetId} FROM "Post" p
    WHERE p."categoryId" = ${sourceId} OR EXISTS (
      SELECT 1 FROM "PostCategory" pc WHERE pc."postId" = p."id" AND pc."categoryId" = ${sourceId}
    ) ON CONFLICT ("postId", "categoryId") DO NOTHING
  `);
  // Deliberately bypass Prisma's @updatedAt. No content, publication dates,
  // modification dates, status, media, views or homepage placements are written.
  await tx.$executeRaw(Prisma.sql`
    UPDATE "Post" SET "categoryId" = ${targetId} WHERE "categoryId" = ${sourceId}
  `);
  await tx.$executeRaw(Prisma.sql`
    DELETE FROM "PostCategory" WHERE "categoryId" = ${sourceId}
  `);
  return preview;
}
