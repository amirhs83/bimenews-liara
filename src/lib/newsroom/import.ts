import { draftFields, newsroomPostId, NewsroomError, type NewsroomPayload, type ImportedPost, type ImportResult } from "./protocol";
import { embeddedVideo, type PreparedMedia } from "./media";

export type DraftInput = {
  fields: ReturnType<typeof draftFields>;
  tags: string[];
  image?: PreparedMedia;
  imageAlt?: string;
  video?: PreparedMedia;
  embed?: ReturnType<typeof embeddedVideo>;
};

export type ImportDependencies = {
  findPost: (id: string) => Promise<ImportedPost | null>;
  findCategory: (nameOrSlug: string) => Promise<{ id: string } | null>;
  defaultCategory: string | undefined;
  prepareMedia: (url: string, kind: "image" | "video", id: number) => Promise<PreparedMedia>;
  createDraft: (input: DraftInput) => Promise<ImportedPost>;
  now: () => Date;
};

export async function importDraft(payload: NewsroomPayload, deps: ImportDependencies): Promise<ImportResult> {
  const id = newsroomPostId(payload);
  const existing = await deps.findPost(id);
  // Import is create-only: retries never replace editors' content, media, status or placements.
  if (existing) return { ...existing, created: false };
  const categoryName = payload.post.category || deps.defaultCategory;
  if (!categoryName) throw new NewsroomError(422, "دسته‌بندی خبر یا NEWSROOM_DEFAULT_CATEGORY را مشخص کنید");
  const category = await deps.findCategory(categoryName);
  if (!category) throw new NewsroomError(422, "دسته‌بندی باید با نام یا نامک یکی از دسته‌بندی‌های موجود بیمه‌نیوز برابر باشد");
  const fields = draftFields(payload, category.id, deps.now());
  const media = payload.post.media;
  const embed = media?.video_url ? embeddedVideo(media.video_url) : null;
  // Validate/download all files before any storage/database writes.
  const image = media?.image_url ? await deps.prepareMedia(media.image_url, "image", payload.meta.newsroom_id) : undefined;
  const video = media?.video_url && !embed ? await deps.prepareMedia(media.video_url, "video", payload.meta.newsroom_id) : undefined;
  try {
    const post = await deps.createDraft({ fields, tags: [...new Set(payload.post.tags || [])], image, imageAlt: media?.image_alt, video, embed });
    return { ...post, created: true };
  } catch (error) {
    // A concurrent retry may have won the unique Post.id constraint.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const winner = await deps.findPost(id);
      if (winner) return { ...winner, created: false };
      throw new NewsroomError(409, "نامک خبر یا برچسب تکراری است؛ نامک را در پنل اصلاح و دوباره ارسال کنید");
    }
    throw error;
  }
}
