import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sanitizePostBody } from "../sanitize";
import { slugify } from "../slugify";
import { generatedNewsSlug, unusableNewsSlug } from "./slug";

export class NewsroomError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const text = (max: number) => z.string().trim().max(max).optional();
const payloadSchema = z.object({
  post: z.object({
    rotitle: text(200),
    title: z.string().trim().min(1).max(300),
    lead: text(1500),
    content_html: text(500_000),
    content_text: text(500_000),
    category: text(200),
    tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    seo: z.object({
      meta_title: text(300), meta_description: text(500),
      meta_keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
      slug: text(220),
    }).optional(),
    media: z.object({ image_url: text(2048), image_alt: text(300), video_url: text(2048) }).optional(),
  }),
  meta: z.object({ newsroom_id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }),
});

export type NewsroomPayload = z.infer<typeof payloadSchema>;
export type ImportedPost = { id: string; slug: string; status: string };
export type ImportResult = ImportedPost & { created: boolean };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function parsePayload(input: unknown): NewsroomPayload {
  const parsed = payloadSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") || "payload";
    throw new NewsroomError(422, `فیلد ارسال‌شده نامعتبر است: ${field}`);
  }
  if (!parsed.data.post.content_html && !parsed.data.post.content_text) {
    throw new NewsroomError(422, "متن خبر خالی است");
  }
  if ((parsed.data.post.seo?.meta_keywords?.join(", ").length || 0) > 500) {
    throw new NewsroomError(422, "کلمات کلیدی سئو بیش از حد طولانی است");
  }
  return parsed.data;
}

export function newsroomPostId(payload: NewsroomPayload) {
  // Stable across retries, domain/token changes, and later edits in the site admin.
  return `newsroom-catchnews-${payload.meta.newsroom_id}`;
}

export function draftFields(payload: NewsroomPayload, categoryId: string, now: Date) {
  const p = payload.post;
  const html = p.content_html || p.content_text!.split(/\n\s*\n/).map((s) => `<p>${escapeHtml(s).replace(/\n/g, "<br>")}</p>`).join("");
  const body = sanitizePostBody(html);
  if (!body.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim()) {
    throw new NewsroomError(422, "متن خبر پس از پاک‌سازی خالی است");
  }
  const requestedSlug = p.seo?.slug ? slugify(p.seo.slug) : "";
  if (p.seo?.slug && !requestedSlug) throw new NewsroomError(422, "نامک خبر نامعتبر است");
  return {
    id: newsroomPostId(payload),
    slug: requestedSlug && !unusableNewsSlug(requestedSlug)
      ? requestedSlug : generatedNewsSlug(p.title, String(payload.meta.newsroom_id)),
    title: p.title, body, lead: p.lead || "", categoryId,
    status: "DRAFT" as const,
    publishedAt: now,
    ...(p.rotitle ? { kicker: p.rotitle } : {}),
    ...(p.seo?.meta_title ? { metaTitle: p.seo.meta_title } : {}),
    ...(p.seo?.meta_description ? { metaDescription: p.seo.meta_description } : {}),
    ...(p.seo?.meta_keywords?.length ? { metaKeywords: p.seo.meta_keywords.join(", ") } : {}),
  };
}

export async function readLimitedBody(response: Pick<Response, "body" | "headers">, limit: number): Promise<Buffer> {
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new NewsroomError(413, "حجم داده بیش از حد مجاز است");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new NewsroomError(400, "بدنه درخواست خالی است");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new NewsroomError(413, "حجم داده بیش از حد مجاز است");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}

export function createNewsroomHandler(deps: {
  token: () => string | undefined;
  importDraft: (payload: NewsroomPayload) => Promise<ImportResult>;
}) {
  return async (req: Request): Promise<Response> => {
    const json = (data: unknown, status: number) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
    const secret = deps.token()?.trim();
    if (!secret || secret.length < 32) return json({ ok: false, error: "اتصال نیوزروم هنوز پیکربندی نشده است" }, 503);
    const bearer = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    const supplied = bearer || req.headers.get("x-newsroom-token") || "";
    const hash = (s: string) => createHash("sha256").update(s).digest();
    if (!supplied || !timingSafeEqual(hash(secret), hash(supplied))) return json({ ok: false, error: "توکن ارسال خبر نامعتبر است" }, 401);
    try {
      if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        throw new NewsroomError(415, "درخواست باید JSON باشد");
      }
      const bytes = await readLimitedBody(req, 1024 * 1024);
      let raw: unknown;
      try { raw = JSON.parse(bytes.toString("utf8")); }
      catch { throw new NewsroomError(400, "JSON نامعتبر است"); }
      if (raw && typeof raw === "object" && "ping" in raw && raw.ping === true) {
        return json({ ok: true, pong: true, mode: "draft" }, 200);
      }
      const result = await deps.importDraft(parsePayload(raw));
      return json({ ok: true, ...result, edit_path: `/admin/posts/${result.id}/edit` }, result.created ? 201 : 200);
    } catch (error) {
      if (error instanceof NewsroomError) return json({ ok: false, error: error.message }, error.status);
      // Do not expose payloads, database errors, URLs or credentials in logs/responses.
      console.error("[newsroom] draft import failed");
      return json({ ok: false, error: "ثبت پیش‌نویس ناموفق بود؛ ارسال مجدد امن است" }, 500);
    }
  };
}
