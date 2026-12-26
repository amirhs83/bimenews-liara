import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveMeta, archivePath, categoryMeta, categoryPath, isSelfCanonical, newsCanonical, newsMeta, pageNumber } from "../src/lib/seo";
import { articleVideo, jsonLd, publisher, website } from "../src/lib/structured-data";
import { absoluteUrl, postUrl, siteName } from "../src/lib/site";
import { newsPath, storedNewsSlug, legacyNewsRedirect } from "../src/lib/news-path";
import { generatedNewsSlug, editorialSlug, unusableNewsSlug } from "../src/lib/newsroom/slug";
import { draftFields, parsePayload } from "../src/lib/newsroom/protocol";
import { recordView } from "../src/lib/record-view";

test("the archive and category first pages have one URL", () => {
  assert.equal(archivePath(1), "/archive");
  assert.equal(archivePath(2), "/archive?page=2");
  assert.equal(categoryPath("international", 1), "/category/international");
  assert.equal(categoryPath("international", 2), "/category/international?page=2");
  assert.equal(pageNumber(undefined), 1);
  assert.equal(pageNumber("2"), 2);
  for (const bad of ["0", "1.5", "2x", "-1", "9007199254740992", ["2", "3"]]) {
    assert.equal(pageNumber(bad), null);
  }
});

test("category title gets the brand only from the layout and each page has its own description", () => {
  const cat = { slug: "insurance-market", name: "بازار" };
  assert.equal(categoryMeta(cat, 1).title, "اخبار بازار بیمه ایران");
  assert.ok(!categoryMeta(cat, 2).title.includes(siteName));
  assert.notEqual(categoryMeta(cat, 1).description, categoryMeta(cat, 2).description);
  assert.equal(categoryMeta({ slug: "custom", name: "تحلیل" }, 1).title, "تحلیل");
});

test("the six public sections and archive have distinct and paginated metadata", () => {
  const slugs = ["insurance-market", "international", "insurtech", "rules", "video", "magazine"];
  const listings = [...slugs.map(slug => (page: number) => categoryMeta({ slug, name: "fallback" }, page)), archiveMeta];
  const first = listings.map(meta => meta(1));
  assert.equal(new Set(first.map(m => m.title)).size, listings.length);
  assert.equal(new Set(first.map(m => m.description)).size, listings.length);
  for (const meta of listings) {
    assert.ok(!meta(1).title.includes(siteName));
    assert.ok(!meta(1).title.includes("fallback"));
    assert.match(meta(2).title, /صفحه ۲/);
    assert.match(meta(2).description, /صفحه ۲/);
  }
});

test("publisher and website share the public brand and JSON-LD preserves editorial text", () => {
  assert.equal(publisher.name, siteName);
  assert.equal(website.name, publisher.name);
  assert.equal(website.url, publisher.url);
  const data = { headline: "الف </script> ب", publisher };
  assert.ok(!jsonLd(data).includes("<"));
  assert.deepEqual(JSON.parse(jsonLd(data)), data);
});

test("video schema uses the original publication time, absolute media URLs and recorded seconds", () => {
  const video = {
    title: "گفت‌وگو", lead: "خبر بیمه", videoType: "UPLOAD", videoDuration: 125,
    videoUrl: "/uploads/interview.mp4", publishedAt: new Date("2026-12-01T10:00:00+03:30"),
  };
  const thumb = "https://cdn.example.org/interview.jpg";
  assert.deepEqual(articleVideo(video, thumb), {
    "@type": "VideoObject", name: video.title, description: video.lead,
    contentUrl: absoluteUrl(video.videoUrl), thumbnailUrl: thumb,
    uploadDate: "2026-12-01T06:30:00.000Z", duration: "PT125S",
  });
  const unknown = articleVideo({ ...video, videoDuration: null }, "/cover.jpg");
  assert.ok(unknown);
  assert.equal(unknown.thumbnailUrl, absoluteUrl("/cover.jpg"));
  assert.ok(!jsonLd(unknown).includes("duration"));
  for (const videoType of ["NONE", "APARAT", "YOUTUBE"]) {
    assert.equal(articleVideo({ ...video, videoType }, thumb), undefined);
  }
  for (const missing of [null, "", "#", "https://picsum.photos/100", "data:image/png;base64,abc"]) {
    assert.equal(articleVideo(video, missing), undefined);
    assert.equal(articleVideo({ ...video, videoUrl: missing }, thumb), undefined);
  }
});

