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

const {
  visitorIp,
  dailyAvailable,
  takeDaily,
  takeSiteDaily,
  siteAvailable,
  spendSiteDaily,
  retryAfterSeconds,
} = await import(pathToFileURL(`${root}tests/.out/rate.js`).href);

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

test("rate limit: a daily spend never passes its cap, even for one large amount", () => {
  assert.equal(spendSiteDaily("spend", 6000, 5000), false);
  assert.equal(spendSiteDaily("spend", 3000, 5000), true);
  assert.equal(spendSiteDaily("spend", 2500, 5000), false);
  assert.equal(spendSiteDaily("spend", 2000, 5000), true);
  assert.equal(siteAvailable("spend", 5000), false);
});
