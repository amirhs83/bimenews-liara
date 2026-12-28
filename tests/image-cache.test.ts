import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, rm, rmdir, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { register } from "../src/instrumentation";
import { initializeImageCache } from "../src/lib/image-cache";

async function setup(t: TestContext) {
  const sandbox = await mkdtemp(join(tmpdir(), "bimenews-image-cache-"));
  const nextDir = join(sandbox, ".next");
  await mkdir(nextDir);
  t.mock.method(process, "cwd", () => sandbox);
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const cache = join(nextDir, "cache");
  return { sandbox, cache, images: join(cache, "images") };
}

async function linkDirectory(link: string, target: string) {
  if (process.platform === "win32") {
    await symlink(target, link, "junction");
  } else {
    await symlink(relative(dirname(link), target), link, "dir");
  }
}

test("startup prepares a regular cache and preserves existing entries", async (t) => {
  const { images } = await setup(t);
  await Promise.all([initializeImageCache(), initializeImageCache()]);
  const file = join(images, "existing");
  await writeFile(file, "cached");
  await initializeImageCache();
  assert.equal(await readFile(file, "utf8"), "cached");
});

test("startup repairs an images link inside an ordinary cache directory", async (t) => {
  const { sandbox, cache, images } = await setup(t);
  const target = join(sandbox, "mounted", "optimized");
  await mkdir(cache);
  await linkDirectory(images, target);
  await initializeImageCache();
  assert.ok((await lstat(images)).isSymbolicLink());
  assert.ok((await stat(target)).isDirectory());
  await writeFile(join(images, "probe"), "ready");
  assert.equal(await readFile(join(target, "probe"), "utf8"), "ready");
});

test("startup follows both cache and images links after a temporary volume reset", async (t) => {
  const { sandbox, cache, images } = await setup(t);
  const parent = join(sandbox, "mounted");
  const target = join(sandbox, "other", "images");
  await mkdir(parent);
  await linkDirectory(cache, parent);
  await linkDirectory(join(parent, "images"), target);
  await initializeImageCache();
  assert.ok((await stat(images)).isDirectory());
  assert.ok((await stat(target)).isDirectory());
  assert.ok((await lstat(cache)).isSymbolicLink());
  assert.ok((await lstat(images)).isSymbolicLink());
});

test("an occupied cache path is reported without replacing the file", async (t) => {
  const { cache, images } = await setup(t);
  const warn = t.mock.method(console, "warn", () => {});
  await mkdir(cache);
  await writeFile(images, "keep");
  await initializeImageCache();
  assert.equal(await readFile(images, "utf8"), "keep");
  assert.deepEqual(warn.mock.calls[0].arguments.slice(1), ["images", "ENOTDIR"]);
});

test("a loop in temporary links does not block startup or replace a link", async (t) => {
  const { cache, images } = await setup(t);
  const warn = t.mock.method(console, "warn", () => {});
  await mkdir(cache);
  await linkDirectory(images, images);
  await initializeImageCache();
  assert.ok((await lstat(images)).isSymbolicLink());
  assert.deepEqual(warn.mock.calls[0].arguments.slice(1), ["images", "ELOOP"]);
});

test("server startup initializes the target of a dangling image cache link", async (t) => {
  const sandbox = await mkdtemp(join(tmpdir(), "bimenews-image-cache-"));
  const nextDir = join(sandbox, ".next");
  const cacheLink = join(nextDir, "cache");
  const cacheTarget = join(sandbox, "runtime-cache");
  const images = join(cacheTarget, "images");
  t.after(async () => {
    await rm(cacheLink, { force: true });
    await rmdir(images).catch(() => undefined);
    await rmdir(cacheTarget).catch(() => undefined);
    await rmdir(nextDir);
    await rmdir(sandbox);
  });

  await mkdir(nextDir);
  await mkdir(cacheTarget);
  await symlink(cacheTarget, cacheLink, "junction");
  await rmdir(cacheTarget);
  t.mock.method(process, "cwd", () => sandbox);
  const env: Record<string, string | undefined> = process.env;
  const keys = ["NEXT_RUNTIME", "NODE_ENV", "NEXT_PHASE"] as const;
  const previousValues = keys.map((key) => env[key]);
  t.after(() => {
    for (const [index, key] of keys.entries()) {
      const previous = previousValues[index];
      if (previous === undefined) delete env[key];
      else env[key] = previous;
    }
  });
  env.NEXT_RUNTIME = "nodejs";
  env.NODE_ENV = "production";

  env.NEXT_PHASE = "phase-production-build";
  await register();
  await assert.rejects(stat(images), { code: "ENOENT" });

  delete env.NEXT_PHASE;
  await register();
  assert.equal((await stat(join(cacheLink, "images"))).isDirectory(), true);
  assert.equal((await lstat(cacheLink)).isSymbolicLink(), true);

  await register();
  assert.equal((await stat(images)).isDirectory(), true);
});
