import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-loop-auth-")), "auth.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-loop-test-secret-0123456789abcdef";

const seen = { opencode: [], mcp: [], fal: [] };
const upstream = { opencode: null, mcp: null, fal: null };
let server;
let hooks;
let fal;
let regenerate;
let auth;
let cookie = "";
let ipCounter = 0;

const newIp = () => `10.2.0.${++ipCounter}`;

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
  process.env.HOOKS_MCP_URL = `${base}/mcp`;
  process.env.FAL_BASE_URL = `${base}/fal`;
  process.env.OPENCODE_API_KEY = "env-opencode";
  await build({
    entryPoints: {
      hooks: `${root}src/app/api/hooks/route.ts`,
      fal: `${root}src/app/api/fal/route.ts`,
      "fal-regenerate": `${root}src/app/api/fal/regenerate/route.ts`,
      "loop-auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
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
  for (const name of ["hooks", "fal", "fal-regenerate", "loop-auth-route"]) {
    loaded.push(await load(name));
  }
  [hooks, fal, regenerate, auth] = loaded;
  const signedUp = await auth.POST(
    new Request("http://localhost/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({
        name: "Loop Test",
        email: "loop@example.com",
        password: "fieldcut-loop-test-password",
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

const falHeaders = { "x-fal-key": "visitor-fal" };
const genInput = { prompt: "A car vent clip", durationS: 5, aspect: "9:16", resolution: "720p" };

test("variations: fans out N independent jobs with distinct seeds and the verbatim prompt", async () => {
  seen.fal.length = 0;
  let submitted = 0;
  upstream.fal = () => [200, { request_id: `req-${submitted++}` }];
  const res = await post(
    fal,
    "/api/fal",
    { modelId: "wan-3-t2v", input: genInput, variations: 3 },
    falHeaders,
  );
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.requestIds.length, 3);
  assert.equal(new Set(json.requestIds).size, 3);
  assert.equal(json.requestId, json.requestIds[0]);
  for (const id of json.requestIds) {
    assert.match(id, /^req-\d+$/);
  }
  assert.equal(seen.fal.length, 3);
  const seeds = seen.fal.map((call) => call.body.seed);
  assert.equal(new Set(seeds).size, 3);
  for (const call of seen.fal) {
    assert.equal(call.method, "POST");
    assert.equal(call.url, "/fal/alibaba/wan-3.0/text-to-video");
    assert.equal(call.headers.authorization, "Key visitor-fal");
    assert.equal(call.body.prompt, "A car vent clip");
    assert.equal(call.body.aspect_ratio, "9:16");
    assert.ok(Number.isInteger(call.body.seed));
  }
});

test("variations: absent or 1 keeps the single-generation shape, upstream body unchanged", async () => {
  for (const extra of [{}, { variations: 1 }]) {
    seen.fal.length = 0;
    upstream.fal = () => [200, { request_id: "req-single" }];
    const res = await post(fal, "/api/fal", { modelId: "wan-3-t2v", input: genInput, ...extra }, falHeaders);
    assert.deepEqual(await res.json(), { requestId: "req-single" });
    assert.equal(seen.fal.length, 1);
    assert.deepEqual(seen.fal[0].body, {
      prompt: "A car vent clip",
      aspect_ratio: "9:16",
      resolution: "720p",
      duration: 5,
      audio: false,
    });
  }
});

test("variations: out-of-range counts are 400 and never reach upstream", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-x" }];
  for (const variations of [0, 1.5, 5, "3"]) {
    const res = await post(
      fal,
      "/api/fal",
      { modelId: "wan-3-t2v", input: genInput, variations },
      falHeaders,
    );
    assert.equal(res.status, 400);
  }
  assert.equal(seen.fal.length, 0);
});

test("variations: a visitor key is required", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-x" }];
  const res = await post(fal, "/api/fal", { modelId: "wan-3-t2v", input: genInput, variations: 2 });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error, /fal\.ai key/);
  assert.equal(seen.fal.length, 0);
});

const hookA = {
  picture: "Driver winces at a stuffy car",
  on_screen_text: "Smells like yesterday?",
  speech: "Be honest.",
  sound: "Record scratch",
};
const hookB = {
  picture: "Close-up of a vent clip snapping on",
  on_screen_text: "30 days of fresh scent",
  speech: "Clip it and forget it.",
  sound: "Click",
};
const hookC = {
  picture: "Passenger holds their nose",
  on_screen_text: "Your car smells",
  speech: "Fix it in seconds.",
  sound: "Comic sting",
};

const openings = [
  { id: "req-a", hook: hookA },
  { id: "req-b", hook: hookB },
  { id: "req-c", hook: hookC },
];

const mcpReply = (structured) => ({
  jsonrpc: "2.0",
  id: 1,
  result: { content: [{ type: "text", text: JSON.stringify(structured) }], structuredContent: structured },
});

const hookCall = (body, ip = newIp()) => post(hooks, "/api/hooks", body, { "x-forwarded-for": ip });

test("rank_openings: attentiongrab ranks the hook texts and indices map back to variation ids", async () => {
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
  const res = await hookCall({ tool: "rank_openings", openings, context: "car fragrance" });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ranker, "attentiongrab");
  assert.deepEqual(json.result, {
    leaderboard: [
      { id: "req-b", wins: 2, ties: 0, losses: 0, inconclusive: 0 },
      { id: "req-a", wins: 1, ties: 0, losses: 1, inconclusive: 0 },
      { id: "req-c", wins: 0, ties: 0, losses: 2, inconclusive: 0 },
    ],
    comparisons: [{ a: "req-a", b: "req-b", winner: "B", reasoning: "Clearer proof." }],
  });
  const { method, params } = seen.mcp[0].body;
  assert.equal(method, "tools/call");
  assert.equal(params.name, "rank_hooks");
  assert.deepEqual(params.arguments, { hooks: [hookA, hookB, hookC], context: "car fragrance" });
});

