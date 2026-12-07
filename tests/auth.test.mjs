import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-auth-")), "auth.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-auth-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";

await build({
  entryPoints: { auth: `${root}src/app/api/auth/[...all]/route.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { GET, POST } = await import(pathToFileURL(`${root}tests/.out/auth.js`).href);

const user = { name: "Ada Lovelace", email: "ada@example.com", password: "correct horse battery" };

const post = (path, body, cookie) =>
  POST(
    new Request(`http://localhost/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

const get = (path, cookie) =>
  GET(new Request(`http://localhost/api/auth${path}`, { headers: cookie ? { cookie } : {} }));

const sessionCookie = (res) => {
  const header = res.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  assert.ok(header, "a session cookie was set");
  return header.split(";")[0];
};

const session = async (cookie) => (await get("/get-session", cookie)).json();

test("auth: sign up, session cookie, sign in, sign out", async () => {
  const signedUp = await post("/sign-up/email", user);
  assert.equal(signedUp.status, 200);
  const signedUpBody = await signedUp.json();
  assert.equal(signedUpBody.user.email, user.email);
  const signUpCookie = sessionCookie(signedUp);
  assert.equal((await session(signUpCookie)).user.email, user.email);

  const duplicate = await post("/sign-up/email", user);
  assert.equal(duplicate.status, 422);

  const signedIn = await post("/sign-in/email", { email: user.email, password: user.password });
  assert.equal(signedIn.status, 200);
  const signInCookie = sessionCookie(signedIn);
  assert.equal((await session(signInCookie)).user.email, user.email);

  const signedOut = await post("/sign-out", {}, signInCookie);
  assert.equal(signedOut.status, 200);
  assert.equal(await session(signInCookie), null);
});

test("auth: a wrong password is refused", async () => {
  const res = await post("/sign-in/email", { email: user.email, password: "wrong password" });
  assert.equal(res.status, 401);
});
