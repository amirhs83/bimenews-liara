import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";
import { articleModifiedAt, articlePreview } from "../src/lib/structured-data";
import { canRetryPublicImage, newsGridSizes } from "../src/lib/news-images";
import { absoluteUrl } from "../src/lib/site";
import MagazineSection from "../src/components/petro/magazine-section";
import SmartImage from "../src/components/petro/smart-image";
import type { HomePost } from "../src/lib/home-data";

test("old market links redirect once, keeping pagination and campaign parameters", async () => {
  const origin = "https://example.invalid";
  const run = (path: string, method = "GET") => middleware(new NextRequest(origin + path, { method }));
  for (const method of ["GET", "HEAD"]) {
    for (const slug of ["market", "regulation"]) {
      const source = "/category/" + slug;
      const target = origin + "/category/insurance-market";
      const response = await run(source + "?page=3&utm_source=test", method);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), target + "?page=3&utm_source=test");
      assert.equal((await run(source + "?page=1", method)).headers.get("location"), target);
    }
  }
  for (const path of ["/category/insurance-market", "/category/market-news", "/category/international", "/archive?q=market"]) {
    assert.equal((await run(path)).headers.get("location"), null);
  }
  assert.equal((await run("/category/market", "POST")).headers.get("location"), null);
  assert.equal((await run("/category/reports")).status, 307);
});

test("the magazine date follows the lead post in Tehran, with no invented date for an empty slot", () => {
  const headline: HomePost = {
    id: "a", publishedAt: "2026-07-30T20:31:00.000Z", title: "شماره اول", lead: "",
    href: "/news/issue", date: "", time: "", category: "ماهنامه", categoryKey: "magazine",
    imageAlt: "", kicker: null, videoDuration: null, isUploadedVideo: false, videoUrl: null,
  };
  const render = (items: HomePost[]) => renderToStaticMarkup(createElement(MagazineSection, { items }));
  const html = render([headline, { ...headline, id: "b", publishedAt: "2025-01-01T00:00:00Z" }]);
  assert.match(html, /<time [^>]*dateTime="2026-07-30T20:31:00.000Z">۹ مرداد ۱۴۰۵<\/time>/i);
  assert.match(html, /href="\/news\/issue"/);
  assert.doesNotMatch(render([]), /<time|>\|</);
});

test("only priority news pictures signal high fetch priority, including their preload", () => {
  const render = (priority: boolean) => renderToStaticMarkup(createElement(SmartImage, {
    src: "/cover.jpg", alt: "خبر", priority, sizes: newsGridSizes,
  }));
  const lead = render(true);
  assert.match(lead, /<link [^>]*fetchpriority="high"/i);
  assert.match(lead, /<img [^>]*fetchpriority="high"/i);
  assert.doesNotMatch(lead, /loading="lazy"/);
  const card = render(false);
  assert.match(card, /loading="lazy"/);
  assert.ok(card.includes(newsGridSizes));
  assert.doesNotMatch(card, /fetchpriority="high"|rel="preload"/i);
});

test("only small public uploads can bypass a failed thumbnail", () => {
  const url = "https://c267562.parspack.net/00000000-0000-0000-0000-000000000000.jpg";
  assert.ok(canRetryPublicImage({ url, size: 512 * 1024 }));
  assert.equal(canRetryPublicImage(null), false);
  for (const size of [0, -1, 512 * 1024 + 1]) assert.equal(canRetryPublicImage({ url, size }), false);
  for (const invalid of [url + "?v=1", "/api/media/test.jpg", url.replace("https:", "http:"),
    url.replace("c267562", "other"), url.replace("jpg", "svg")]) {
    assert.equal(canRetryPublicImage({ url: invalid, size: 1000 }), false);
  }
});

test("previews respect the editor and use the chosen picture's own description", () => {
  const home = { url: "/home.jpg", width: 640, height: 360, alt: "" };
  const inner = { url: "/inner.jpg", width: 1280, height: 720, alt: "" };
  const post = { title: "خبر", ogImage: null, homeImage: home, homeImageAlt: "جلد", innerImage: inner, innerImageAlt: "داخل" };
  assert.deepEqual(articlePreview(post), { url: absoluteUrl(inner.url), alt: "داخل" });
  assert.deepEqual(articlePreview({ ...post, ogImage: { ...home, alt: "انتخاب دبیر" } }),
    { url: absoluteUrl(home.url), alt: "انتخاب دبیر" });
  assert.deepEqual(articlePreview({ ...post, innerImage: null }), { url: absoluteUrl(home.url), alt: "جلد" });
  assert.equal(articlePreview({ ...post, homeImage: null, innerImage: null }), undefined);
  assert.equal(articlePreview({ ...post, homeImage: null, innerImage: { ...inner, url: "https://picsum.photos/400" } }), undefined);
});

test("scheduled stories never advertise a modification before first publication", () => {
  const publishedAt = new Date(2000);
  assert.equal(articleModifiedAt({ publishedAt, updatedAt: new Date(1000) }), publishedAt.toISOString());
  assert.equal(articleModifiedAt({ publishedAt, updatedAt: new Date(3000) }), new Date(3000).toISOString());
});
