import { createHash } from "node:crypto";
import sharp from "sharp";
import { detectFileType, uploadLimits } from "../file-validation";
import { parseVideoEmbed } from "../video-embed";
import { NewsroomError, readLimitedBody } from "./protocol";

export function sourceMediaUrl(raw: string, origin: string | undefined, newsroomId: number): URL {
  if (!origin) throw new NewsroomError(503, "NEWSROOM_SOURCE_URL برای دریافت رسانه تنظیم نشده است");
  let base: URL;
  let url: URL;
  try { base = new URL(origin); url = new URL(raw, base); }
  catch { throw new NewsroomError(422, "آدرس رسانه نامعتبر است"); }
  // Only the configured panel's immutable upload route is fetched. No redirects,
  // arbitrary websites, private-network URLs supplied by payloads, or credentials.
  const path = new RegExp(`^/api/newsroom/media/nw${newsroomId}-[0-9]+\\.(png|jpe?g|webp|gif|mp4|webm|mov|m4v)$`, "i");
  if (!/^https?:$/.test(base.protocol) || base.username || base.password ||
      url.origin !== base.origin || url.username || url.password || url.search || url.hash || !path.test(url.pathname)) {
    throw new NewsroomError(422, "رسانه را در همین خبر در پنل نیوزروم آپلود کنید؛ لینک خارجی پذیرفته نمی‌شود");
  }
  return url;
}

export function embeddedVideo(raw: string): { videoType: "APARAT" | "YOUTUBE"; videoUrl: string } | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const parsed = parseVideoEmbed(u.href);
  return parsed ? { videoType: parsed.provider === "aparat" ? "APARAT" : "YOUTUBE", videoUrl: parsed.embedUrl } : null;
}

export type PreparedMedia = {
  key: string; data: Buffer; kind: "image" | "video"; mimeType: string;
  size: number; width?: number; height?: number;
};

export async function prepareMedia(raw: string, kind: "image" | "video", newsroomId: number, deps: {
  origin: string | undefined;
  fetch: typeof fetch;
}): Promise<PreparedMedia> {
  const url = sourceMediaUrl(raw, deps.origin, newsroomId);
  const response = await deps.fetch(url, { redirect: "error", signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new NewsroomError(422, "دریافت رسانه از پنل ناموفق بود؛ فایل و دسترسی سرور را بررسی کنید");
  const data = await readLimitedBody(response, uploadLimits()[kind]);
  const type = detectFileType(data);
  if (!type || type.kind !== kind) throw new NewsroomError(415, "نوع رسانه مجاز نیست؛ تصویر JPG/PNG/WebP یا ویدیوی MP4/WebM ارسال کنید");
  let dimensions: { width?: number; height?: number } = {};
  if (kind === "image") {
    try {
      const meta = await sharp(data, { limitInputPixels: 40_000_000 }).metadata();
      dimensions = { width: meta.width, height: meta.height };
    } catch { throw new NewsroomError(422, "تصویر خراب است یا ابعاد بیش از حد مجاز دارد"); }
  }
  // UUID-shaped, content-addressed key also works with the existing local-media route.
  const hash = createHash("sha256").update("catchnews-media-v1\0").update(data).digest("hex").slice(0, 32);
  const key = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20)}.${type.ext}`;
  return { key, data, kind, mimeType: type.mimeType, size: data.length, ...dimensions };
}
