import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export type FilmcraftAssets = { glue: string; wasm: string; wasmBytes: number };

const DIR = path.join(process.cwd(), "public", "filmcraft");

export async function filmcraftAssets(): Promise<FilmcraftAssets> {
  const html = await readFile(path.join(DIR, "index.html"), "utf8");
  const build = /const build = "([^"]+)"/.exec(html)?.[1] ?? "__";
  const version = build.startsWith("__") ? "" : `?v=${build}`;
  const { size } = await stat(path.join(DIR, "filmcraft_web_bg.wasm"));
  return {
    glue: `/filmcraft/filmcraft_web.js${version}`,
    wasm: `/filmcraft/filmcraft_web_bg.wasm${version}`,
    wasmBytes: size,
  };
}
