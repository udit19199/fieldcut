import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const outfile = join(mkdtempSync(join(tmpdir(), "fieldcut-rotate-")), "vault.mjs");
await build({
  entryPoints: [`${root}src/lib/server/vault.ts`],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});
const { rotateKeys } = await import(pathToFileURL(outfile).href);
console.log(JSON.stringify(rotateKeys()));
