import { createHash } from "node:crypto";
import { db } from "../db";
import { slugify } from "../slugify";
import { getStorageProvider, uploadToStorage } from "../storage";
import { importDraft, type DraftInput } from "./import";
import { prepareMedia, type PreparedMedia } from "./media";
import { NewsroomError, type NewsroomPayload } from "./protocol";

const postSelect = { id: true, slug: true, status: true } as const;

async function storeMedia(file: PreparedMedia | undefined, alt = "") {
  if (!file) return undefined;
  const existing = await db.media.findUnique({
    where: { key: file.key },
    select: { key: true, url: true, provider: true, kind: true, mimeType: true, size: true, width: true, height: true, alt: true },
  });
  if (existing) return existing;
  if (process.env.NODE_ENV === "production" && getStorageProvider() === "local") {
    throw new NewsroomError(503, "ذخیره‌ساز دائمی رسانه در سایت تنظیم نشده است");
  }
  const stored = await uploadToStorage(file.key, file.data, file.mimeType);
  return { ...stored, kind: file.kind, mimeType: file.mimeType, size: file.size, width: file.width, height: file.height, alt };
}

async function createDraft(input: DraftInput) {
  const image = await storeMedia(input.image, input.imageAlt);
  const video = await storeMedia(input.video);
  return db.$transaction(async (tx) => {
    const homeImage = image ? await tx.media.upsert({ where: { key: image.key }, create: image, update: {} }) : undefined;
    const uploadedVideo = video ? await tx.media.upsert({ where: { key: video.key }, create: video, update: {} }) : undefined;
    const tags: { id: string }[] = [];
    for (const name of input.tags) {
      const suffix = createHash("sha256").update(name).digest("hex").slice(0, 12);
      tags.push(await tx.tag.upsert({ where: { name }, update: {}, create: { name, slug: `${slugify(name) || "tag"}-${suffix}` } }));
    }
    return tx.post.create({
      data: {
        ...input.fields,
        ...(homeImage ? { homeImageId: homeImage.id, homeImageAlt: input.imageAlt || "" } : {}),
        ...(uploadedVideo ? { videoType: "UPLOAD", videoUrl: uploadedVideo.url } : input.embed || {}),
        categories: { create: { categoryId: input.fields.categoryId } },
        tags: { create: tags.map((tag) => ({ tagId: tag.id })) },
      },
      select: postSelect,
    });
  });
}

export function receiveNewsroomDraft(payload: NewsroomPayload) {
  return importDraft(payload, {
    findPost: (id) => db.post.findUnique({ where: { id }, select: postSelect }),
    findCategory: (value) => db.category.findFirst({ where: { OR: [{ name: value }, { slug: value }] }, select: { id: true } }),
    defaultCategory: process.env.NEWSROOM_DEFAULT_CATEGORY?.trim(),
    prepareMedia: (url, kind, id) => prepareMedia(url, kind, id, { origin: process.env.NEWSROOM_SOURCE_URL, fetch }),
    createDraft,
    now: () => new Date(),
  });
}
