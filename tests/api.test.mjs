import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, mock, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-api-auth-")), "auth.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-api-test-secret-0123456789abcdef";
const fixture = (name) => JSON.parse(readFileSync(`${root}tests/fixtures/hooks/${name}.json`, "utf-8"));
const FIXTURES = {
  write_hooks: fixture("write_hooks"),
  rank_hooks: fixture("rank_hooks"),
};

const seen = { opencode: [], mcp: [], fal: [] };
const upstream = { opencode: null, mcp: null, fal: null };
let server;
let llm;
let hooks;
let fal;
let relayNext;
let relayResult;
let mcp;
let auth;
let tools;
let describeTools;
let rateLimit;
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

function send(res, status, json) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(json));
}

before(async () => {
  server = createServer(async (req, res) => {
    const [, area] = req.url.split("/");
    const text = await readBody(req);
    const body = text ? JSON.parse(text) : null;
    const entry = { method: req.method, url: req.url, headers: req.headers, body };
    seen[area].push(entry);
    const reply = await upstream[area](entry);
    if (!reply) {
      return res.socket.destroy();
    }
    if (typeof reply[1] === "string") {
      return res.writeHead(reply[0], { "content-type": "text/html" }).end(reply[1]);
    }
    send(res, reply[0], reply[1]);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.OPENCODE_BASE_URL = `${base}/opencode`;
  process.env.HOOKS_MCP_URL = `${base}/mcp`;
  process.env.FAL_BASE_URL = `${base}/fal`;
  process.env.OPENCODE_API_KEY = "env-opencode";
  await build({
    entryPoints: {
      llm: `${root}src/app/api/llm/route.ts`,
      hooks: `${root}src/app/api/hooks/route.ts`,
      fal: `${root}src/app/api/fal/route.ts`,
      "relay-next": `${root}src/app/api/relay/[session]/next/route.ts`,
      "relay-result": `${root}src/app/api/relay/[session]/result/route.ts`,
      mcp: `${root}src/app/mcp/[session]/route.ts`,
      "auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
      agent: `${root}src/lib/agent/index.ts`,
      "editor-tools": `${root}src/lib/filmcraft/tools.ts`,
      hooklab: `${root}src/lib/hooklab.ts`,
      "rate-limit": `${root}src/lib/server/rate-limit.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  const load = async (name) => await import(pathToFileURL(`${root}tests/.out/${name}.js`).href);
  let agent;
  let editorTools;
  let hooklab;
  const loaded = [];
  for (const name of [
    "llm",
    "hooks",
    "fal",
    "relay-next",
    "relay-result",
    "mcp",
    "auth-route",
    "agent",
    "editor-tools",
    "hooklab",
    "rate-limit",
  ]) {
    loaded.push(await load(name));
  }
  [llm, hooks, fal, relayNext, relayResult, mcp, auth, agent, editorTools, hooklab, rateLimit] = loaded;
  tools = agent.agentTools(editorTools.toolSpecs);
  describeTools = agent.agentTools(editorTools.toolSpecs, hooklab.DESCRIBE);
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

test("fallback: a 429 is answered by another model", async () => {
  seen.opencode.length = 0;
  upstream.opencode = (entry) =>
    entry.body.model === "deepseek-v4.1-flash" ? [429, { error: "quota" }] : say("from the other model");
  const json = await (await llmCall(llmBody("deepseek-v4.1-flash"))).json();
  assert.equal(json.model, "glm-5.3-flash");
  assert.equal(json.message.content, "from the other model");
  assert.equal(seen.opencode.length, 2);
});

test("fallback: an empty choices list and a dropped connection are answered by another model", async () => {
  upstream.opencode = (entry) =>
    entry.body.model === "deepseek-v4.1-flash" ? [200, { choices: [] }] : say("from glm");
  const empty = await (await llmCall(llmBody("deepseek-v4.1-flash"))).json();
  assert.equal(empty.model, "glm-5.3-flash");
  upstream.opencode = (entry) => (entry.body.model === "glm-5.3-flash" ? null : say("from deepseek"));
  const dropped = await (await llmCall(llmBody("glm-5.3-flash"))).json();
  assert.equal(dropped.model, "deepseek-v4.1-flash");
  assert.equal(dropped.message.content, "from deepseek");
  upstream.opencode = (entry) =>
    entry.body.model === "glm-5.3-flash" ? [200, "<html>gateway</html>"] : say("from deepseek");
  const html = await (await llmCall(llmBody("glm-5.3-flash"))).json();
  assert.equal(html.model, "deepseek-v4.1-flash");
});

test("errors: both models failing returns the upstream status with a fixed message", async () => {
  upstream.opencode = () => [503, { error: "secret upstream detail" }];
  const res = await llmCall(llmBody("glm-5.3-flash"));
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "The model did not answer. Try again in a minute." });
});

test("llm: only the editor's tool sets and a bounded message list are accepted", async () => {
  seen.opencode.length = 0;
  upstream.opencode = () => say("ok");
  const foreign = [{ name: "write_essay", description: "x", parameters: { type: "object", properties: {} } }];
  const rejected = [
    llmBody("glm-5.3-flash", { tools: foreign }),
    llmBody("glm-5.3-flash", { tools: tools.slice(1) }),
    llmBody("glm-5.3-flash", { tools: [] }),
    llmBody("glm-5.3-flash", {
      messages: Array.from({ length: 223 }, () => ({ role: "user", content: "hi" })),
    }),
  ];
  for (const body of rejected) {
    assert.equal((await llmCall(body)).status, 400);
  }
  assert.equal(seen.opencode.length, 0);
  const describe = llmBody("glm-5.3-flash", { tools: describeTools });
  assert.equal((await llmCall(describe)).status, 200);
  const footage = llmBody("glm-5.3-flash", {
    tools: [],
    messages: [{ role: "user", content: [{ type: "text", text: "List the shots." }] }],
  });
  assert.equal((await llmCall(footage)).status, 200);
});

test("errors: a 400 is not retried and keeps its status", async () => {
  seen.opencode.length = 0;
  upstream.opencode = () => [400, { error: "bad request" }];
  const res = await llmCall(llmBody("deepseek-v4.1-flash"));
  assert.equal(res.status, 400);
  assert.equal(seen.opencode.length, 1);
});

test("rate limit: request 151 from one IP gets 429, userKey is exempt and used", async () => {
  upstream.opencode = () => say("ok");
  const ip = newIp();
  for (let i = 0; i < 150; i++) {
    assert.equal((await llmCall(llmBody("glm-5.3-flash"), ip)).status, 200);
  }
  const blocked = await llmCall(llmBody("glm-5.3-flash"), ip);
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).error, /own/);
  seen.opencode.length = 0;
  const own = await llmCall(llmBody("glm-5.3-flash", { userKey: "visitor-key" }), ip);
  assert.equal(own.status, 200);
  assert.equal(seen.opencode[0].headers.authorization, "Bearer visitor-key");
  assert.equal((await llmCall(llmBody("glm-5.3-flash"), newIp())).status, 200);
});

test("rate limit: IPv6 visitors in one /64 share a count", async () => {
  upstream.opencode = () => say("ok");
  for (let i = 0; i < 150; i++) {
    assert.equal((await llmCall(llmBody("glm-5.3-flash"), `2001:db8:1:2::${i.toString(16)}`)).status, 200);
  }
  assert.equal((await llmCall(llmBody("glm-5.3-flash"), "2001:db8:1:2:ffff::1")).status, 429);
  assert.equal((await llmCall(llmBody("glm-5.3-flash"), "2001:db8:1:3::1")).status, 200);
});

test("rate limit: a site-wide daily cap stops many visitors together", async () => {
  upstream.opencode = () => say("ok");
  let blocked;
  for (let i = 0; i < 4000 && !blocked; i++) {
    const res = await llmCall(llmBody("glm-5.3-flash"), `172.16.${i >> 7}.1`);
    if (res.status === 429) {
      blocked = res;
    }
  }
  assert.ok(blocked);
  assert.match((await blocked.json()).error, /budget for today/);
  assert.equal((await llmCall(llmBody("glm-5.3-flash", { userKey: "visitor-key" }))).status, 200);
});

test("rate limit: the count map stops at 50 000 ids by dropping the oldest", () => {
  const { takeDaily, visitorIp } = rateLimit;
  assert.equal(takeDaily("mcp", "oldest", 1), true);
  assert.equal(takeDaily("mcp", "oldest", 1), false);
  for (let i = 1; i < 50_000; i++) {
    takeDaily("mcp", `fake-${i}`, 5);
  }
  assert.equal(takeDaily("mcp", "newest", 5), true);
  assert.equal(takeDaily("mcp", "oldest", 1), true);
  const odd = new Request("http://x/", { headers: { "x-forwarded-for": "1:2:3:4:5:6:7:8::9:a" } });
  assert.equal(visitorIp(odd), "1:2:3:4::/64");
});

const mcpReply = (structured) => ({
  jsonrpc: "2.0",
  id: 1,
  result: { content: [{ type: "text", text: JSON.stringify(structured) }], structuredContent: structured },
});

const replay = (entry) => {
  const { name } = entry.body.params;
  return [200, FIXTURES[name]];
};

const hookCall = (body, ip = newIp()) => post(hooks, "/api/hooks", body, { "x-forwarded-for": ip });

const hookA = {
  picture: "Driver winces at a stuffy car",
  on_screen_text: "Smells like yesterday?",
  speech: "Be honest.",
  sound: "Record scratch",
};
const hookB = "Close-up of a vent clip snapping on, text: 30 days of fresh scent";
const ranked = {
  leaderboard: [{ index: 1, wins: 1, ties: 0, losses: 0, inconclusive: 0 }],
  comparisons: [{ a: 1, b: 2, winner: "A", reasoning: "Stronger picture." }],
};

test("hooks: real tools/list fixture lists the two tools used", () => {
  const names = new Set(fixture("tools-list").result.tools.map((t) => t.name));
  for (const name of ["write_hooks", "rank_hooks"]) {
    assert.ok(names.has(name));
  }
});

test("hooks: a conclusive rank is returned as attentiongrab with the right MCP call", async () => {
  seen.mcp.length = 0;
  const structured = {
    leaderboard: [
      { index: 2, wins: 2, ties: 0, losses: 0, inconclusive: 0 },
      { index: 1, wins: 1, ties: 0, losses: 1, inconclusive: 0 },
      { index: 3, wins: 0, ties: 0, losses: 2, inconclusive: 0 },
    ],
    comparisons: [{ a: 1, b: 2, winner: "B", reasoning: "Clearer proof." }],
  };
  upstream.mcp = () => [200, mcpReply(structured)];
  const res = await hookCall({
    tool: "rank_hooks",
    hooks: [hookA, hookB, "third"],
    context: "car fragrance",
  });
  const json = await res.json();
  assert.equal(json.ranker, "attentiongrab");
  assert.deepEqual(json.result, structured);
  const { method, params } = seen.mcp[0].body;
  assert.equal(method, "tools/call");
  assert.equal(params.name, "rank_hooks");
  assert.deepEqual(params.arguments, { hooks: [hookA, hookB, "third"], context: "car fragrance" });
});

test("hooks: rank fixture (all inconclusive) falls back to the open model", async () => {
  seen.opencode.length = 0;
  upstream.mcp = replay;
  const open = {
    leaderboard: [{ index: 1, wins: 1, ties: 0, losses: 0, inconclusive: 0 }],
    comparisons: [{ a: 1, b: 2, winner: "A", reasoning: "Stronger picture." }],
  };
  upstream.opencode = () => [200, { choices: [{ message: { content: `Here:\n${JSON.stringify(open)}` } }] }];
  const res = await hookCall({ tool: "rank_hooks", hooks: [hookA, hookB] });
  const json = await res.json();
  assert.equal(json.ranker, "open-model");
  assert.deepEqual(json.result, open);
  assert.match(seen.opencode[0].body.messages[1].content, /Hooks:/);
});

test("hooks: write_hooks error fixture falls back, a drafted reply passes through", async () => {
  upstream.mcp = replay;
  const open = { status: "drafted", creative_direction: "Show the clip", hooks: [hookA] };
  upstream.opencode = () => [200, { choices: [{ message: { content: JSON.stringify(open) } }] }];
  const body = {
    tool: "write_hooks",
    brief: "Car fragrance clip for commuters",
    count: 1,
    language: "english",
  };
  const fallback = await (await hookCall(body)).json();
  assert.equal(fallback.ranker, "open-model");
  assert.deepEqual(fallback.result, open);
  const drafted = { status: "drafted", creative_direction: "Real", hooks: [hookA] };
  upstream.mcp = () => [200, mcpReply(drafted)];
  const direct = await (await hookCall(body)).json();
  assert.deepEqual(direct, { ranker: "attentiongrab", result: drafted });
});

test("hooks: an open-model reply in the wrong shape is a clear 502", async () => {
  upstream.mcp = replay;
  upstream.opencode = () => [200, { choices: [{ message: { content: '{"status":"drafted"}' } }] }];
  const body = { tool: "write_hooks", brief: "Car fragrance", count: 1, language: "english" };
  const res = await hookCall(body);
  assert.equal(res.status, 502);
  assert.match(
    (await res.json()).error,
    /wrong shape: missing required argument arguments\.creative_direction/,
  );
});

test("hooks: an MCP HTTP failure falls back", async () => {
  upstream.mcp = () => [500, { error: "down" }];
  upstream.opencode = () => [200, { choices: [{ message: { content: JSON.stringify(ranked) } }] }];
  const json = await (await hookCall({ tool: "rank_hooks", hooks: [hookA, hookB] })).json();
  assert.equal(json.ranker, "open-model");
});

test("hooks: a tool that is not a known AttentionGrab tool is refused before any upstream call", async () => {
  seen.mcp.length = 0;
  seen.opencode.length = 0;
  for (const tool of ["compare_hooks", "delete_account", "toString", "__proto__", undefined]) {
    assert.equal((await hookCall({ tool, brief: "x" })).status, 400);
  }
  assert.equal(seen.mcp.length + seen.opencode.length, 0);
});

test("hooks: 20 per IP per day", async () => {
  upstream.mcp = () => [200, mcpReply(ranked)];
  const ip = newIp();
  const body = { tool: "rank_hooks", hooks: [hookA, hookB] };
  for (let i = 0; i < 20; i++) {
    assert.equal((await hookCall(body, ip)).status, 200);
  }
  const blocked = await hookCall(body, ip);
  assert.equal(blocked.status, 429);
  assert.equal(typeof (await blocked.json()).error, "string");
});

const falHeaders = { "x-fal-key": "visitor-fal" };
const genInput = { prompt: "A car vent clip", durationS: 5, aspect: "9:16", resolution: "720p" };

const falGet = (modelId, requestId, headers = falHeaders) =>
  fal.GET(
    new Request(`http://localhost/api/fal?modelId=${modelId}&requestId=${requestId}`, {
      headers: { cookie, ...headers },
    }),
  );

test("fal: submit sends the model input with the visitor key", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-1" }];
  const res = await post(fal, "/api/fal", { modelId: "pixverse-v6-t2v", input: genInput }, falHeaders);
  assert.deepEqual(await res.json(), { requestId: "req-1" });
  const [call] = seen.fal;
  assert.equal(call.method, "POST");
  assert.equal(call.url, "/fal/fal-ai/pixverse/v6/text-to-video");
  assert.equal(call.headers.authorization, "Key visitor-fal");
  assert.deepEqual(call.body, {
    prompt: "A car vent clip",
    aspect_ratio: "9:16",
    resolution: "720p",
    duration: 5,
    generate_audio_switch: false,
  });
});

test("fal: cancel sends PUT to the request's cancel URL with the visitor key", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [202, { status: "CANCELLATION_REQUESTED" }];
  const id = "00000000-0000-4000-8000-000000000001";
  const res = await fal.PUT(
    new Request(`http://localhost/api/fal?modelId=pixverse-v6-t2v&requestId=${id}`, {
      headers: { cookie, ...falHeaders },
    }),
  );
  assert.deepEqual(await res.json(), { status: "CANCELLATION_REQUESTED" });
  const [call] = seen.fal;
  assert.equal(call.method, "PUT");
  assert.equal(call.url, `/fal/fal-ai/pixverse/requests/${id}/cancel`);
  assert.equal(call.headers.authorization, "Key visitor-fal");
});

test("fal: image-to-video inputs carry the start image", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-2" }];
  const input = { ...genInput, imageUrl: "https://example.com/a.png" };
  await post(fal, "/api/fal", { modelId: "kling-v3-i2v", input }, falHeaders);
  await post(fal, "/api/fal", { modelId: "wan-3-i2v", input }, falHeaders);
  assert.equal(seen.fal[0].url, "/fal/fal-ai/kling-video/v3/standard/image-to-video");
  assert.equal(seen.fal[0].body.start_image_url, "https://example.com/a.png");
  assert.equal(seen.fal[0].body.duration, "5");
  assert.equal(seen.fal[1].url, "/fal/alibaba/wan-3.0/image-to-video");
  assert.equal(seen.fal[1].body.start_image_url, "https://example.com/a.png");
  assert.equal(seen.fal[1].body.audio, false);
});

test("fal: Wan text to video turns generated audio off", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-3" }];
  await post(fal, "/api/fal", { modelId: "wan-3-t2v", input: genInput }, falHeaders);
  assert.deepEqual(seen.fal[0].body, {
    prompt: "A car vent clip",
    aspect_ratio: "9:16",
    resolution: "720p",
    duration: 5,
    audio: false,
  });
});

