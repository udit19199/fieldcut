import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { bundle, root } from "./bundle.mjs";

process.env.RATE_LIMIT_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-rate-test-")), "rate.db");

const { dailyAvailable, takeDaily, takeSiteDaily, siteAvailable, takeWindow, retryAfterSeconds } =
  await bundle("rate", `${root}src/lib/server/rate-limit.ts`);

test("rate limit: no number of other keys locks out a new one", () => {
  const db = new DatabaseSync(process.env.RATE_LIMIT_DB_PATH);
  const day = new Date().toISOString().slice(0, 10);
  const add = db.prepare("INSERT INTO daily (bucket, id, day, used) VALUES ('llm:user', ?, ?, 1)");
  db.exec("BEGIN");
  for (let index = 0; index < 200_001; index++) {
    add.run(`sybil-${index}`, day);
  }
  db.exec("COMMIT");
  db.close();
  assert.equal(takeDaily("llm:user", "new-user", 150), true);
  assert.equal(takeWindow("mcp:minute", "new-user", 120, 60_000), true);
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
