import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { bundle, root } from "./bundle.mjs";

process.env.AUTH_DB_PATH = join(mkdtempSync(join(tmpdir(), "fieldcut-auth-")), "auth.db");
process.env.BETTER_AUTH_SECRET = "fieldcut-auth-test-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost";

const { GET, POST } = await bundle("auth", `${root}src/app/api/auth/[...all]/route.ts`);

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

test("auth: a signed-out page visit redirects to sign-in on the site origin whatever the Host", async () => {
  const { NextRequest } = await import("next/server.js");
  const { proxy } = await bundle("proxy", `${root}src/proxy.ts`, {
    packages: "external",
    alias: { "next/server": "next/server.js" },
  });
  const res = proxy(
    new NextRequest("http://127.0.0.1:3300/settings?tab=keys", { headers: { host: "127.0.0.1:3300" } }),
  );
  assert.equal(res.status, 307);
  assert.equal(
    res.headers.get("location"),
    `http://localhost/signin?next=${encodeURIComponent("/settings?tab=keys")}`,
  );
});
