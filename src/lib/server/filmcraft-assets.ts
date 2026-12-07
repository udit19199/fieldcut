import { mkdir, readFile, rename, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

export interface FilmcraftAssets {
  glue: string;
  wasm: string;
  wasmBytes: number;
}

const DIR = path.join(process.cwd(), "public", "filmcraft");

const PACKED_DIR = path.join(process.cwd(), "public", "filmcraft-br");

export const PACKED = [
  { file: "filmcraft_web_bg.wasm", type: "application/wasm" },
  { file: "filmcraft_web.js", type: "application/javascript; charset=UTF-8" },
];

const compress = promisify(brotliCompress);

export async function packFilmcraft() {
  await mkdir(PACKED_DIR, { recursive: true });
  for (const { file } of PACKED) {
    const source = path.join(DIR, file);
    const target = path.join(PACKED_DIR, `${file}.br`);
    const { atime, mtime } = await stat(source);
    const built = await stat(target).catch(() => null);
    if (built && Math.abs(built.mtimeMs - mtime.getTime()) < 1000) {
      continue;
    }
    const raw = await readFile(source);
    const packed = await compress(raw, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
        [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
        [constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    });
    await writeFile(`${target}.part`, packed);
    await utimes(`${target}.part`, atime, mtime);
    await rename(`${target}.part`, target);
  }
}

export async function filmcraftAssets(): Promise<FilmcraftAssets> {
  const html = await readFile(path.join(DIR, "index.html"), "utf-8");
  const build = /const build = "([^"]+)"/.exec(html)?.[1] ?? "__";
  const version = build.startsWith("__") ? "" : `?v=${build}`;
  const { size } = await stat(path.join(DIR, "filmcraft_web_bg.wasm"));
  return {
    glue: `/filmcraft/filmcraft_web.js${version}`,
    wasm: `/filmcraft/filmcraft_web_bg.wasm${version}`,
    wasmBytes: size,
  };
}