test("fal: missing key is 401, unknown model is 400", async () => {
  assert.equal((await post(fal, "/api/fal", { modelId: "pixverse-v6-t2v", input: genInput })).status, 401);
  assert.equal((await falGet("pixverse-v6-t2v", "r", {})).status, 401);
  const unknown = await post(fal, "/api/fal", { modelId: "nope", input: genInput }, falHeaders);
  assert.equal(unknown.status, 400);
});

test("fal: status needs a UUID requestId and a listed modelId", async () => {
  seen.fal.length = 0;
  for (const [modelId, requestId] of [
    ["wan-3-t2v", "../../other-app/requests/x"],
    ["wan-3-t2v", "r1"],
    ["fal-ai/any-model", "00000000-0000-4000-8000-000000000001"],
    ["toString", "00000000-0000-4000-8000-000000000001"],
  ]) {
    assert.equal((await falGet(modelId, encodeURIComponent(requestId))).status, 400);
  }
  assert.equal(seen.fal.length, 0);
});

test("fal: status maps queue states and fetches the result when completed", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { status: "IN_QUEUE", queue_position: 1 }];
  assert.deepEqual(await (await falGet("wan-3-t2v", "00000000-0000-4000-8000-000000000001")).json(), {
    status: "queued",
  });
  assert.equal(seen.fal[0].url, "/fal/alibaba/wan-3.0/requests/00000000-0000-4000-8000-000000000001/status");
  assert.equal(seen.fal[0].headers.authorization, "Key visitor-fal");
  upstream.fal = () => [200, { status: "IN_PROGRESS" }];
  assert.deepEqual(await (await falGet("wan-3-t2v", "00000000-0000-4000-8000-000000000001")).json(), {
    status: "running",
  });
  seen.fal.length = 0;
  upstream.fal = (entry) =>
    entry.url.endsWith("/status")
      ? [200, { status: "COMPLETED" }]
      : [200, { video: { url: "https://cdn.example.com/v.mp4" } }];
  assert.deepEqual(await (await falGet("kling-v3-t2v", "00000000-0000-4000-8000-000000000002")).json(), {
    status: "done",
    videoUrl: "https://cdn.example.com/v.mp4",
  });
  assert.deepEqual(
    seen.fal.map((e) => e.url),
    [
      "/fal/fal-ai/kling-video/requests/00000000-0000-4000-8000-000000000002/status",
      "/fal/fal-ai/kling-video/requests/00000000-0000-4000-8000-000000000002",
    ],
  );
});

