import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { bundle } from "./bundle.mjs";

const dir = mkdtempSync(join(tmpdir(), "fieldcut-byok-"));
const O = "http://localhost";
const FAL_KEY = "fal-live-key-0123456789-ABCD";
let app;
let server;
let falReply = () => [500, {}];
const cookies = {};

const json = { "content-type": "application/json", origin: O };
const site = (handler, method, path, who, body) =>
  handler(
    new Request(`${O}${path}`, {
      method,
      headers: { ...json, cookie: cookies[who] },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
const generate = (who) =>
  site(app.fal.POST, "POST", "/api/fal", who, {
    modelId: "pixverse-v6-t2v",
    input: { prompt: "A red car", durationS: 5, aspect: "9:16", resolution: "720p" },
  });
const tool = async (userId, name, args = {}) => {
  const res = await app.handleMcp(
    new Request(`${O}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: name === "tools/list" ? name : "tools/call",
        params: { name, arguments: args },
      }),
    }),
    {
      agent: {
        userId,
        scopes: new Set(["fieldcut:read", "fieldcut:edit", "fieldcut:spend"]),
        client: "test",
      },
    },
  );
  return (await res.json()).result;
};

before(async () => {
  server = createServer((req, res) => {
    const [status, body] = falReply(req);
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, {
    AUTH_DB_PATH: join(dir, "auth.db"),
    APP_DB_PATH: join(dir, "app.db"),
    RATE_LIMIT_DB_PATH: join(dir, "rate.db"),
    BETTER_AUTH_SECRET: "fieldcut-byok-keys-test-secret-0123456789abcdef",
    BETTER_AUTH_URL: O,
    FIELDCUT_KEYS: `k1:${Buffer.alloc(32, 4).toString("base64")}`,
    FAL_BASE_URL: `http://127.0.0.1:${server.address().port}`,
  });
  app = await bundle("byok", [
    'export { handleMcp } from "./src/lib/server/mcp-endpoint";',
    'export { reserve, ledger, setCap } from "./src/lib/server/spend";',
    'export { POST as authPost } from "./src/app/api/auth/[...all]/route";',
    'export * as fal from "./src/app/api/fal/route";',
    'export * as keys from "./src/app/api/account/keys/route";',
    'export * as spending from "./src/app/api/account/spending/route";',
  ]);
  for (const who of ["alice", "bob"]) {
    const res = await app.authPost(
      new Request(`${O}/api/auth/sign-up/email`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({
          name: who,
          email: `${who}@example.com`,
          password: "correct horse battery staple",
        }),
      }),
    );
    cookies[who] = res.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
  }
});

after(() => server.close());

test("byok T6: paid calls need the account's own key, with a plain error", async () => {
  const res = await generate("alice");
  assert.equal(res.status, 402);
  assert.match((await res.json()).error, /Add your fal\.ai key in Settings/);
});

test("byok T2: a saved key is never returned, logged or echoed in an error", async () => {
  const saved = await site(app.keys.PUT, "PUT", "/api/account/keys", "alice", {
    provider: "fal",
    key: FAL_KEY,
  });
  const savedText = await saved.text();
  assert.equal(saved.status, 200);
  assert.ok(!savedText.includes(FAL_KEY));
  assert.match(savedText, /"last4":"ABCD"/);
  assert.ok(
    !(await (await site(app.keys.GET, "GET", "/api/account/keys", "alice")).text()).includes(FAL_KEY),
  );

  falReply = (req) => [401, { detail: `Invalid key: ${req.headers.authorization}` }];
  const logged = [];
  const originals = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const writes = { out: process.stdout.write, err: process.stderr.write };
  for (const name of Object.keys(originals)) {
    console[name] = (...args) => logged.push(args.map(String).join(" "));
  }
  process.stdout.write = (chunk) => logged.push(String(chunk)) > 0;
  process.stderr.write = (chunk) => logged.push(String(chunk)) > 0;
  let failed;
  try {
    failed = await generate("alice");
  } finally {
    Object.assign(console, originals);
    process.stdout.write = writes.out;
    process.stderr.write = writes.err;
  }
  const failedText = await failed.text();
  assert.notEqual(failed.status, 200);
  assert.ok(!failedText.includes(FAL_KEY), failedText);
  assert.ok(!logged.join("\n").includes(FAL_KEY));

  falReply = (req) =>
    req.url.endsWith("/status")
      ? [200, { status: "COMPLETED" }]
      : [422, { detail: `Invalid key: ${req.headers.authorization}` }];
  const polled = await site(
    app.fal.GET,
    "GET",
    "/api/fal?modelId=pixverse-v6-t2v&requestId=00000000-0000-4000-8000-000000000000",
    "alice",
  );
  const polledText = await polled.text();
  assert.match(polledText, /"status":"failed"/);
  assert.ok(!polledText.includes(FAL_KEY), polledText);

  const listed = JSON.stringify(await tool("any-user", "tools/list"));
  assert.doesNotMatch(listed, /"(api_?key|fal_?key|secret|password|token)"\s*:/i);
});

test("byok T5: one account never sees another account's keys, spending or projects", async () => {
  const bobKeys = await (await site(app.keys.GET, "GET", "/api/account/keys", "bob")).json();
  assert.deepEqual(bobKeys.keys, []);
  const bobSpending = await (await site(app.spending.GET, "GET", "/api/account/spending", "bob")).json();
  assert.deepEqual(bobSpending.ledger.entries, []);
  const status = await tool("stranger", "account_status");
  assert.deepEqual(status.structuredContent.keys, []);
  const ledger = await tool("stranger", "spend_ledger", { days: 30 });
  assert.deepEqual(ledger.structuredContent.entries, []);
  const edit = await tool("stranger", "sequence_inspect", { project: "x".repeat(43) });
  assert.equal(edit.isError, true);
  assert.match(edit.content[0].text, /No project with that id on this account/);
});

test("byok T6: the cap holds under parallel reservations, failures refund, and paid starts are rate limited", async () => {
  app.setCap("racer", 2);
  const outcomes = await Promise.allSettled(
    Array.from({ length: 20 }, () =>
      Promise.resolve().then(() => app.reserve("racer", "test", "race", 0.15)),
    ),
  );
  assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 13);
  assert.match(
    outcomes.find((outcome) => outcome.status === "rejected").reason.message,
    /daily spend cap of \$2\.00/,
  );
  assert.ok(app.ledger("racer", 1).total_usd <= 2);

  falReply = () => [500, { detail: "down" }];
  const spending = await (await site(app.spending.GET, "GET", "/api/account/spending", "alice")).json();
  assert.ok(spending.ledger.entries.length >= 1);
  assert.ok(spending.ledger.entries.every((entry) => entry.status === "refunded"));
  assert.equal(spending.spent_today_usd, 0);

  falReply = () => [200, { request_id: "00000000-0000-4000-8000-000000000000" }];
  const capped = await site(app.spending.PUT, "PUT", "/api/account/spending", "alice", {
    daily_cap_usd: 100,
  });
  assert.equal(capped.status, 200);
  const statuses = [];
  for (let index = 0; index < 21; index++) {
    statuses.push((await generate("alice")).status);
  }
  assert.ok(statuses.includes(429), statuses.join(","));
  const limited = await generate("alice");
  assert.equal(limited.status, 429);
  assert.match((await limited.json()).error, /paid jobs a minute/);
  const bad = await site(app.spending.PUT, "PUT", "/api/account/spending", "alice", { daily_cap_usd: 1000 });
  assert.equal(bad.status, 400);
});
