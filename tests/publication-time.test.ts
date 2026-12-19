import assert from "node:assert/strict";
import { test } from "node:test";
import { publicationIso, tehranInput } from "../src/lib/editorial-time";
import { faDate, faTime } from "../src/lib/post-format";

test("the editor and public pages agree on the Tehran publication minute", () => {
  const instant = new Date("2026-12-19T13:09:00.000Z");
  assert.equal(tehranInput(instant), "2026-12-19T16:39");
  assert.equal(publicationIso("2026-12-19T16:39"), instant.toISOString());
  assert.equal(faTime(instant), "۱۶:۳۹");
});

test("a midnight publication uses Tehran's calendar day", () => {
  const instant = new Date("2026-12-18T20:30:00.000Z");
  assert.equal(tehranInput(instant), "2026-12-19T00:00");
  assert.equal(publicationIso("2026-12-19T00:00"), instant.toISOString());
  assert.equal(faDate(instant), "۱۴۰۵/۹/۲۸");
  assert.equal(faTime(instant), "۰۰:۰۰");
});

test("editing another field preserves the exact publication timestamp", () => {
  const original = "2026-12-19T13:09:47.263Z";
  assert.equal(publicationIso("2026-12-19T16:39", original), original);
  assert.equal(publicationIso("2026-12-19T16:40", original), "2026-12-19T13:10:00.000Z");
});

test("historical dates use the Tehran rules in effect on the publication date", () => {
  assert.equal(publicationIso("2020-07-20T13:25"), "2020-07-20T08:55:00.000Z");
  assert.equal(publicationIso("2020-03-21T00:04"), null);
  assert.equal(publicationIso("2026-02-29T12:00"), null);
  assert.equal(publicationIso(""), null);
});