test("rank_openings: an MCP failure falls back to the open model, still id-mapped", async () => {
  seen.mcp.length = 0;
  seen.opencode.length = 0;
  upstream.mcp = () => [500, { error: "down" }];
  const open = {
    leaderboard: [
      { index: 1, wins: 1, ties: 0, losses: 0, inconclusive: 0 },
      { index: 2, wins: 0, ties: 0, losses: 1, inconclusive: 0 },
    ],
    comparisons: [{ a: 1, b: 2, winner: "A", reasoning: "Stronger picture." }],
  };
  upstream.opencode = () => [200, { choices: [{ message: { content: `Here:\n${JSON.stringify(open)}` } }] }];
  const res = await hookCall({ tool: "rank_openings", openings: openings.slice(0, 2) });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ranker, "open-model");
  assert.deepEqual(json.result, {
    leaderboard: [
      { id: "req-a", wins: 1, ties: 0, losses: 0, inconclusive: 0 },
      { id: "req-b", wins: 0, ties: 0, losses: 1, inconclusive: 0 },
    ],
    comparisons: [{ a: "req-a", b: "req-b", winner: "A", reasoning: "Stronger picture." }],
  });
  assert.match(seen.opencode[0].body.messages[1].content, /Hooks:/);
});

test("regenerate: submits wan i2v with the compiled prompt and the reference frame verbatim", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-next" }];
  const body = {
    originalPrompt: "A car vent clip in a stuffy car",
    editSummary: "Open on the driver's wince; keep the car interior.",
    referenceImage: "data:image/png;base64,iVBORw0KGgo=",
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  };
  const res = await post(regenerate, "/api/fal/regenerate", body, falHeaders);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { requestId: "req-next" });
  const [call] = seen.fal;
  assert.equal(call.url, "/fal/alibaba/wan-3.0/image-to-video");
  assert.equal(call.headers.authorization, "Key visitor-fal");
  assert.equal(
    call.body.prompt,
    "A car vent clip in a stuffy car\nOpen on the driver's wince; keep the car interior.",
  );
  assert.equal(call.body.start_image_url, "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(call.body.duration, 5);
  assert.equal(call.body.audio, false);
});

test("regenerate: a visitor key is required", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-x" }];
  const res = await post(regenerate, "/api/fal/regenerate", {
    originalPrompt: "A car vent clip",
    editSummary: "Open on the wince.",
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  });
  assert.equal(res.status, 401);
  assert.equal(seen.fal.length, 0);
});
