import assert from "node:assert/strict";
import { test } from "node:test";
import { createNewsroomHandler, draftFields, NewsroomError, parsePayload, readLimitedBody, type ImportedPost } from "../src/lib/newsroom/protocol";
import { importDraft, type DraftInput, type ImportDependencies } from "../src/lib/newsroom/import";
import { embeddedVideo, prepareMedia, sourceMediaUrl } from "../src/lib/newsroom/media";
import { MEDIA_KEY_REGEX } from "../src/lib/file-validation";

const token = "test-only-token-never-used-on-a-real-server";
const payload = () => ({
  post: {
    rotitle: "روتیتر", title: "تیتر آزمایشی بیمه", lead: "لید خبر", content_html: "<p>متن خبر <strong>مهم</strong></p>",
    content_text: "متن خبر مهم", excerpt: "خلاصه", category: "بازار بیمه", tags: ["بیمه", "بازار"],
    seo: { meta_title: "عنوان سئو", meta_description: "توضیح سئو", meta_keywords: ["بیمه"], focus_keyword: "تمرکز", slug: "insurance-news" },
    media: { image_url: "", image_alt: "", video_url: "" },
    source: { url: "https://source.example/news/1", published_at_utc: "2020-01-01T00:00:00Z" },
    status: "PUBLISHED", placements: [{ sectionKey: "hero", position: 1 }], views: 100,
    innerImageId: "do-not-touch", ogImageId: "do-not-touch", canonicalUrl: "https://source.example/",
  },
  meta: { newsroom_id: 7, generated_by: "PetroTimes Newsroom", published_at: "2020-01-01T00:00:00Z", quality_score: 90 },
});

function fixture() {
  const posts = new Map<string, ImportedPost>();
  const writes: DraftInput[] = [];
  const deps: ImportDependencies = {
    findPost: async (id) => posts.get(id) || null,
    findCategory: async (name) => ["بازار بیمه", "insurance"].includes(name) ? { id: "category-existing" } : null,
    defaultCategory: "insurance",
    prepareMedia: async () => { throw new Error("unexpected media call"); },
    createDraft: async (draft) => {
      if (posts.has(draft.fields.id)) throw Object.assign(new Error("duplicate"), { code: "P2002" });
      writes.push(draft);
      const post = { id: draft.fields.id, slug: draft.fields.slug, status: draft.fields.status };
      posts.set(post.id, post);
      return post;
    },
    now: () => new Date("2026-12-10T09:00:00Z"),
  };
  return { deps, writes, posts };
}

