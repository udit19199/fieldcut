import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-loop-edge-auth-")), "auth.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-loop-edge-test-secret-0123456789abcdef";

const seen = { opencode: [], mcp: [], fal: [] };
const upstream = { opencode: null, mcp: null, fal: null };
let server;
let hooks;
let fal;
let regenerate;
let auth;
let cookie = "";
let ipCounter = 0;

const newIp = () => `10.3.0.${++ipCounter}`;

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
      "auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out/loop-edge`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  const load = async (name) => await import(pathToFileURL(`${root}tests/.out/loop-edge/${name}.js`).href);
  const loaded = [];
  for (const name of ["hooks", "fal", "fal-regenerate", "auth-route"]) {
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

test("variations: 2 with a failing mid-fan-out submission is a 500 and the other job is already created", async () => {
  seen.fal.length = 0;
  let submitted = 0;
  upstream.fal = () =>
    ++submitted === 1 ? [200, { request_id: "req-first" }] : [500, { error: "fan-out boom" }];
  const res = await post(
    fal,
    "/api/fal",
    { modelId: "wan-3-t2v", input: genInput, variations: 2 },
    falHeaders,
  );
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: '{"error":"fan-out boom"}' });
  assert.equal(seen.fal.length, 2);
  assert.equal(submitted, 2);
  const seeds = seen.fal.map((call) => call.body.seed);
  assert.equal(new Set(seeds).size, 2);
  for (const seed of seeds) {
    assert.ok(Number.isInteger(seed));
  }
});

test("variations: 4 is the top of the range and fans out four distinct jobs", async () => {
  seen.fal.length = 0;
  let submitted = 0;
  upstream.fal = () => [200, { request_id: `req-${submitted++}` }];
  const res = await post(
    fal,
    "/api/fal",
    { modelId: "wan-3-t2v", input: genInput, variations: 4 },
    falHeaders,
  );
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.requestIds.length, 4);
  assert.equal(new Set(json.requestIds).size, 4);
  assert.equal(json.requestId, json.requestIds[0]);
  assert.equal(seen.fal.length, 4);
  assert.equal(new Set(seen.fal.map((call) => call.body.seed)).size, 4);
});

test("variations: 1 keeps the single shape while 0, 5 and non-integers are 400", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-single" }];
  const single = await post(
    fal,
    "/api/fal",
    { modelId: "wan-3-t2v", input: genInput, variations: 1 },
    falHeaders,
  );
  assert.equal(single.status, 200);
  assert.deepEqual(await single.json(), { requestId: "req-single" });
  assert.equal(seen.fal.length, 1);
  assert.equal("seed" in seen.fal[0].body, false);
  for (const variations of [0, 5, 2.5, -1, "2"]) {
    const res = await post(
      fal,
      "/api/fal",
      { modelId: "wan-3-t2v", input: genInput, variations },
      falHeaders,
    );
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "variations must be a whole number from 1 to 4." });
  }
  assert.equal(seen.fal.length, 1);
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
const hookD = {
  picture: "Driver rolls the window down",
  on_screen_text: "Fresh air, on demand",
  speech: "Breathe again.",
  sound: "Window hum",
};
const hookE = {
  picture: "Vent clip clicks into place",
  on_screen_text: "One click",
  speech: "Done.",
  sound: "Snap",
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

test("rank_openings: a single opening passes through with no minimum count check", async () => {
  seen.mcp.length = 0;
  upstream.mcp = () => [
    200,
    mcpReply({
      leaderboard: [{ index: 1, wins: 0, ties: 1, losses: 0, inconclusive: 0 }],
      comparisons: [{ a: 1, b: 1, winner: "tie", reasoning: "Only one opening." }],
    }),
  ];
  const res = await hookCall({ tool: "rank_openings", openings: [openings[0]], context: "car fragrance" });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ranker, "attentiongrab");
  assert.deepEqual(json.result, {
    leaderboard: [{ id: "req-a", wins: 0, ties: 1, losses: 0, inconclusive: 0 }],
    comparisons: [{ a: "req-a", b: "req-a", winner: "tie", reasoning: "Only one opening." }],
  });
  assert.deepEqual(seen.mcp[0].body.params.arguments, { hooks: [hookA], context: "car fragrance" });
});

