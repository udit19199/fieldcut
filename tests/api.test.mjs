import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-api-auth-")), "auth.db");
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-")), "rate.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-api-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";
process.env.APP_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-api-app-")), "app.db");

const seen = { opencode: [] };
const upstream = { opencode: null };
let server;
let llm;
let auth;
let tools;
let store;
let watch;
let userId;
let cookie = "";
let ipCounter = 0;

const newIp = () => `10.0.0.${++ipCounter}`;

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
    const [, area] = req.url.split("/");
    const text = await readBody(req);
    const body = text ? JSON.parse(text) : null;
    const entry = { method: req.method, url: req.url, headers: req.headers, body };
    seen[area].push(entry);
    const reply = await upstream[area](entry);
    res.writeHead(reply[0], { "content-type": "application/json" });
    res.end(JSON.stringify(reply[1]));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.OPENCODE_BASE_URL = `${base}/opencode`;
  process.env.OPENCODE_API_KEY = "env-opencode";
  await build({
    entryPoints: {
      llm: `${root}src/app/api/llm/route.ts`,
      events: `${root}src/app/api/projects/[project]/events/route.ts`,
      projects: `${root}src/lib/server/projects.ts`,
      "auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
      agent: `${root}src/lib/agent/index.ts`,
      "editor-tools": `${root}src/lib/filmcraft/tools.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  const load = async (name) => await import(pathToFileURL(`${root}tests/.out/${name}.js`).href);
  const loaded = [];
  for (const name of ["llm", "auth-route", "agent", "editor-tools"]) {
    loaded.push(await load(name));
  }
  llm = loaded[0];
  auth = loaded[1];
  const editorTools = loaded[3];
  tools = loaded[2].agentTools(editorTools.toolSpecs);
  watch = await load("events");
  store = await load("projects");
  const signedUp = await auth.POST(
    new Request("http://localhost/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({
        name: "API Test",
        email: "api@example.com",
        password: "fieldcut-api-test-password",
      }),
    }),
  );
  cookie = signedUp.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    .split(";")[0];
  userId = (await signedUp.json()).user.id;
});

after(() => server.close());

function post(handler, path, body, headers = {}) {
  return handler.POST(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function feed(res) {
  const body = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  return {
    text: () => text,
    async until(pattern) {
      while (!pattern.test(text)) {
        const { value, done } = await body.read();
        assert.ok(!done, "stream ended early");
        text += decoder.decode(value, { stream: true });
      }
      return text;
    },
    cancel: () => body.cancel(),
  };
}

const watchGet = (project, query = "", signal) =>
  watch.GET(
    new Request(`http://localhost/api/projects/${project}/events${query}`, { headers: { cookie }, signal }),
    { params: Promise.resolve({ project }) },
  );

const event = (summary) => ({ actor: "test", tool: "render_frame", args: {}, summary, revision: null });

test("watch: pushes recorded events, replays after=, and caps streams per user", async () => {
  const project = store.addProject(userId, "Watch", { kind: "pending" });
  store.recordEvent(project, event("first"));
  store.recordEvent(project, event("second"));

  const backlog = feed(await watchGet(project, "?after=1"));
  assert.match(await backlog.until(/second/), /id: 2/);
  assert.ok(!backlog.text().includes("first"));

  const live = feed(await watchGet(project, "?after=2"));
  store.recordEvent(project, event("third"));
  assert.match(await live.until(/third/), /id: 3/);

  const extra = await watchGet(project);
  const aborting = new AbortController();
  assert.equal((await watchGet(project, "", aborting.signal)).status, 200);
  const capped = await watchGet(project);
  assert.equal(capped.status, 429);
  assert.equal(await capped.text(), "Too many watch streams are open. Close one and try again.");
  aborting.abort();
  const reopened = await watchGet(project);
  assert.equal(reopened.status, 200);
  assert.equal((await watchGet(project)).status, 429);
  await backlog.cancel();
  assert.equal((await watchGet(project)).status, 200);
  await live.cancel();
  await extra.body.cancel();
  await reopened.body.cancel();
});

const IMAGE = "data:image/png;base64,iVBORw0KGgo=";

const llmBody = (model, extra = {}) => ({
  model,
  session: "s1",
  tools,
  messages: [
    { role: "system", content: "You edit video." },
    {
      role: "user",
      content: [
        { type: "text", text: "Split at 2s" },
        { type: "image_url", image_url: { url: IMAGE } },
      ],
    },
  ],
  ...extra,
});

const llmCall = (body, ip = newIp()) => post(llm, "/api/llm", body, { "x-forwarded-for": ip });

const say = (content, extra = {}) => [200, { choices: [{ message: { content, ...extra } }] }];

test("llm: sends OpenAI tools and images to OpenCode Go and returns the tool call", async () => {
  seen.opencode.length = 0;
  const toolCalls = [
    { id: "call_1", type: "function", function: { name: "split_clip", arguments: '{"at":2}' } },
  ];
  upstream.opencode = () => say(null, { tool_calls: toolCalls });
  const json = await (await llmCall(llmBody("deepseek-v4.1-flash"))).json();
  assert.equal(json.model, "deepseek-v4.1-flash");
  assert.deepEqual(json.message.tool_calls, toolCalls);
  const call = seen.opencode[0];
  assert.equal(call.url, "/opencode/chat/completions");
  assert.equal(call.headers.authorization, "Bearer env-opencode");
  assert.equal(call.headers["user-agent"], "fieldcut/0.1");
  assert.equal(call.headers["x-opencode-session"], "s1");
  assert.equal(call.body.model, "deepseek-v4.1-flash");
  assert.equal(call.body.tools[0].function.name, "set_plan");
  assert.equal(call.body.max_tokens, 8192);
  assert.equal(call.body.messages[1].content[1].image_url.url, IMAGE);
});

test("llm: rejects a foreign origin, wrong content type, bad messages and oversized bodies", async () => {
  const base = llmBody("deepseek-v4.1-flash");
  const raw = (headers, body) =>
    llm.POST(
      new Request("http://localhost/api/llm", {
        method: "POST",
        headers,
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );

  assert.equal((await raw({ "content-type": "text/plain", cookie }, base)).status, 415);
  assert.equal(
    (await raw({ "content-type": "application/json", cookie, origin: "https://evil.example" }, base)).status,
    403,
  );
  assert.equal((await raw({ "content-type": "application/json" }, base)).status, 401);
  assert.equal(
    (await raw({ "content-type": "application/json", cookie }, { ...base, messages: [null] })).status,
    400,
  );
  assert.equal(
    (await raw({ "content-type": "application/json", cookie }, { ...base, model: "unknown" })).status,
    400,
  );
  assert.equal(
    (
      await raw(
        { "content-type": "application/json", cookie },
        { ...base, messages: [{ role: "user", content: "x".repeat(4_000_001) }] },
      )
    ).status,
    413,
  );
});
