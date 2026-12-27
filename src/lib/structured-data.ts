import { absoluteUrl, siteName, siteUrl } from "./site";

// Keep editorial text inside its JSON-LD script even if it includes markup.
export function jsonLd(value: object) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export const publisher = {
  "@type": "NewsMediaOrganization",
  name: siteName,
  url: siteUrl,
  logo: {
    "@type": "ImageObject",
    url: absoluteUrl("/og-default.png"),
    width: 1200,
    height: 630,
  },
};

export const website = {
  "@type": "WebSite",
  name: siteName,
  url: siteUrl,
  inLanguage: "fa-IR",
};

function mediaUrl(value?: string | null) {
  if (!value || !/^(?:https?:\/\/|\/(?!\/))/i.test(value)) return;
  try {
    const url = new URL(value, siteUrl);
    if (url.username || url.password || /(^|\.)picsum\.photos$/i.test(url.hostname)) return;
    return url.href;
  } catch {
    return;
  }
}

type ArticleImage = {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
};

export function articlePreview(post: {
  title: string;
  ogImage: ArticleImage | null;
  homeImage: ArticleImage | null;
  innerImage: ArticleImage | null;
  homeImageAlt: string;
  innerImageAlt: string;
}) {
  function preview(image: ArticleImage | null, alt?: string) {
    const url = mediaUrl(image?.url);
    if (!image || !url) return;
    return { url, alt: alt?.trim() || image.alt?.trim() || post.title };
  }

  // The editor's explicit share image wins. For the automatic choice, prefer
  // an existing large photo without changing the visible photo or its crop.
  const selected = preview(post.ogImage);
  if (selected) return selected;
  const home = preview(post.homeImage, post.homeImageAlt);
  const inner = preview(post.innerImage, post.innerImageAlt);
  const large = (image: ArticleImage | null) =>
    !!image?.width && !!image.height && image.width >= 1200 && image.width * image.height > 300_000;
  if (inner && large(post.innerImage) && !large(post.homeImage)) return inner;
  return home ?? inner;
}

// A scheduled story may be saved before its first publication.
export function articleModifiedAt(post: { publishedAt: Date; updatedAt: Date }) {
  return (post.updatedAt > post.publishedAt ? post.updatedAt : post.publishedAt).toISOString();
}

type VideoPost = {
  title: string;
  lead: string;
  videoType: string;
  videoUrl: string | null;
  videoDuration: number | null;
  publishedAt: Date;
};

export function articleVideo(post: VideoPost, thumbnail?: string | null) {
  // Only locally published videos have a known publication date. A third-party
  // player's original upload date cannot be inferred from the embedding article.
  if (post.videoType !== "UPLOAD") return;
  const contentUrl = mediaUrl(post.videoUrl);
  const thumbnailUrl = mediaUrl(thumbnail);
  if (!contentUrl || !thumbnailUrl || !post.title.trim() || !Number.isFinite(post.publishedAt.getTime())) return;
  const seconds = post.videoDuration;
  return {
    "@type": "VideoObject",
    name: post.title,
    description: post.lead.trim() || undefined,
    thumbnailUrl,
    uploadDate: post.publishedAt.toISOString(),
    duration: seconds && seconds > 0 && Number.isInteger(seconds) ? `PT${seconds}S` : undefined,
    contentUrl,
  };
}
