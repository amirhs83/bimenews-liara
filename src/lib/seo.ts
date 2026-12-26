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

export function archivePath(page: number) {
  return page > 1 ? `/archive?page=${page}` : "/archive";
}

export function categoryPath(slug: string, page = 1) {
  return `/category/${slug}` + (page > 1 ? `?page=${page}` : "");
}

export function listingMeta(title: string, description: string, page: number) {
  const label = `صفحه ${faDigits(page)}`;
  return {
    title: page === 1 ? title : `${title} — ${label}`,
    description: page === 1 ? description : `${label} | ${description}`,
  };
}

const categoryDetails = new Map<string, { title: string; description: string }>([
  ["insurance-market", {
    title: "اخبار بازار بیمه ایران",
    description: "آخرین اخبار شرکت‌های بیمه در ایران، آمار حق‌بیمه و خسارت، تغییرات مدیریتی و تحولات بازار بیمه کشور را بخوانید.",
  }],
  ["international", {
    title: "اخبار صنعت بیمه جهان و بیمه اتکایی",
    description: "اخبار بازارهای بین‌المللی بیمه، فعالیت بیمه‌گران جهان، تحولات بیمه اتکایی و تغییر مقررات بیمه در کشورهای مختلف.",
  }],
  ["insurtech", {
    title: "اخبار اینشورتک و فناوری‌های صنعت بیمه",
    description: "تازه‌های بیمه دیجیتال، استارتاپ‌های اینشورتک، فروش آنلاین بیمه، ارزیابی خسارت و کاربرد هوش مصنوعی در صنعت بیمه.",
  }],
  ["rules", {
    title: "قوانین و مقررات بیمه و بخشنامه‌های بیمه مرکزی",
    description: "اخبار مصوبات شورای عالی بیمه، آیین‌نامه‌ها و بخشنامه‌های بیمه مرکزی و تغییرات مقررات شرکت‌های بیمه و حقوق بیمه‌گذاران.",
  }],
  ["video", {
    title: "ویدئوهای صنعت بیمه و گفت‌وگوهای تخصصی",
    description: "گزارش‌های ویدئویی از رویدادهای صنعت بیمه و گفت‌وگو با مدیران و کارشناسان درباره بازار بیمه ایران و جهان را تماشا کنید.",
  }],
  ["magazine", {
    title: "شماره‌های ماهنامه و گزارش‌های تخصصی صنعت بیمه",
    description: `شماره‌های ماهنامه ${siteName}، گزارش‌های تحلیلی، پرونده‌های ویژه و گفت‌وگوهای تخصصی درباره صنعت بیمه را مرور کنید.`,
  }],
]);

export function categoryMeta(category: { name: string; slug: string }, page: number) {
  const details = categoryDetails.get(category.slug);
  return listingMeta(
    details?.title ?? category.name,
    details?.description ?? `آرشیو اخبار و تحلیل‌های ${category.name} در ${siteName}`,
    page,
  );
}

export function archiveMeta(page: number) {
  return listingMeta(
    "آرشیو آخرین اخبار صنعت بیمه ایران و جهان",
    "آخرین اخبار شرکت‌های بیمه، مقررات بیمه مرکزی، اینشورتک و بازارهای بین‌المللی بیمه را به ترتیب انتشار از جدیدترین خبر مرور کنید.",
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