test("fal: image models return imageUrl", async () => {
  upstream.fal = (entry) =>
    entry.url.endsWith("/status")
      ? [200, { status: "COMPLETED" }]
      : [200, { images: [{ url: "https://cdn.example.com/i.png" }] }];
  assert.deepEqual(await (await falGet("flux-2-t2i", "00000000-0000-4000-8000-000000000003")).json(), {
    status: "done",
    imageUrl: "https://cdn.example.com/i.png",
  });
});

test("fal: failures are reported as failed", async () => {
  upstream.fal = () => [200, { status: "COMPLETED", error: "content policy", error_type: "x" }];
  assert.deepEqual(await (await falGet("wan-3-t2v", "00000000-0000-4000-8000-000000000004")).json(), {
    status: "failed",
    error: "content policy",
  });
  upstream.fal = (entry) =>
    entry.url.endsWith("/status") ? [200, { status: "COMPLETED" }] : [422, { detail: "bad output" }];
  const json = await (await falGet("wan-3-t2v", "00000000-0000-4000-8000-000000000005")).json();
  assert.equal(json.status, "failed");
  upstream.fal = () => [401, { detail: "invalid key" }];
  assert.equal((await falGet("wan-3-t2v", "00000000-0000-4000-8000-000000000006")).status, 401);
});

