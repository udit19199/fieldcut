import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-mcp-rate-")), "rate.db");
process.env.APP_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-mcp-app-")), "app.db");

await build({
  entryPoints: { mcp: `${root}src/lib/server/mcp-endpoint.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { handleMcp } = await import(pathToFileURL(`${root}tests/.out/mcp.js`).href);

const AGENT = {
  agent: {
    userId: "user-1",
    scopes: new Set(["fieldcut:read", "fieldcut:edit", "fieldcut:spend"]),
    client: "test",
  },
};

const rpc = async (body, headers = {}) => {
  const res = await handleMcp(
    new Request("http://fieldcut.test/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    AGENT,
  );
  return { status: res.status, headers: res.headers, body: await res.text() };
};

const request = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, params });

test("mcp: discovery and legacy initialization advertise both revisions", async () => {
  const discover = await rpc(request("server/discover", {}));
  const found = JSON.parse(discover.body);
  assert.equal(discover.status, 200);
  assert.equal(found.result.resultType, "complete");
  assert.equal(found.result.ttlMs, 3_600_000);
  assert.equal(found.result.cacheScope, "public");
  assert.ok(found.result.supportedVersions.includes("2026-07-28"));
  assert.ok(found.result.supportedVersions.includes("2025-11-25"));
  assert.equal(discover.headers.get("cache-control"), "no-store");

  const init = await rpc(
    request("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    }),
  );
  const legacy = JSON.parse(init.body);
  assert.equal(legacy.result.protocolVersion, "2025-11-25");
  assert.equal(legacy.result.resultType, "complete");
});

test("mcp: invalid envelopes and tool params are protocol errors", async () => {
  const missing = JSON.parse((await rpc(request("initialize"))).body);
  assert.equal(missing.error.code, -32602);

  const badEnvelope = JSON.parse((await rpc({ jsonrpc: "1.0", id: 1, method: "ping" })).body);
  assert.equal(badEnvelope.error.code, -32600);

  const badTool = JSON.parse((await rpc(request("tools/call", { name: "not_a_tool", arguments: {} }))).body);
  assert.equal(badTool.error.code, -32602);

  const badArgs = JSON.parse(
    (await rpc(request("tools/call", { name: "render_frame", arguments: { seconds: "x" } }))).body,
  );
  assert.equal(badArgs.result.isError, true);
  assert.equal(badArgs.error, undefined);

  const unknown = await rpc(request("unknown/method", {}));
  assert.equal(unknown.status, 404);
  assert.equal(JSON.parse(unknown.body).error.code, -32601);
});

test("mcp: unsupported versions return -32022 with the supported list", async () => {
  const response = JSON.parse(
    (
      await rpc(
        request("tools/list", {
          _meta: { "io.modelcontextprotocol/protocolVersion": "1900-01-01" },
        }),
      )
    ).body,
  );
  assert.equal(response.error.code, -32022);
  assert.deepEqual(response.error.data.supported, ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26"]);
});

test("mcp: server tools work without an editor link", async () => {
  const response = JSON.parse(
    (await rpc(request("tools/call", { name: "open_editor", arguments: { instruction: "Make it punchy" } })))
      .body,
  );
  assert.equal(response.result.isError, undefined);
  assert.equal(response.result.resultType, "complete");
  assert.match(response.result.structuredContent.url, /\/edit\?instruction=Make\+it\+punchy$/);
});

test("mcp: content type, size and notification rules", async () => {
  const plain = await rpc(request("ping"), { "content-type": "text/plain" });
  assert.equal(plain.status, 415);

  const big = await rpc(request("ping", { pad: "x".repeat(300_000) }));
  assert.equal(big.status, 413);

  const notice = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(notice.status, 202);
  assert.equal(notice.body, "");
});

test("mcp: 2026 requests validate the transport headers", async () => {
  const meta = { _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } };
  const headers = { "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list" };
  const good = await rpc(request("tools/list", meta), headers);
  assert.equal(good.status, 200);
  const listed = JSON.parse(good.body).result;
  assert.equal(listed.resultType, "complete");
  assert.equal(listed.ttlMs, 60_000);
  assert.equal(listed.cacheScope, "public");

  const mismatch = await rpc(request("tools/list", meta), {
    "mcp-protocol-version": "2025-11-25",
    "mcp-method": "tools/list",
  });
  assert.equal(mismatch.status, 400);
  assert.equal(JSON.parse(mismatch.body).error.code, -32020);

  const noMethod = await rpc(request("tools/list", meta), { "mcp-protocol-version": "2026-07-28" });
  assert.equal(noMethod.status, 400);
  assert.equal(JSON.parse(noMethod.body).error.code, -32020);

  const named = await rpc(request("tools/call", { ...meta, name: "open_editor", arguments: {} }), {
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "tools/call",
    "mcp-name": "open_editor",
  });
  assert.equal(named.status, 200);
  assert.equal(JSON.parse(named.body).result.resultType, "complete");

  const noName = await rpc(request("tools/call", { ...meta, name: "open_editor", arguments: {} }), {
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "tools/call",
  });
  assert.equal(noName.status, 400);
  assert.equal(JSON.parse(noName.body).error.code, -32020);
});

test("mcp: discovery with an unknown version is rejected", async () => {
  const response = await rpc(
    request("server/discover", {
      _meta: { "io.modelcontextprotocol/protocolVersion": "1900-01-01" },
    }),
  );
  assert.equal(response.status, 400);
  assert.equal(JSON.parse(response.body).error.code, -32022);
});
