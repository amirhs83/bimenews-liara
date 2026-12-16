import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, rm, rmdir, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { register } from "../src/instrumentation";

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