const TOKEN = "t".repeat(43);

const ctx = (session) => ({ params: Promise.resolve({ session }) });

const relayPost = (session, body, headers = {}) =>
  new Request(`http://localhost/api/relay/${session}/result`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });

const mcpPost = (session, body) =>
  mcp.POST(
    new Request(`http://localhost/mcp/${session}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    ctx(session),
  );

test("relay: a session id that is not an editor link is refused before it is stored", async () => {
  const long = "x".repeat(8000);
  const next = await relayNext.GET(new Request(`http://localhost/api/relay/${long}/next`), ctx(long));
  assert.equal(next.status, 404);
  const result = await relayResult.POST(relayPost("bad", "{}"), ctx("bad"));
  assert.equal(result.status, 404);
  const init = await mcpPost(long, { jsonrpc: "2.0", id: 1, method: "ping" });
  assert.equal(init.status, 404);
  assert.equal(globalThis.relayStore.client(long), null);
});

test("relay: a full store evicts its least recently used idle session", async () => {
  const store = globalThis.relayStore;
  const id = (n) => `cap${String(n).padStart(40, "0")}`;
  store.hello(id(0), "first");
  for (let n = 1; n < 10_000; n++) {
    store.hello(id(n), "filler");
  }
  store.hello(id(0), "first again");
  store.hello(id(10_000), "newest");
  assert.equal(store.client(id(0)), "first again");
  assert.equal(store.client(id(1)), null);
  assert.equal(store.client(id(10_000)), "newest");
});