function request(body: unknown, auth = token) {
  return new Request("https://bimenews.example/api/newsroom/import", {
    method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${auth}` }, body: JSON.stringify(body),
  });
}

test("full sender payload creates only a draft and only mapped editorial fields", async () => {
  const f = fixture();
  const handler = createNewsroomHandler({ token: () => token, importDraft: (p) => importDraft(p, f.deps) });
  const response = await handler(request(payload()));
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.status, "DRAFT");
  assert.equal(result.edit_path, "/admin/posts/newsroom-catchnews-7/edit");
  const fields = f.writes[0].fields;
  assert.equal(fields.kicker, "روتیتر");
  assert.equal(fields.categoryId, "category-existing");
  assert.equal(fields.publishedAt.toISOString(), "2026-12-10T09:00:00.000Z");
  assert.deepEqual(f.writes[0].tags, ["بیمه", "بازار"]);
  for (const key of ["placements", "views", "innerImageId", "ogImageId", "canonicalUrl", "hasOwnPage", "videoType", "focus_keyword"]) assert.equal(key in fields, false, key);
});

test("resending after manual edits/publishing returns existing post without any writes", async () => {
  const f = fixture();
  const p = parsePayload(payload());
  await importDraft(p, f.deps);
  f.posts.set("newsroom-catchnews-7", { id: "newsroom-catchnews-7", slug: "manually-edited-slug", status: "PUBLISHED" });
  f.deps.findCategory = async () => { throw new Error("retry must not resolve category"); };
  const result = await importDraft({ ...p, post: { ...p.post, title: "changed", media: { image_url: "/bad" } } }, f.deps);
  assert.equal(result.created, false);
  assert.equal(result.slug, "manually-edited-slug");
  assert.equal(result.status, "PUBLISHED");
  assert.equal(f.writes.length, 1);
});

test("concurrent deliveries create exactly one post", async () => {
  const f = fixture();
  const results = await Promise.all([importDraft(parsePayload(payload()), f.deps), importDraft(parsePayload(payload()), f.deps)]);
  assert.equal(f.writes.length, 1);
  assert.deepEqual(results.map((p) => p.created).sort(), [false, true]);
});

test("auth failures and authenticated ping never call the importer", async () => {
  const importDraft = async (): Promise<never> => { throw new Error("must not touch DB/storage"); };
  const handler = createNewsroomHandler({ token: () => token, importDraft });
  assert.equal((await handler(request(payload(), "wrong"))).status, 401);
  assert.equal((await createNewsroomHandler({ token: () => undefined, importDraft })(request(payload()))).status, 503);
  assert.equal((await createNewsroomHandler({ token: () => "weak", importDraft })(request(payload()))).status, 503);
  assert.deepEqual(await (await handler(request({ ping: true }))).json(), { ok: true, pong: true, mode: "draft" });
  const x = new Request("https://site.example/", { method: "POST", headers: { "Content-Type": "application/json", "X-Newsroom-Token": token }, body: '{"ping":true}' });
  assert.equal((await handler(x)).status, 200);
});

test("unknown category and malformed payload fail before storage/writes", async () => {
  const f = fixture();
  const bad = payload(); bad.post.category = "unknown";
  await assert.rejects(importDraft(parsePayload(bad), f.deps), (e: unknown) => e instanceof NewsroomError && e.status === 422);
  assert.throws(() => parsePayload({ ...payload(), meta: { newsroom_id: -1 } }));
  assert.throws(() => parsePayload({ ...payload(), post: { title: "hello" } }));
  assert.equal(f.writes.length, 0);
  const missing = payload(); missing.post.category = "";
  await importDraft(parsePayload(missing), f.deps);
  assert.equal(f.writes[0].fields.categoryId, "category-existing");
});

test("XSS is removed; plain text is escaped and empty sanitized content rejected", () => {
  const p = parsePayload(payload());
  p.post.content_html = '<script>alert(1)</script><p onclick="evil()">safe<img src="javascript:evil()"></p>';
  const fields = draftFields(p, "cat", new Date());
  assert.equal(fields.body, "<p>safe</p>");
  p.post.content_html = "<script>alert(1)</script>";
  assert.throws(() => draftFields(p, "cat", new Date()));
  p.post.content_html = "";
  p.post.content_text = "<script>literal text</script>";
  assert.equal(draftFields(p, "cat", new Date()).body, "<p>&lt;script&gt;literal text&lt;/script&gt;</p>");
});

test("oversized streaming requests and malformed JSON are rejected", async () => {
  await assert.rejects(readLimitedBody(new Response("123456"), 5), (e: unknown) => e instanceof NewsroomError && e.status === 413);
  const handler = createNewsroomHandler({ token: () => token, importDraft: async () => { throw new Error("unexpected"); } });
  assert.equal((await handler(request({ huge: "x".repeat(1024 * 1024) }))).status, 413);
  const req = new Request("https://site.example/", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{" });
  assert.equal((await handler(req)).status, 400);
});

test("media URLs are restricted to this article's upload route on configured origin", () => {
  const source = "http://panel.example:3000";
  const file = "/api/newsroom/media/nw7-123.png";
  assert.equal(sourceMediaUrl(file, source, 7).href, source + file);
  for (const url of ["http://127.0.0.1/secret", "//evil.example/file.png", "/api/newsroom/publish-config", "/api/newsroom/media/nw8-123.png", file + "?secret=1", "http://user:pass@panel.example:3000" + file]) {
    assert.throws(() => sourceMediaUrl(url, source, 7), url);
  }
  assert.throws(() => sourceMediaUrl(file, undefined, 7));
  assert.equal(embeddedVideo("javascript:evil()"), null);
  assert.equal(embeddedVideo("https://youtube.com.evil.example/watch?v=a"), null);
  assert.equal(embeddedVideo("https://www.aparat.com/v/example")?.videoType, "APARAT");
});

test("media import checks actual bytes, uses stable storage keys, preserves the image", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0o0AAAAASUVORK5CYII=", "base64");
  const options = { origin: "https://panel.example", fetch: (async (_url, init) => {
    assert.equal(init?.redirect, "error");
    assert.equal(init?.headers, undefined, "site token must not be sent to media server");
    return new Response(png, { headers: { "Content-Type": "text/plain" } });
  }) as typeof fetch };
  const a = await prepareMedia("/api/newsroom/media/nw7-123.png", "image", 7, options);
  const b = await prepareMedia("/api/newsroom/media/nw7-456.png", "image", 7, options);
  assert.equal(a.key, b.key);
  assert.ok(MEDIA_KEY_REGEX.test(a.key));
  assert.deepEqual(a.data, png);
  assert.equal(a.width, 1);
  await assert.rejects(prepareMedia("/api/newsroom/media/nw7-123.png", "image", 7, { ...options, fetch: (async () => new Response("<html>login</html>")) as typeof fetch }));
});

test("a failed media download leaves no partial post", async () => {
  const f = fixture();
  const p = payload(); p.post.media.image_url = "/api/newsroom/media/nw7-123.png";
  f.deps.prepareMedia = async () => { throw new NewsroomError(422, "missing file"); };
  await assert.rejects(importDraft(parsePayload(p), f.deps));
  assert.equal(f.writes.length, 0);
});
