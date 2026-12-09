import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "fieldcut-mcp-auth-"));
const O = "http://localhost:3210";
const RESOURCE = `${O}/mcp`;
const REDIRECT = "http://127.0.0.1:5555/callback";
Object.assign(process.env, {
  AUTH_DB_PATH: join(dir, "auth.db"),
  APP_DB_PATH: join(dir, "app.db"),
  RATE_LIMIT_DB_PATH: join(dir, "rate.db"),
  BETTER_AUTH_SECRET: "fieldcut-mcp-auth-test-secret-0123456789abcdef",
  BETTER_AUTH_URL: O,
  FIELDCUT_KEYS: `k1:${Buffer.alloc(32, 5).toString("base64")}`,
});

await build({
  stdin: {
    contents: [
      'export { POST as mcp } from "./src/app/mcp/route";',
      'export { GET as authGet, POST as authPost } from "./src/app/api/auth/[...all]/route";',
      'export { GET as prm } from "./src/app/.well-known/oauth-protected-resource/mcp/route";',
      'export { GET as prmRoot } from "./src/app/.well-known/oauth-protected-resource/route";',
      'export { GET as asMeta } from "./src/app/.well-known/oauth-authorization-server/api/auth/route";',
      'export * as tokens from "./src/app/api/account/tokens/route";',
      'export * as agents from "./src/app/api/account/agents/route";',
    ].join("\n"),
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: `${root}tests/.out/mcp-auth.js`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const app = await import(pathToFileURL(`${root}tests/.out/mcp-auth.js`).href);
const authDb = new DatabaseSync(process.env.AUTH_DB_PATH);

const json = { "content-type": "application/json", origin: O };

async function signUp(email) {
  const res = await app.authPost(
    new Request(`${O}/api/auth/sign-up/email`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({ name: email, email, password: "correct horse battery staple" }),
    }),
  );
  assert.equal(res.status, 200);
  return res.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

const site = (handler, method, path, cookie, body) =>
  handler(
    new Request(`${O}${path}`, {
      method,
      headers: { ...json, cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

const rpc = (token, name, args = {}) =>
  app.mcp(
    new Request(RESOURCE, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(
        name === "tools/list"
          ? { jsonrpc: "2.0", id: 1, method: "tools/list" }
          : { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
      ),
    }),
  );

async function register() {
  const res = await app.authPost(
    new Request(`${O}/api/auth/oauth2/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude Code",
        redirect_uris: [REDIRECT],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    }),
  );
  assert.equal(res.status, 201);
  return (await res.json()).client_id;
}

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

async function authorize(cookie, clientId, scope, extra = {}) {
  const { verifier, challenge } = pkce();
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope,
    state: "s",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: RESOURCE,
    ...extra,
  });
  const res = await app.authGet(
    new Request(`${O}/api/auth/oauth2/authorize?${query}`, { headers: { cookie } }),
  );
  return { res, verifier };
}

async function code(cookie, clientId, scope) {
  const { res, verifier } = await authorize(cookie, clientId, scope);
  const consent = new URL(res.headers.get("location"), O);
  if (consent.pathname === "/callback") {
    return { code: consent.searchParams.get("code"), verifier };
  }
  assert.equal(consent.pathname, "/consent");
  const accepted = await site(app.authPost, "POST", "/api/auth/oauth2/consent", cookie, {
    accept: true,
    oauth_query: consent.search.slice(1),
  });
  const { url } = await accepted.json();
  const back = new URL(url);
  assert.equal(back.searchParams.get("iss"), `${O}/api/auth`);
  return { code: back.searchParams.get("code"), verifier };
}

const exchange = (clientId, grant) =>
  app.authPost(
    new Request(`${O}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: grant.code,
        redirect_uri: REDIRECT,
        client_id: clientId,
        code_verifier: grant.verifier,
        resource: RESOURCE,
      }),
    }),
  );

async function accessToken(cookie, clientId, scope) {
  const res = await exchange(clientId, await code(cookie, clientId, scope));
  assert.equal(res.status, 200);
  return (await res.json()).access_token;
}

test("mcp auth: discovery publishes protected resource and authorization server metadata", async () => {
  for (const handler of [app.prm, app.prmRoot]) {
    const prm = await (await handler(new Request(`${O}/.well-known/oauth-protected-resource/mcp`))).json();
    assert.equal(prm.resource, RESOURCE);
    assert.deepEqual(prm.authorization_servers, [`${O}/api/auth`]);
  }
  const meta = await (
    await app.asMeta(new Request(`${O}/.well-known/oauth-authorization-server/api/auth`))
  ).json();
  assert.equal(meta.issuer, `${O}/api/auth`);
  assert.deepEqual(meta.code_challenge_methods_supported, ["S256"]);
  assert.ok(meta.registration_endpoint);
  assert.equal(meta.client_id_metadata_document_supported, true);
  for (const scope of ["fieldcut:read", "fieldcut:edit", "fieldcut:spend"]) {
    assert.ok(meta.scopes_supported.includes(scope));
  }
});

test("mcp auth T4: no token or a bad token gets 401 with the resource metadata challenge", async () => {
  for (const token of [null, "not-a-jwt", "fc_00000000000000000000000000"]) {
    const res = await rpc(token, "tools/list");
    assert.equal(res.status, 401);
    assert.match(
      res.headers.get("www-authenticate"),
      /resource_metadata="http:\/\/localhost:3210\/\.well-known\/oauth-protected-resource/,
    );
  }
});

test("mcp auth T4/T7: OAuth with DCR, PKCE and resource; codes, verifiers, redirects, audience, scope, expiry and revocation", async () => {
  const cookie = await signUp("oauth@example.com");
  const clientId = await register();

  const noPkce = await app.authGet(
    new Request(
      `${O}/api/auth/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, scope: "fieldcut:read", resource: RESOURCE })}`,
      { headers: { cookie } },
    ),
  );
  assert.match(noPkce.headers.get("location") ?? "", /error=/);
  const badRedirect = await authorize(cookie, clientId, "fieldcut:read", {
    redirect_uri: "https://evil.example/cb",
  });
  assert.ok(!(badRedirect.res.headers.get("location") ?? "").startsWith("https://evil.example"));

  const grant = await code(cookie, clientId, "fieldcut:read fieldcut:edit fieldcut:spend offline_access");
  const wrong = await exchange(clientId, { ...grant, verifier: pkce().verifier });
  assert.equal(wrong.status, 400);
  const grant2 = await code(cookie, clientId, "fieldcut:read fieldcut:edit fieldcut:spend offline_access");
  const first = await exchange(clientId, grant2);
  assert.equal(first.status, 200);
  const token = (await first.json()).access_token;
  assert.equal(JSON.parse(Buffer.from(token.split(".")[1], "base64url")).aud, RESOURCE);
  assert.equal((await exchange(clientId, grant2)).status, 400);

  const listed = await (await rpc(token, "tools/list")).json();
  assert.ok(listed.result.tools.some((tool) => tool.name === "account_status"));
  const status = await (await rpc(token, "account_status")).json();
  assert.equal(status.result.structuredContent.connection, "Claude Code");

  const [head, body, sig] = token.split(".");
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  const forged = [
    head,
    Buffer.from(JSON.stringify({ ...claims, aud: "https://other.example/mcp" })).toString("base64url"),
    sig,
  ].join(".");
  assert.equal((await rpc(forged, "tools/list")).status, 401);

  const readOnly = await accessToken(cookie, clientId, "fieldcut:read");
  const denied = await rpc(readOnly, "create_video", { idea: "a test" });
  assert.equal(denied.status, 403);
  assert.match(denied.headers.get("www-authenticate"), /error="insufficient_scope", scope="fieldcut:spend"/);
  assert.equal((await rpc(readOnly, "account_status")).status, 200);
  const hooks = await rpc(readOnly, "cut_hooks", { project: "x".repeat(43), brief: "a test" });
  assert.equal(hooks.status, 403);
  assert.match(hooks.headers.get("www-authenticate"), /scope="fieldcut:edit"/);

  mock.timers.enable({ apis: ["Date"], now: Date.now() + 2 * 3_600_000 });
  try {
    assert.equal((await rpc(token, "tools/list")).status, 401);
  } finally {
    mock.timers.reset();
  }

  const agents = await (await site(app.agents.GET, "GET", "/api/account/agents", cookie)).json();
  assert.deepEqual(
    agents.agents.map((agent) => agent.name),
    ["Claude Code"],
  );
  const revoked = await site(app.agents.DELETE, "DELETE", `/api/account/agents?client=${clientId}`, cookie);
  assert.deepEqual((await revoked.json()).agents, []);
  const after = await rpc(token, "tools/list");
  assert.equal(after.status, 401);
  assert.match((await after.json()).error.message, /revoked/);
});

test("mcp auth T4: API tokens are shown once, stored hashed, scoped, expire and revoke", async () => {
  const cookie = await signUp("token@example.com");
  const created = await site(app.tokens.POST, "POST", "/api/account/tokens", cookie, {
    name: "laptop",
    scopes: ["fieldcut:read"],
    expires_days: 30,
  });
  assert.equal(created.status, 200);
  const { token, tokens } = await created.json();
  assert.match(token, /^fc_[A-Za-z0-9]{20,}$/);
  assert.ok(!JSON.stringify(tokens).includes(token.slice(3)));
  const listed = await (await site(app.tokens.GET, "GET", "/api/account/tokens", cookie)).text();
  assert.ok(!listed.includes(token.slice(3)));
  const stored = authDb.prepare("SELECT key FROM apikey").all();
  assert.ok(stored.every((row) => !row.key.includes(token.slice(3))));

  assert.equal((await rpc(token, "account_status")).status, 200);
  assert.equal((await rpc(token, "create_video", { idea: "x" })).status, 403);
  assert.equal((await rpc(token, "edit_grade", { project: "p", saturation: 0 })).status, 403);

  const other = await signUp("intruder@example.com");
  await site(app.tokens.DELETE, "DELETE", `/api/account/tokens?id=${tokens[0].id}`, other);
  assert.equal((await rpc(token, "account_status")).status, 200);

  mock.timers.enable({ apis: ["Date"], now: Date.now() + 31 * 86_400_000 });
  try {
    assert.equal((await rpc(token, "account_status")).status, 401);
  } finally {
    mock.timers.reset();
  }

  await site(app.tokens.DELETE, "DELETE", `/api/account/tokens?id=${tokens[0].id}`, cookie);
  const gone = await rpc(token, "account_status");
  assert.equal(gone.status, 401);
  assert.match((await gone.json()).error.message, /revoked or expired/);
});

test("mcp auth T6: each account gets at most 120 calls a minute", async () => {
  const cookie = await signUp("busy@example.com");
  const { token } = await (
    await site(app.tokens.POST, "POST", "/api/account/tokens", cookie, {
      name: "busy",
      scopes: ["fieldcut:read"],
      expires_days: null,
    })
  ).json();
  const statuses = [];
  for (let index = 0; index < 121; index++) {
    statuses.push((await rpc(token, "tools/list")).status);
  }
  assert.equal(statuses.filter((status) => status === 200).length >= 1, true);
  assert.equal(statuses.at(-1), 429);
});

test("mcp auth T4/T6: account changes need this site's origin, tokens default to 90 days, and an account holds at most 20", async () => {
  const cookie = await signUp("limits@example.com");
  const bare = await app.tokens.POST(
    new Request(`${O}/api/account/tokens`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ name: "no origin", scopes: ["fieldcut:read"] }),
    }),
  );
  assert.equal(bare.status, 403);
  const foreign = await app.tokens.POST(
    new Request(`${O}/api/account/tokens`, {
      method: "POST",
      headers: { ...json, origin: "https://evil.example", cookie },
      body: JSON.stringify({ name: "foreign", scopes: ["fieldcut:read"] }),
    }),
  );
  assert.equal(foreign.status, 403);
  const fetched = await app.tokens.POST(
    new Request(`${O}/api/account/tokens`, {
      method: "POST",
      headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", cookie },
      body: JSON.stringify({
        name: "a sixty character token name, the longest the form allows.",
        scopes: ["fieldcut:read"],
      }),
    }),
  );
  assert.equal(fetched.status, 200);
  const [first] = (await fetched.json()).tokens;
  const days = (Date.parse(first.expires_at) - Date.now()) / 86_400_000;
  assert.ok(days > 89 && days <= 90, String(days));

  for (let index = 1; index < 20; index++) {
    const made = await site(app.tokens.POST, "POST", "/api/account/tokens", cookie, {
      name: `token ${index}`,
      scopes: ["fieldcut:read"],
    });
    assert.equal(made.status, 200);
  }
  const over = await site(app.tokens.POST, "POST", "/api/account/tokens", cookie, {
    name: "one too many",
    scopes: ["fieldcut:read"],
  });
  assert.equal(over.status, 400);
  assert.match((await over.json()).error, /at most 20 tokens/);
});
