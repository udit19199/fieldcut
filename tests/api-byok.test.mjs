import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-byok-auth-")), "auth.db");
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-")), "rate.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-byok-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";

const seen = [];
let server;
let llm;
let auth;
let upstream;
let cookie = "";

async function readBody(req) {
  return await new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf-8"));
    });
  });
}

before(async () => {
  server = createServer(async (req, res) => {
    const text = await readBody(req);
    const body = text ? JSON.parse(text) : null;
    const entry = { method: req.method, url: req.url, headers: req.headers, body };
    seen.push(entry);
    const reply = await upstream(entry);
    res.writeHead(reply[0], { "content-type": "application/json" });
    res.end(JSON.stringify(reply[1]));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.OPENCODE_BASE_URL = `http://127.0.0.1:${server.address().port}/opencode`;
  process.env.OPENCODE_API_KEY = "env-opencode";
  await build({
    entryPoints: {
      llm: `${root}src/app/api/llm/route.ts`,
      "byok-auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  llm = await import(pathToFileURL(`${root}tests/.out/llm.js`).href);
  auth = await import(pathToFileURL(`${root}tests/.out/byok-auth-route.js`).href);
  const signedUp = await auth.POST(
    new Request("http://localhost/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({
        name: "BYOK Test",
        email: "byok@example.com",
        password: "fieldcut-byok-test-password",
      }),
    }),
  );
  cookie = signedUp.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    .split(";")[0];
});

after(() => server.close());

const llmBody = (model, extra = {}) => ({
  model,
  session: "s1",
  tools: [],
  messages: [{ role: "user", content: [{ type: "text", text: "List the shots." }] }],
  ...extra,
});

const llmCall = (body) =>
  llm.POST(
    new Request("http://localhost/api/llm", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    }),
  );

const say = (content) => [200, { choices: [{ message: { content } }] }];

test("byok: a custom model passes validation and reaches upstream verbatim", async () => {
  seen.length = 0;
  upstream = () => say("ok");
  const res = await llmCall(llmBody("acme-ultra-chat-9000", { userKey: "visitor-key" }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, "acme-ultra-chat-9000");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "/opencode/chat/completions");
  assert.equal(seen[0].headers.authorization, "Bearer visitor-key");
  assert.equal(seen[0].body.model, "acme-ultra-chat-9000");
});

test("byok: provider faults are not blamed on the visitor's key", async () => {
  upstream = () => [401, { error: "bad key" }];
  const rejected = await llmCall(llmBody("acme-ultra-chat-9000", { userKey: "visitor-key" }));
  assert.equal(rejected.status, 400);

  upstream = () => [500, { error: "provider down" }];
  const failed = await llmCall(llmBody("acme-ultra-chat-9000", { userKey: "visitor-key" }));
  assert.equal(failed.status, 502);
});
