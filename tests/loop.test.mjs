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
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-")), "rate.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-loop-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";
process.env.APP_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-app-")), "app.db");
process.env.FIELDCUT_KEYS = `k1:${Buffer.alloc(32, 7).toString("base64")}`;

const seen = { opencode: [], mcp: [], fal: [] };
const upstream = { opencode: null, mcp: null, fal: null };
let server;
let fal;
let auth;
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
      fal: `${root}src/app/api/fal/route.ts`,
      "loop-auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
      keys: `${root}src/app/api/account/keys/route.ts`,
      spending: `${root}src/app/api/account/spending/route.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  const load = async (name) => await import(pathToFileURL(`${root}tests/.out/${name}.js`).href);
  fal = await load("fal");
  auth = await load("loop-auth-route");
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
  const { PUT } = await load("keys");
  const saved = await PUT(
    new Request("http://localhost/api/account/keys", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost", cookie },
      body: JSON.stringify({ provider: "fal", key: "visitor-fal" }),
    }),
  );
  assert.equal(saved.status, 200);
  const { PUT: setCap } = await load("spending");
  const capped = await setCap(
    new Request("http://localhost/api/account/spending", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost", cookie },
      body: JSON.stringify({ daily_cap_usd: 100 }),
    }),
  );
  assert.equal(capped.status, 200);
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

const genInput = { prompt: "A car vent clip", durationS: 5, aspect: "9:16", resolution: "720p" };

test("variations: fans out N independent jobs with distinct seeds and the verbatim prompt", async () => {
  seen.fal.length = 0;
  let submitted = 0;
  upstream.fal = () => [200, { request_id: `req-${submitted++}` }];
  const res = await post(fal, "/api/fal", { modelId: "wan-3-t2v", input: genInput, variations: 3 });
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

test("fal: validates duration, aspect and the image-to-video input", async () => {
  const call = (body) => post(fal, "/api/fal", body);
  assert.equal((await call({ modelId: "wan-3-t2v", input: { ...genInput, durationS: 99 } })).status, 400);
  assert.equal((await call({ modelId: "wan-3-t2v", input: { ...genInput, aspect: "nope" } })).status, 400);
  assert.equal((await call({ modelId: "wan-3-i2v", input: genInput })).status, 400);
  assert.equal((await call({ modelId: "wan-3-t2v" })).status, 400);

  upstream.fal = () => [200, { request_id: "req-image" }];
  const flux = await call({
    modelId: "flux-2-t2i",
    input: { prompt: "A car", durationS: 0, aspect: "1:1", resolution: "1MP" },
  });
  assert.equal(flux.status, 200);
  assert.deepEqual(await flux.json(), { requestId: "req-image" });
});

test("fal: an idempotency key reuses the first submission", async () => {
  seen.fal.length = 0;
  upstream.fal = () => [200, { request_id: "req-once" }];
  const body = { modelId: "wan-3-t2v", input: genInput };
  const headers = { "idempotency-key": "fieldcut-retry-1" };
  const first = await post(fal, "/api/fal", body, headers);
  const second = await post(fal, "/api/fal", body, headers);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.deepEqual(await first.json(), { requestId: "req-once" });
  assert.deepEqual(await second.json(), { requestId: "req-once" });
  assert.equal(seen.fal.length, 1);
});

test("fal: a failed variation does not hide the ones that were accepted", async () => {
  seen.fal.length = 0;
  let index = 0;
  upstream.fal = () => {
    index += 1;
    return index === 2 ? [500, { error: "try later" }] : [200, { request_id: `req-${index}` }];
  };
  const res = await post(fal, "/api/fal", { modelId: "wan-3-t2v", input: genInput, variations: 3 });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.requestIds.length, 2);
  assert.equal(json.failed, 1);
});
