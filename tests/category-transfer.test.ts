import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import type { Prisma } from "@prisma/client";
import { previewCategoryTransfer, transferCategoryPosts } from "../src/lib/category-transfer";

// Synthetic, in-memory SQL fixture only. Never loads db.ts or environment files.
function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
    CREATE TABLE "Post" (id TEXT PRIMARY KEY, categoryId TEXT, status TEXT, publishedAt TEXT, createdAt TEXT, updatedAt TEXT, title TEXT, body TEXT, views INTEGER);
    CREATE TABLE "PostCategory" (postId TEXT, categoryId TEXT, PRIMARY KEY(postId,categoryId));
    CREATE TABLE "SectionPlacement" (postId TEXT, position INTEGER);
    INSERT INTO "Post" VALUES
      ('old','source','PUBLISHED','2020-01-01','2019-01-01','2020-02-01','Old title','Original body',91),
      ('draft','other','DRAFT','2021-01-01','2020-01-01','2021-02-01','Draft','Draft body',0),
      ('scheduled','source','SCHEDULED','2099-01-01','2022-01-01','2022-02-01','Future','Future body',0),
      ('both','source','PUBLISHED','2023-01-01','2022-01-01','2023-02-01','Both','Body',3),
      ('existing','target','PUBLISHED','2025-01-01','2024-01-01','2025-02-01','Existing','Body',8);
    INSERT INTO "PostCategory" VALUES ('old','source'),('old','other'),('draft','source'),('draft','other'),('both','source'),('both','target'),('existing','target');
    INSERT INTO "SectionPlacement" VALUES ('old',3),('draft',4);
  `);
  let writes = 0;
  const tx = {
    category: { findMany: async ({ where }: any) => ['source','target','other','empty'].filter(id => where.id.in.includes(id)).map(id => ({id,name:id})) },
    post: { findMany: async ({ where }: any) => {
      const source = where.OR[0].categoryId;
      return sql.prepare('SELECT id, categoryId, status, updatedAt FROM "Post" WHERE categoryId = ? OR id IN (SELECT postId FROM "PostCategory" WHERE categoryId = ?) ORDER BY id').all(source,source).map(p => ({
        ...p, updatedAt: new Date(String(p.updatedAt)),
        categories: sql.prepare('SELECT categoryId FROM "PostCategory" WHERE postId = ? ORDER BY categoryId').all(p.id),
      }));
    } },
    $queryRaw: async (query: Prisma.Sql) => { assert.match(query.sql, /ORDER BY p\."id" FOR UPDATE/); return []; },
    $executeRaw: async (query: Prisma.Sql) => {
      writes++;
      // Execute the exact parameterized mutation SQL against an isolated fixture.
      return sql.prepare(query.sql).run(...query.values as string[]).changes;
    },
  } as unknown as Prisma.TransactionClient;
  const snapshot = () => ({ posts: sql.prepare('SELECT * FROM "Post" ORDER BY id').all(), links: sql.prepare('SELECT * FROM "PostCategory" ORDER BY postId,categoryId').all(), placements: sql.prepare('SELECT * FROM "SectionPlacement"').all() });
  return { sql, tx, snapshot, writes: () => writes };
}

test('preview is read-only and counts primary, secondary and all publication states once', async () => {
  const f=fixture(); try {
    const before=f.snapshot(), p=await previewCategoryTransfer(f.tx,'source','target');
    assert.deepEqual([p.total,p.published,p.draft,p.scheduled],[4,2,1,1]);
    assert.equal(f.writes(),0); assert.deepEqual(f.snapshot(),before);
  } finally { f.sql.close(); }
});

test('transfer preserves every post field except source primary category; dates and ordering do not change', async () => {
  const f=fixture(); try {
    const before=f.snapshot(), p=await previewCategoryTransfer(f.tx,'source','target');
    await transferCategoryPosts(f.tx,'source','target',p.revision);
    const after=f.snapshot();
    assert.deepEqual(after.posts.map(p=>({...p})),before.posts.map(p=>({...p,categoryId:p.categoryId==='source'?'target':p.categoryId})));
    assert.deepEqual(after.placements,before.placements);
    assert.deepEqual(after.links,[
      {postId:'both',categoryId:'target'}, {postId:'draft',categoryId:'other'}, {postId:'draft',categoryId:'target'},
      {postId:'existing',categoryId:'target'}, {postId:'old',categoryId:'other'}, {postId:'old',categoryId:'target'},
      {postId:'scheduled',categoryId:'target'},
    ].map(x=>Object.assign(Object.create(null),x)));
    assert.equal((await previewCategoryTransfer(f.tx,'source','target')).total,0);
    const ordered=f.sql.prepare('SELECT id FROM "Post" WHERE status=\'PUBLISHED\' ORDER BY publishedAt DESC').all();
    assert.deepEqual(ordered.map(p=>p.id),['existing','both','old']);
  } finally { f.sql.close(); }
});

test('same or missing categories and stale confirmation cannot write data', async () => {
  const f=fixture(); try {
    const p=await previewCategoryTransfer(f.tx,'source','target');
    await assert.rejects(()=>previewCategoryTransfer(f.tx,'source','source'));
    await assert.rejects(()=>previewCategoryTransfer(f.tx,'source','missing'));
    f.sql.exec('INSERT INTO "PostCategory" VALUES (\'existing\',\'source\')');
    const before=f.snapshot();
    await assert.rejects(()=>transferCategoryPosts(f.tx,'source','target',p.revision),/دوباره/);
    assert.equal(f.writes(),0); assert.deepEqual(f.snapshot(),before);
    const empty=await previewCategoryTransfer(f.tx,'empty','target');
    await transferCategoryPosts(f.tx,'empty','target',empty.revision);
    assert.equal(f.writes(),0);
  } finally { f.sql.close(); }
});

test('transaction rollback restores original category memberships on failure', async () => {
  const f=fixture(); try {
    const before=f.snapshot(), p=await previewCategoryTransfer(f.tx,'source','target');
    f.sql.exec(`CREATE TRIGGER prevent_remove BEFORE DELETE ON "PostCategory" BEGIN SELECT RAISE(ABORT,'simulated failure'); END; BEGIN;`);
    await assert.rejects(()=>transferCategoryPosts(f.tx,'source','target',p.revision),/simulated failure/);
    f.sql.exec('ROLLBACK'); assert.deepEqual(f.snapshot(),before);
  } finally { f.sql.close(); }
});
