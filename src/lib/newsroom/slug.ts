import { slugify } from "../slugify";
import { legacyNewsRedirect, storedNewsSlug } from "../news-path";

// Look for editorial instructions or licensing boilerplate, not the mere word "ترجمه" or "عکس".
export function unusableNewsSlug(slug: string) {
  const s = slug.replace(/ي/g, "ی").replace(/ك/g, "ک");
  return /(?:لطفا-)?(?:تیتر|عنوان|متن).{0,55}برای-ترجمه.{0,35}(?:ارسال|وارد|ارائه)-کنید/.test(s)
    || /(?:خرید-حقوق-نشر|باز-شدن-در-برگه-جدید|purchase-licensing-rights|opens-new-tab)/.test(s)
    || /^(?:لوگو|تصویر|عکس).{0,90}در-این-تصویر-که-در-تاریخ/.test(s)
    || !!legacyNewsRedirect(slug) || storedNewsSlug(slug) !== slug;
}

export function generatedNewsSlug(title: string, id: string) {
  const base = slugify(title);
  const suffix = "-nw" + id;
  return (unusableNewsSlug(base) || !base ? "news" : base.slice(0, 200 - suffix.length).replace(/-+$/, "")) + suffix;
}

// On draft edits, follow the final headline only while the automatically generated slug is untouched.
export function editorialSlug(
  existing: { id: string; slug: string; status: string; title: string },
  input: { slug?: string | null; title: string },
) {
  const requested = input.slug?.trim() ? slugify(input.slug) : input.title;
  const id = /^newsroom-catchnews-(\d+)$/.exec(existing.id)?.[1];
  if (!id || existing.status !== "DRAFT") return requested;
  if (!input.slug || unusableNewsSlug(requested) ||
      (requested === existing.slug && (existing.slug === generatedNewsSlug(existing.title, id) ||
        existing.slug === slugify(existing.title) + "-nw" + id || existing.slug === "news-nw" + id))) {
    return generatedNewsSlug(input.title, id);
  }
  return requested;
}
