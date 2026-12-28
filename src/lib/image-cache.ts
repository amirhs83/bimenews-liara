import { access, constants, lstat, mkdir, readlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

// Either cache or images may be a link into an empty temporary mount.
// Walk link targets one component at a time so a nested link cannot silently
// redirect directory creation outside the temporary root.
async function prepareDirectory(path: string, temp: string, hops = 0): Promise<string> {
  const entry = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  });
  if (!entry) {
    await mkdir(path, { recursive: true });
    return path;
  }
  if (entry.isDirectory()) return path;
  if (!entry.isSymbolicLink()) throw new Error("ENOTDIR");
  if (hops >= 8) throw new Error("ELOOP");

  const target = resolve(dirname(path), await readlink(path));
  const suffix = relative(temp, target);
  if (suffix === ".." || suffix.startsWith(`..${sep}`) || isAbsolute(suffix)) {
    throw new Error("LINK_OUTSIDE_TEMP");
  }

  let directory = temp;
  for (const part of suffix.split(sep).filter(Boolean)) {
    directory = await prepareDirectory(join(directory, part), temp, hops + 1);
  }
  return directory;
}

export async function initializeImageCache() {
  const cacheDir = resolve(".next", "cache");
  const temp = resolve(tmpdir());
  let stage = "cache";
  try {
    const cache = await prepareDirectory(cacheDir, temp);
    stage = "images";
    await prepareDirectory(join(cache, "images"), temp);
    // Verify the exact path Next will use before it initializes its disk LRU.
    stage = "access";
    await access(join(cacheDir, "images"), constants.W_OK | constants.X_OK);
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.warn("[image-cache] Could not prepare image cache:", stage, code ?? message);
  }
}
