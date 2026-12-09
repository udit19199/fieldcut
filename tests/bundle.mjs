import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

export const root = fileURLToPath(new URL("..", import.meta.url));

export async function readBody(req) {
  return await new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf-8"));
    });
  });
}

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
