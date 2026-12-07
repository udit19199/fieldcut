import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

const seen = [];
let server;
let llm;
let upstream;

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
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
    entryPoints: { llm: `${root}src/app/api/llm/route.ts` },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  llm = await import(pathToFileURL(`${root}tests/.out/llm.js`).href);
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
      headers: { "content-type": "application/json" },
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

test("byok: an empty or whitespace-only model with a user key is unknown", async () => {
  seen.length = 0;
  upstream = () => say("ok");
  for (const model of ["", "   ", "\t\n"]) {
    const res = await llmCall(llmBody(model, { userKey: "visitor-key" }));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "Unknown model." });
  }
  assert.equal(seen.length, 0);
});

test("byok: a custom model without a user key is unknown", async () => {
  seen.length = 0;
  upstream = () => say("ok");
  const res = await llmCall(llmBody("acme-ultra-chat-9000"));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "Unknown model." });
  assert.equal(seen.length, 0);
});

test("byok: an upstream 5xx or 429 is one attempt with the fixed message, never a fallback", async () => {
  for (const status of [503, 429]) {
    seen.length = 0;
    upstream = () => [status, { error: "secret upstream detail" }];
    const res = await llmCall(llmBody("acme-ultra-chat-9000", { userKey: "visitor-key" }));
    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { error: "The model did not answer. Try again in a minute." });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].body.model, "acme-ultra-chat-9000");
  }
});

test("byok: a built-in model with a user key still works", async () => {
  seen.length = 0;
  upstream = () => say("ok");
  const res = await llmCall(llmBody("deepseek-v4.1-flash", { userKey: "visitor-key" }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, "deepseek-v4.1-flash");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers.authorization, "Bearer visitor-key");
  assert.equal(seen[0].body.model, "deepseek-v4.1-flash");
});
