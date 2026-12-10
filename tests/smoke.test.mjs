import assert from "node:assert/strict";
import { test } from "node:test";

const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";

test("smoke: home page renders", async () => {
  const res = await fetch(BASE);
  assert.equal(res.status, 200);
});

test("smoke: signed-out settings redirects to sign-in", async () => {
  const res = await fetch(`${BASE}/settings`, { redirect: "manual" });
  assert.equal(res.status, 307);
  assert.equal(new URL(res.headers.get("location"), BASE).pathname, "/signin");
});

test("smoke: OAuth protected-resource metadata names the MCP resource", async () => {
  const res = await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).resource, `${BASE}/mcp`);
});