test("relay: an idle session is evicted", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    await mcpPost(TOKEN, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "idle", version: "1" } },
    });
    assert.equal(globalThis.relayStore.client(TOKEN), "idle");
    mock.timers.tick(3_700_000);
    globalThis.relayStore.hello("o".repeat(43), "other");
    assert.equal(globalThis.relayStore.client(TOKEN), null);
  } finally {
    mock.timers.reset();
  }
});

test("mcp: malformed JSON gets -32700 and a batch gets -32600, both answered at once", async () => {
  const broken = await mcpPost(TOKEN, "{not json");
  assert.equal(broken.status, 200);
  assert.deepEqual(await broken.json(), {
    jsonrpc: "2.0",
    id: null,
    error: { code: -32_700, message: "Parse error: the body is not JSON" },
  });
  const batch = await mcpPost(TOKEN, [{ jsonrpc: "2.0", id: 1, method: "ping" }]);
  const body = await batch.json();
  assert.equal(body.error.code, -32_600);
  assert.equal(body.id, null);
  for (const value of ["null", "5"]) {
    const scalar = await (await mcpPost(TOKEN, value)).json();
    assert.equal(scalar.error.code, -32_600);
  }
  for (const body of ["{not json", "null"]) {
    const result = await relayResult.POST(relayPost(TOKEN, body), ctx(TOKEN));
    assert.equal(result.status, 400);
  }
});

