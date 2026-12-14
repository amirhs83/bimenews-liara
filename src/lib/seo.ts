import { faDigits } from "./post-format";
import { absoluteUrl, postUrl, siteName } from "./site";
import { newsPath } from "./news-path";

export const ARCHIVE_SIZE = 20;
export const CATEGORY_SIZE = 12;

export function pageNumber(value: string | string[] | undefined): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

export function archivePath(page: number, gallery = false) {
  const params = new URLSearchParams();
  if (gallery) params.set("section", "gallery");
  if (page > 1) params.set("page", String(page));
  return params.size ? `/archive?${params}` : "/archive";
}

export function categoryPath(slug: string, page = 1) {
  return `/category/${slug}` + (page > 1 ? `?page=${page}` : "");
}

export function listingMeta(title: string, description: string, page: number) {
  const label = `صفحه ${faDigits(page)}`;
  return {
    title: page === 1 ? title : `${title} — ${label}`,
    description: page === 1 ? description : `${label} از ${description}`,
  };
}

const topics = new Map([
  ["insurance-market", "بازار بیمه ایران"],
  ["international", "بین‌الملل و صنعت بیمه جهان"],
  ["insurtech", "اینشورتک و فناوری بیمه"],
  ["rules", "قوانین و مقررات بیمه"],
]);

export function categoryMeta(category: { name: string; slug: string }, page: number) {
  const topic = topics.get(category.slug);
  return listingMeta(
    topic ? `اخبار ${topic}` : category.name,
    `آرشیو اخبار و تحلیل‌های ${topic ?? category.name} در ${siteName}`,
    page,
  );
}

// Keep the editor's canonical, including syndication, but normalize relative and old self-links.
export function newsCanonical(slug: string, override?: string | null) {
  const fallback = postUrl(slug);
  if (!override?.trim()) return fallback;
  try {
    const url = new URL(override, absoluteUrl("/"));
    if (!["http:", "https:"].includes(url.protocol)) return fallback;
    if (url.origin === new URL(fallback).origin && decodeURIComponent(url.pathname) === `/news/${slug}`) {
      url.pathname = newsPath(slug);
    }
    return url.href;
  } catch {
    return fallback;
  }
}

export function isSelfCanonical(post: { slug: string; canonicalUrl?: string | null }) {
  return !post.canonicalUrl ||
    new URL(newsCanonical(post.slug, post.canonicalUrl)).href === new URL(postUrl(post.slug)).href;
}

function excerpt(value: string, limit: number) {
  const text = value.replace(/\s+/gu, " ").trim();
  if (text.length <= limit) return text;
  const head = text.slice(0, limit);
  const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("؟ "), head.lastIndexOf("! "));
  if (sentence >= limit / 2) return head.slice(0, sentence + 1);
  const space = text.lastIndexOf(" ", limit);
  if (space < limit / 2) return text;
  const prefix = text.slice(0, space).replace(/(?:\s+(?:و|یا|به|از|برای|در|با|که|بر|تا|را|این|یک))+$/u, "");
  return prefix.replace(/[،؛:.\s]+$/u, "") + "…";
}

export function newsMeta(post: {
  title: string; metaTitle?: string | null; lead: string; metaDescription?: string | null;
}) {
  const suffix = " | " + siteName;
  let title = post.metaTitle?.trim() || post.title.trim();
  while (title.endsWith(suffix) && title.length > suffix.length) title = title.slice(0, -suffix.length).trim();
  // Never shorten an editor's SEO title. Avoid cutting a number or a word in half.
  if (!post.metaTitle?.trim()) title = excerpt(title, 70);
  const lead = post.lead.trim();
  const summary = lead && lead.length < 65 && !post.title.includes(lead) && !lead.includes(post.title)
    ? `${post.title} — ${lead}` : lead || post.title;
  const description = post.metaDescription?.trim() || excerpt(summary, 165);
  return { title, description };
}
