import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}tests/.out`;
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-hooks-rate-")), "rate.db");

const stub = `${out}/hooks-auth-stub.ts`;
mkdirSync(out, { recursive: true });
writeFileSync(stub, "export async function requireSession() { return { user: { id: 'user-1' } }; }\n");

await build({
  entryPoints: { hooks: `${root}src/app/api/hooks/route.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: out,
  alias: { "@": `${root}src`, "@/lib/server/auth": stub },
  logLevel: "silent",
});

const { POST } = await import(pathToFileURL(`${out}/hooks.js`).href);

globalThis.fetch = async () =>
  Response.json({
    jsonrpc: "2.0",
    id: 1,
    result: {
      content: [{ type: "text", text: "{}" }],
      structuredContent: {
        status: "drafted",
        creative_direction: "Direct",
        hooks: [{ picture: "p", on_screen_text: "o", speech: "s", sound: "s" }],
      },
    },
  });

const call = (body, ip = "203.0.113.9") =>
  POST(
    new Request("http://localhost/api/hooks", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );

const valid = { tool: "write_hooks", brief: "A car", count: 3, language: "english" };

test("hooks: validates the body and caps the account across visitors", async () => {
  assert.equal((await call({ ...valid, count: 4 })).status, 400);
  for (let index = 0; index < 20; index++) {
    assert.equal((await call(valid, `203.0.113.${index + 10}`)).status, 200);
  }
  const limited = await call(valid, "198.51.100.1");
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("retry-after"));
  assert.equal((await call({ ...valid, count: 4 }, "192.0.2.77")).status, 400);
});
