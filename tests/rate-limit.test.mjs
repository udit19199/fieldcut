import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-test-")), "rate.db");

await build({
  entryPoints: { rate: `${root}src/lib/server/rate-limit.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  logLevel: "silent",
});

const { visitorIp, dailyAvailable, takeDaily, takeSiteDaily, siteAvailable, takeWindow, retryAfterSeconds } =
  await import(pathToFileURL(`${root}tests/.out/rate.js`).href);

const request = (headers) => new Request("http://localhost/api/llm", { headers });

test("rate limit: trusts Cloudflare and the proxy edge, not the leftmost XFF", () => {
  assert.equal(
    visitorIp(request({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" })),
    "203.0.113.7",
  );
  assert.equal(visitorIp(request({ "x-real-ip": "192.0.2.4", "x-forwarded-for": "1.1.1.1" })), "192.0.2.4");
  assert.equal(visitorIp(request({ "x-forwarded-for": "6.6.6.6, 198.51.100.8" })), "198.51.100.8");
  assert.equal(visitorIp(request({})), "unknown");
  assert.equal(visitorIp(request({ "cf-connecting-ip": "2001:db8:1:2:3:4:5:6" })), "2001:db8:1:2::/64");
});

test("rate limit: counters are durable and independent", () => {
  assert.equal(takeDaily("test", "203.0.113.7", 1), true);
  assert.equal(takeDaily("test", "203.0.113.7", 1), false);
  assert.equal(dailyAvailable("test", "203.0.113.7", 1), false);
  assert.equal(takeDaily("test", "198.51.100.8", 1), true);
  assert.equal(siteAvailable("test", 2), true);
  assert.equal(takeSiteDaily("test", 2), true);
  assert.equal(takeSiteDaily("test", 2), true);
  assert.equal(siteAvailable("test", 2), false);
  assert.equal(takeSiteDaily("test", 2), false);
  const retry = retryAfterSeconds();
  assert.ok(retry >= 1 && retry <= 86_400);
});

test("rate limit: a window counter resets in the next window", () => {
  assert.equal(takeWindow("minute", "user-1", 2, 60_000), true);
  assert.equal(takeWindow("minute", "user-1", 2, 60_000), true);
  assert.equal(takeWindow("minute", "user-1", 2, 60_000), false);
  assert.equal(takeWindow("minute", "user-2", 2, 60_000), true);
  const start = Date.now();
  assert.equal(takeWindow("tiny", "user-1", 1, 5), true);
  while (Date.now() < start + 10) {}
  assert.equal(takeWindow("tiny", "user-1", 1, 5), true);
});
