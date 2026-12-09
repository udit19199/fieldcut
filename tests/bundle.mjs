import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

export const root = fileURLToPath(new URL("..", import.meta.url));

export const readBody = async (req) => Buffer.concat(await req.toArray()).toString("utf-8");

export async function bundle(name, source, options = {}) {
  const outfile = `${root}tests/.out/${name}.js`;
  await build({
    ...(Array.isArray(source)
      ? { stdin: { contents: source.join("\n"), resolveDir: root, loader: "ts" } }
      : { entryPoints: [source] }),
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    alias: { "@": `${root}src` },
    logLevel: "silent",
    ...options,
  });
  return await import(pathToFileURL(outfile).href);
}
