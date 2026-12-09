import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const dbPath = join(mkdtempSync(join(tmpdir(), "fieldcut-vault-")), "app.db");
const k1 = `k1:${Buffer.alloc(32, 1).toString("base64")}`;
const k2 = `k2:${Buffer.alloc(32, 2).toString("base64")}`;
process.env.APP_DB_PATH = dbPath;
process.env.FIELDCUT_KEYS = k1;

await build({
  entryPoints: { vault: `${root}src/lib/server/vault.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { saveKey, readKey, listKeys, removeKey, rotateKeys } = await import(
  pathToFileURL(`${root}tests/.out/vault.js`).href
);
const raw = new DatabaseSync(dbPath);
const SECRET = "fal-secret-0123456789-abcdefWXYZ";

const row = (user, provider = "fal") =>
  raw.prepare("SELECT * FROM provider_key WHERE user_id = ? AND provider = ?").get(user, provider);

test("vault T1: the stored row holds no plaintext and reads back only for its owner", () => {
  const view = saveKey("alice", "fal", SECRET);
  assert.deepEqual(Object.keys(view).sort(), ["last4", "provider", "updated_at"]);
  assert.equal(view.last4, "WXYZ");
  const stored = JSON.stringify(row("alice"));
  for (let start = 0; start + 8 <= SECRET.length; start++) {
    assert.ok(!stored.includes(SECRET.slice(start, start + 8)), "no 8-character piece of the key is stored");
  }
  assert.ok(!stored.includes(Buffer.from(SECRET).toString("base64").slice(0, 12)));
  assert.equal(readKey("alice", "fal"), SECRET);
  assert.equal(readKey("bob", "fal"), null);
  assert.deepEqual(listKeys("alice").map(Object.keys), [["provider", "last4", "updated_at"]]);
  assert.equal(Object.getPrototypeOf(listKeys("alice")[0]), Object.prototype);
});

test("vault T1: a row copied to another user or provider, or tampered with, does not decrypt", () => {
  saveKey("alice", "fal", SECRET);
  const { kek_id, dek, secret, last4, updated_at } = row("alice");
  const insert = raw.prepare(
    "INSERT OR REPLACE INTO provider_key (user_id, provider, kek_id, dek, secret, last4, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  insert.run("mallory", "fal", kek_id, dek, secret, last4, updated_at);
  assert.throws(() => readKey("mallory", "fal"), /can no longer be read/);
  insert.run("alice", "opencode", kek_id, dek, secret, last4, updated_at);
  assert.throws(() => readKey("alice", "opencode"), /can no longer be read/);
  const bytes = Buffer.from(secret, "base64");
  bytes[bytes.length - 1] ^= 1;
  insert.run("trudy", "fal", kek_id, dek, bytes.toString("base64"), last4, updated_at);
  assert.throws(() => readKey("trudy", "fal"), /can no longer be read/);
});

test("vault T1: a wrong master key fails, rotation re-wraps, and saving needs a master key", () => {
  saveKey("carol", "fal", SECRET);
  process.env.FIELDCUT_KEYS = `k1:${Buffer.alloc(32, 9).toString("base64")}`;
  assert.throws(() => readKey("carol", "fal"), /can no longer be read/);
  process.env.FIELDCUT_KEYS = `${k2},${k1}`;
  const before = row("carol").secret;
  const rotated = rotateKeys();
  assert.ok(rotated.rewrapped >= 1);
  assert.equal(rotated.unreadable, 3);
  assert.equal(row("carol").kek_id, "k2");
  assert.equal(row("carol").secret, before);
  process.env.FIELDCUT_KEYS = k2;
  assert.equal(readKey("carol", "fal"), SECRET);
  process.env.FIELDCUT_KEYS = "";
  assert.throws(() => saveKey("carol", "fal", SECRET), /Key storage is not configured/);
  assert.throws(() => readKey("carol", "fal"), /can no longer be read/);
  process.env.FIELDCUT_KEYS = k2;
  removeKey("carol", "fal");
  assert.equal(readKey("carol", "fal"), null);
  assert.throws(() => saveKey("carol", "fal", "short"), /does not look like an API key/);
});

test("vault: a master key of the wrong length is a plain configuration error", () => {
  process.env.FIELDCUT_KEYS = `k9:${Buffer.alloc(16, 1).toString("base64")}`;
  assert.throws(() => saveKey("dave", "fal", SECRET), /FIELDCUT_KEYS is misconfigured/);
  process.env.FIELDCUT_KEYS = k1;
});
