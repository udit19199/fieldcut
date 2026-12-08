import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  entryPoints: { relay: `${root}src/lib/server/relay.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { relay, RelayForeignError, RelayLimitError } = await import(
  pathToFileURL(`${root}tests/.out/relay.js`).href
);

const token = (n) => `${n}`.padEnd(32, "a");

test("relay: hello and resolve never create a session", () => {
  const unknown = token("hello");
  relay.hello(unknown, "agent");
  assert.equal(relay.connected(unknown), false);
  relay.resolve(unknown, "command", { ok: false, error: "nope" }, "agent");
  assert.equal(relay.connected(unknown), false);
});

test("relay: a call without a polling tab fails instead of queueing", async () => {
  const outcome = await relay.call(
    token("call"),
    { tool: "editor_status", args: {}, id: "1", client: "agent" },
    100,
    new AbortController().signal,
  );
  assert.equal(outcome.ok, false);
});

test("relay: abort ends a long poll without a command", async () => {
  const abort = new AbortController();
  const pending = relay.next(token("poll"), "user", 30_000, abort.signal);
  abort.abort();
  assert.deepEqual(await pending, { command: null, client: null });
});

test("relay: an account is capped at eight open links", async () => {
  const controllers = Array.from({ length: 8 }, () => new AbortController());
  const polls = controllers.map((controller, index) =>
    relay.next(token(`own-${index}`), "owner", 30_000, controller.signal),
  );
  await assert.rejects(
    relay.next(token("own-8"), "owner", 30_000, new AbortController().signal),
    RelayLimitError,
  );
  for (const controller of controllers) {
    controller.abort();
  }
  await Promise.allSettled(polls);
});

test("relay: a link belongs to the account that first polled it", async () => {
  const session = token("owned");
  await relay.next(session, "owner", 1, new AbortController().signal);
  await assert.rejects(relay.next(session, "other", 1, new AbortController().signal), RelayForeignError);
  assert.deepEqual(await relay.next(session, "owner", 1, new AbortController().signal), {
    command: null,
    client: null,
  });
});