test("auth: the model proxies refuse a request without a session", async () => {
  const res = await llm.POST(
    new Request("http://localhost/api/llm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(llmBody("glm-5.3-flash")),
    }),
  );
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: "Sign in to continue." });
});

test("body size: a declared content-length over the cap is refused before the body is read", async () => {
  const oversized = (url, length, headers = {}) => {
    const req = new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(length), cookie, ...headers },
      body: "{}",
    });
    req.text = () => assert.fail("the body was read");
    return req;
  };
  const cases = [
    [llm.POST(oversized("http://localhost/api/llm", 4_000_001)), 413],
    [hooks.POST(oversized("http://localhost/api/hooks", 40_001)), 413],
    [fal.POST(oversized("http://localhost/api/fal", 4_000_001)), 401],
    [fal.POST(oversized("http://localhost/api/fal", 4_000_001, falHeaders)), 413],
    [relayResult.POST(oversized(`http://localhost/api/relay/${TOKEN}/result`, 4_000_001), ctx(TOKEN)), 413],
    [mcp.POST(oversized(`http://localhost/mcp/${TOKEN}`, 256_001), ctx(TOKEN)), 413],
  ];
  for (const [response, status] of cases) {
    assert.equal((await response).status, status);
  }
});

test("relay: a foreign Origin is refused and a result must be JSON", async () => {
  const evil = { origin: "https://evil.example" };
  const next = await relayNext.GET(
    new Request(`http://localhost/api/relay/${TOKEN}/next`, { headers: evil }),
    ctx(TOKEN),
  );
  assert.equal(next.status, 403);
  const body = JSON.stringify({ id: "x", outcome: { ok: true, result: {} } });
  assert.equal((await relayResult.POST(relayPost(TOKEN, body, evil), ctx(TOKEN))).status, 403);
  const plain = new Request(`http://localhost/api/relay/${TOKEN}/result`, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body,
  });
  assert.equal((await relayResult.POST(plain, ctx(TOKEN))).status, 415);
  const own = { origin: "http://localhost" };
  assert.equal((await relayResult.POST(relayPost(TOKEN, body, own), ctx(TOKEN))).status, 204);
  const proxied = { host: "fieldcut.example", origin: "https://fieldcut.example" };
  assert.equal((await relayResult.POST(relayPost(TOKEN, body, proxied), ctx(TOKEN))).status, 204);
  const forged = { host: "fieldcut.example", origin: "null" };
  assert.equal((await relayResult.POST(relayPost(TOKEN, body, forged), ctx(TOKEN))).status, 403);
});
