import { mkdir, readlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export async function initializeImageCache() {
  // Liara can link the Next.js cache into an empty temporary filesystem.
  // mkdir cannot follow a directory symlink until its target exists.
  const cacheDir = resolve(".next", "cache");
  let link: string;
  try {
    link = await readlink(cacheDir);
  } catch {
    // Next.js initializes a regular cache directory itself.
    return;
  }

  const target = resolve(dirname(cacheDir), link);
  const insideTemp = relative(resolve(tmpdir()), target);
  if (
    !insideTemp ||
    insideTemp === ".." ||
    insideTemp.startsWith(`..${sep}`) ||
    isAbsolute(insideTemp)
  ) {
    return;
  }

  try {
    await mkdir(join(target, "images"), { recursive: true });
  } catch (error) {
    console.warn(
      "[image-cache] Could not initialize the temporary image cache:",
      (error as NodeJS.ErrnoException).code,
    );
  }
}
