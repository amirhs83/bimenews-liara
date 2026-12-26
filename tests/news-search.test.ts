import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_NEWS_SEARCH_LENGTH, newsSearchFilter, newsSearchPageUrl, newsSearchQuery,
} from "../src/lib/news-search";

test("blank searches preserve the unfiltered archive", () => {
  assert.equal(newsSearchQuery(undefined), "");
  assert.equal(newsSearchQuery(" \u200c "), "");
  assert.deepEqual(newsSearchFilter(""), {});
  assert.equal(newsSearchPageUrl("", 1), "/archive");
  assert.equal(newsSearchPageUrl("", 2), "/archive?page=2");
});

test("Persian news queries accept half-spaces and Arabic letter variants", () => {
  const query = newsSearchQuery(["  بيمه‌گزار رسيدگي  ", "unused"]);
  assert.equal(query, "بيمه‌گزار رسيدگي");
  const { AND } = newsSearchFilter(query);
  assert.ok(Array.isArray(AND));
  assert.equal(AND.length, 3);
  assert.ok(AND[0].OR?.some(
    (item) => JSON.stringify(item) === JSON.stringify({ title: { contains: "بیمه", mode: "insensitive" } })
  ));
  assert.ok(AND[2].OR?.some(
    (item) => JSON.stringify(item) === JSON.stringify({ lead: { contains: "رسیدگی", mode: "insensitive" } })
  ));
});

test("percent, underscore and backslash are matched literally", () => {
  const match = { contains: "۱۰\\%\\_\\\\", mode: "insensitive" };
  assert.deepEqual(newsSearchFilter("۱۰%_\\"), {
    AND: [{ OR: [{ title: match }, { lead: match }, { kicker: match }] }],
  });
});

test("search links keep the query and page number", () => {
  const query = "بیمه و بازار + ۱۰٪";
  for (const page of [1, 2]) {
    const url = new URL(newsSearchPageUrl(query, page), "https://bimenews.com");
    assert.equal(url.pathname, "/archive");
    assert.equal(url.searchParams.get("page"), page === 1 ? null : String(page));
    assert.equal(url.searchParams.get("q"), query);
  }
  assert.equal(newsSearchQuery("الف".repeat(200)).length, MAX_NEWS_SEARCH_LENGTH);
  assert.equal(newsSearchQuery("بیمه\0"), "بیمه");
});
