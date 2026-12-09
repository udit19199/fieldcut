import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { bundle, root } from "./bundle.mjs";

const O = "http://localhost";
Object.assign(process.env, {
  NODE_ENV: "production",
  DATA_DIR: mkdtempSync(join(tmpdir(), "fieldcut-trust-")),
  BETTER_AUTH_SECRET: "fieldcut-trust-test-secret-0123456789abcdef",
  BETTER_AUTH_URL: O,
});

const { POST, GET, foreignOrigin, config } = await bundle("trust", [
  'export { GET, POST } from "./src/app/api/auth/[...all]/route";',
  'export { foreignOrigin } from "./src/lib/server/http";',
  'export { default as config } from "./next.config";',
]);

const auth = (method, path, headers, body) =>
  (method === "POST" ? POST : GET)(
    new Request(`${O}/api/auth${path}`, {
      method,
      headers: { "content-type": "application/json", origin: O, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

const signUp = (index, headers) =>
  auth("POST", "/sign-up/email", headers, {
    name: `User ${index}`,
    email: `user-${index}@example.com`,
    password: "correct horse battery staple",
  });

test("trust: the client is the Cloudflare edge address alone, so forged forwarding headers buy no new sign-ups", async () => {
  const statuses = [];
  for (let index = 0; index < 11; index++) {
    statuses.push(
      (await signUp(index, { "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": `198.51.100.${index}` }))
        .status,
    );
  }
  assert.deepEqual(statuses, [...Array(10).fill(200), 429]);
  assert.equal((await signUp(11, { "cf-connecting-ip": "203.0.113.10" })).status, 200);
});

test("trust: API tokens are minted only through Fieldcut's own route", async () => {
  const res = await signUp(12, { "cf-connecting-ip": "203.0.113.11" });
  const cookie = res.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const minted = await auth(
    "POST",
    "/api-key/create",
    { cookie, "cf-connecting-ip": "203.0.113.11" },
    { name: "x" },
  );
  assert.equal(minted.status, 404);
  const listed = await auth("GET", "/api-key/list", { cookie, "cf-connecting-ip": "203.0.113.11" });
  assert.equal(listed.status, 404);
});

test("trust: the site origin comes from configuration, never from forwarded host headers", () => {
  const forged = new Request(`${O}/mcp`, {
    headers: {
      origin: "https://evil.example",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    },
  });
  assert.equal(foreignOrigin(forged), true);
  process.env.NODE_ENV = "development";
  assert.equal(foreignOrigin(forged), true);
  process.env.NODE_ENV = "production";
  assert.equal(foreignOrigin(new Request(`${O}/mcp`, { headers: { origin: O } })), false);
});

test("trust: every page carries the transport and isolation headers", async () => {
  const [all] = await (await config("phase-test")).headers();
  const names = new Set(all.headers.map(({ key }) => key));
  for (const name of [
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Cross-Origin-Opener-Policy",
    "Permissions-Policy",
  ]) {
    assert.ok(names.has(name), name);
  }
});

test("trust: CI runs third-party actions pinned to a commit", () => {
  const dir = `${root}.github/workflows`;
  const uses = readdirSync(dir).flatMap((file) =>
    [...readFileSync(`${dir}/${file}`, "utf-8").matchAll(/uses:\s*(\S+)/g)].map(([, action]) => action),
  );
  assert.ok(uses.length > 0);
  for (const action of uses) {
    assert.match(action, /@[0-9a-f]{40}$/, action);
  }
});