test("rank_openings: five openings pass through with no maximum count check", async () => {
  seen.mcp.length = 0;
  const hookTexts = [hookA, hookB, hookC, hookD, hookE];
  const cards = hookTexts.map((hook, i) => ({ id: `req-${i}`, hook }));
  upstream.mcp = () => [
    200,
    mcpReply({
      leaderboard: [5, 4, 3, 2, 1].map((index, i) => ({
        index,
        wins: 4 - i,
        ties: 0,
        losses: i,
        inconclusive: 0,
      })),
      comparisons: [{ a: 1, b: 2, winner: "A", reasoning: "Strongest picture." }],
    }),
  ];
  const res = await hookCall({ tool: "rank_openings", openings: cards });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ranker, "attentiongrab");
  assert.deepEqual(
    json.result.leaderboard.map((row) => row.id),
    ["req-4", "req-3", "req-2", "req-1", "req-0"],
  );
  assert.deepEqual(seen.mcp[0].body.params.arguments, { hooks: hookTexts });
});

test("regenerate: without a reference image the prompt still compiles and it submits image-to-video", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-no-ref" }];
  const res = await post(
    regenerate,
    "/api/fal/regenerate",
    {
      originalPrompt: "A car vent clip in a stuffy car",
      editSummary: "Open on the driver's wince.",
      durationS: 5,
      aspect: "9:16",
      resolution: "720p",
    },
    falHeaders,
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { requestId: "req-no-ref" });
  const [call] = seen.fal;
  assert.equal(call.url, "/fal/alibaba/wan-3.0/image-to-video");
  assert.deepEqual(call.body, {
    prompt: "A car vent clip in a stuffy car\nOpen on the driver's wince.",
    aspect_ratio: "9:16",
    resolution: "720p",
    duration: 5,
    audio: false,
  });
});

test("regenerate: a body over the 4 MB cap is 413 and never reaches upstream", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-x" }];
  const base = {
    originalPrompt: "A car vent clip",
    editSummary: "Open on the wince.",
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  };
  const measured = await post(
    regenerate,
    "/api/fal/regenerate",
    { ...base, referenceImage: "x".repeat(4_000_001) },
    falHeaders,
  );
  assert.equal(measured.status, 413);
  assert.deepEqual(await measured.json(), { error: "Request too large." });
  const declared = await post(regenerate, "/api/fal/regenerate", base, {
    ...falHeaders,
    "content-length": "4000001",
  });
  assert.equal(declared.status, 413);
  assert.deepEqual(await declared.json(), { error: "Request too large." });
  assert.equal(seen.fal.length, 0);
});

test("rank_openings: an out-of-range index from the ranker is a 502 with no fallback", async () => {
  seen.mcp.length = 0;
  seen.opencode.length = 0;
  upstream.mcp = () => [
    200,
    mcpReply({
      leaderboard: [{ index: 9, wins: 1, ties: 0, losses: 0, inconclusive: 0 }],
      comparisons: [{ a: 1, b: 2, winner: "A", reasoning: "Clearer proof." }],
    }),
  ];
  const badStanding = await hookCall({ tool: "rank_openings", openings });
  assert.equal(badStanding.status, 502);
  assert.deepEqual(await badStanding.json(), {
    error: "The ranker numbered opening 9, which was not sent.",
  });
  upstream.mcp = () => [
    200,
    mcpReply({
      leaderboard: [
        { index: 1, wins: 1, ties: 0, losses: 0, inconclusive: 0 },
        { index: 2, wins: 0, ties: 0, losses: 1, inconclusive: 0 },
      ],
      comparisons: [{ a: 7, b: 2, winner: "A", reasoning: "Clearer proof." }],
    }),
  ];
  const badComparison = await hookCall({ tool: "rank_openings", openings });
  assert.equal(badComparison.status, 502);
  assert.deepEqual(await badComparison.json(), {
    error: "The ranker numbered opening 7, which was not sent.",
  });
  assert.equal(seen.opencode.length, 0);
});