test("editor's metadata wins and automatic previews leave the editorial content alone", () => {
  const post = { title: "تیتر خبری ".repeat(18), lead: "متن لید ".repeat(40) };
  const meta = newsMeta(post);
  assert.ok(meta.title.length <= 71 && meta.description.length <= 166);
  assert.ok(post.title.length > 100 && post.lead.length > 200);
  assert.equal(newsMeta({ title: "نتیجه آزمون", lead: "توضیح کوتاه" }).description, "نتیجه آزمون — توضیح کوتاه");
  assert.ok(!newsMeta({ title: "عنوان ".repeat(11) + "و نکته باقیمانده", lead: "" }).title.endsWith(" و…"));
  assert.deepEqual(newsMeta({ ...post, metaTitle: "عنوان دستی | " + siteName, metaDescription: "خلاصه دستی" }),
    { title: "عنوان دستی", description: "خلاصه دستی" });
});

test("keep legacy URLs resolvable without renaming stored news or changing other URLs", () => {
  for (const slug of ["شرکت-های-بیمه-اتکایی-در-ژاپن-nw9", "مونیخ-ری-در-سال-۲۰۲۷-nw7"]) {
    const old = storedNewsSlug(slug);
    assert.notEqual(old, slug);
    assert.equal(legacyNewsRedirect(old), slug);
    assert.equal(legacyNewsRedirect(slug), undefined);
    assert.equal(newsPath(old), "/news/" + slug);
    assert.equal(postUrl(old), absoluteUrl("/news/" + slug));
    assert.equal(decodeURI(newsCanonical(old, newsPath(old))), postUrl(old));
    assert.equal(decodeURI(newsCanonical(old, "/news/" + old)), postUrl(old));
    assert.ok(unusableNewsSlug(old));
  }
  assert.equal(newsPath("عادی"), "/news/عادی");
  assert.ok(isSelfCanonical({ slug: "عادی", canonicalUrl: "/news/عادی" }));
  assert.ok(!isSelfCanonical({ slug: "عادی", canonicalUrl: "https://source.example/article" }));
});

test("reject translation and photo boilerplate as slugs without rejecting the draft", () => {
  const title = "لطفا تیتر انگلیسی مورد نظر خود را برای ترجمه ارسال کنید";
  const draft = (headline: string, slug?: string) => draftFields(parsePayload({
    post: { title: headline, seo: { slug }, content_text: "متن" }, meta: { newsroom_id: 23 },
  }), "cat", new Date(0));
  const result = draft(title);
  assert.equal(result.status, "DRAFT");
  assert.equal(result.slug, "news-nw23");
  assert.equal(draft("خبر نهایی", "خرید-حقوق-نشر-باز-شدن-در-برگه-جدید").slug, "خبر-نهایی-nw23");
  assert.equal(draft("خبر نهایی", "editor-selected").slug, "editor-selected");
  assert.equal(generatedNewsSlug("عکس جدید از بیمه ایران", "23"), "عکس-جدید-از-بیمه-ایران-nw23");
  assert.equal(editorialSlug(result, { title: "خبر نهایی", slug: result.slug }), "خبر-نهایی-nw23");
  const auto = draft("نسخه اولیه");
  const input = { title: "خبر نهایی", slug: auto.slug };
  assert.equal(editorialSlug(auto, input), "خبر-نهایی-nw23");
  assert.equal(editorialSlug(auto, { ...input, slug: "custom" }), "custom");
  assert.equal(editorialSlug({ ...auto, status: "PUBLISHED" }, input), auto.slug);
});

test("deduplicated visits do not write, and a concurrent edit keeps its newer timestamp", async () => {
  const original = new Date(1000), edited = new Date(2000);
  let current = { id: "p", views: 41, updatedAt: original };
  let attempts = 0;
  const posts = {
    async findFirst() { return { ...current }; },
    async updateManyAndReturn({ where, data }) {
      attempts++;
      if (attempts === 1) current = { ...current, updatedAt: edited };
      assert.equal(where.id, current.id);
      assert.equal(where.status, "PUBLISHED");
      assert.equal(where.hasOwnPage, true);
      assert.equal(where.slug, "slug");
      assert.deepEqual(data, { views: { increment: 1 }, updatedAt: where.updatedAt });
      if (where.updatedAt !== current.updatedAt) return [];
      current.views++;
      return [{ views: current.views }];
    },
  } as unknown as Parameters<typeof recordView>[0];
  assert.deepEqual(await recordView(posts, "slug", () => false), { views: 41, counted: false });
  assert.equal(attempts, 0);
  assert.deepEqual(await recordView(posts, "slug", () => true), { views: 42, counted: true });
  assert.equal(attempts, 2);
  assert.equal(current.updatedAt, edited);
});
