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
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-")), "rate.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-loop-edge-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";
process.env.APP_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-app-")), "app.db");
process.env.FIELDCUT_KEYS = `k1:${Buffer.alloc(32, 7).toString("base64")}`;

const seen = { opencode: [], mcp: [], fal: [] };
const upstream = { opencode: null, mcp: null, fal: null };
let server;
let regenerate;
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
      "fal-regenerate": `${root}src/app/api/fal/regenerate/route.ts`,
      "auth-route": `${root}src/app/api/auth/[...all]/route.ts`,
      keys: `${root}src/app/api/account/keys/route.ts`,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outdir: `${root}tests/.out/loop-edge`,
    alias: { "@": `${root}src` },
    logLevel: "silent",
  });
  const load = async (name) => await import(pathToFileURL(`${root}tests/.out/loop-edge/${name}.js`).href);
  regenerate = await load("fal-regenerate");
  auth = await load("auth-route");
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

test("regenerate: requires a reference image and submits image-to-video", async () => {
  seen.fal.length = 0;
  const missing = await post(regenerate, "/api/fal/regenerate", {
    originalPrompt: "A car vent clip in a stuffy car",
    editSummary: "Open on the driver's wince.",
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  });
  assert.equal(missing.status, 400);

  upstream.fal = () => [200, { request_id: "req-with-ref" }];
  const res = await post(regenerate, "/api/fal/regenerate", {
    originalPrompt: "A car vent clip in a stuffy car",
    editSummary: "Open on the driver's wince.",
    referenceImage: IMAGE,
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { requestId: "req-with-ref" });
  const [call] = seen.fal;
  assert.equal(call.url, "/fal/alibaba/wan-3.0/image-to-video");
  assert.deepEqual(call.body, {
    prompt: "A car vent clip in a stuffy car\nOpen on the driver's wince.",
    aspect_ratio: "9:16",
    resolution: "720p",
    duration: 5,
    audio: false,
    start_image_url: IMAGE,
  });
});
