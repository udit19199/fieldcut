import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { bundle, readBody, root } from "./bundle.mjs";

process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-byok-auth-")), "auth.db");
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-")), "rate.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-byok-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";
process.env.APP_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-byok-app-")), "app.db");
process.env.FIELDCUT_KEYS = `k1:${Buffer.alloc(32, 5).toString("base64")}`;

const seen = [];
let server;
let llm;
let auth;
let upstream;
let cookie = "";
let userId = "";
let vault;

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
  llm = await bundle("llm", `${root}src/app/api/llm/route.ts`);
  auth = await bundle("byok-auth-route", `${root}src/app/api/auth/[...all]/route.ts`);
  vault = await bundle("byok-vault", `${root}src/lib/server/vault.ts`);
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
  userId = (await signedUp.clone().json()).user.id;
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

test("byok: the browser cannot hand the server a model key", async () => {
  seen.length = 0;
  const res = await llmCall(llmBody("deepseek-v4.1-flash", { userKey: "visitor-key" }));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /userKey is not allowed/);
  assert.equal(seen.length, 0);
});

test("byok: without a saved key only the free models run", async () => {
  const res = await llmCall(llmBody("acme-ultra-chat-9000"));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /Unknown model/);
});

test("byok: a custom model runs on the account's saved key and reaches upstream verbatim", async () => {
  vault.saveKey(userId, "opencode", "visitor-key");
  seen.length = 0;
  upstream = () => say("ok");
  const res = await llmCall(llmBody("acme-ultra-chat-9000"));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, "acme-ultra-chat-9000");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "/opencode/chat/completions");
  assert.equal(seen[0].headers.authorization, "Bearer visitor-key");
  assert.equal(seen[0].body.model, "acme-ultra-chat-9000");
});

test("byok: provider faults are not blamed on the visitor's key", async () => {
  upstream = () => [401, { error: "bad key" }];
  const rejected = await llmCall(llmBody("acme-ultra-chat-9000"));
  assert.equal(rejected.status, 400);

  upstream = () => [500, { error: "provider down" }];
  const failed = await llmCall(llmBody("acme-ultra-chat-9000"));
  assert.equal(failed.status, 502);
});
