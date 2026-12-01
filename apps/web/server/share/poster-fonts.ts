import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PosterFonts } from "./poster";

let cached: Promise<PosterFonts> | null = null;

/** Lee las tipografías autoalojadas de `public/fonts` (una sola vez por proceso). */
export function loadPosterFonts(): Promise<PosterFonts> {
  cached ??= (async () => {
    const dir = path.join(process.cwd(), "server", "share", "fonts");
    const [condensed, text] = await Promise.all([
      readFile(path.join(dir, "barlow-condensed-latin-600.ttf")),
      readFile(path.join(dir, "atkinson-hyperlegible-next-latin-400.ttf")),
    ]);
    return { condensed: new Uint8Array(condensed), text: new Uint8Array(text) };
  })();
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
