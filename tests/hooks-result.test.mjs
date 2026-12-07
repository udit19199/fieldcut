import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  entryPoints: { hooksModule: `${root}src/lib/server/hooks.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: `${root}tests/.out`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { runHook } = await import(pathToFileURL(`${root}tests/.out/hooksModule.js`).href);

const hook = { picture: "p", on_screen_text: "o", speech: "s", sound: "s" };
const reply = (structuredContent) => ({
  jsonrpc: "2.0",
  id: 1,
  result: { content: [{ type: "text", text: "{}" }], structuredContent },
});

test("hooks: a valid inconclusive comparison is not a schema error", async () => {
  globalThis.fetch = async () =>
    Response.json(
      reply({
        leaderboard: [
          { index: 1, wins: 1, ties: 0, losses: 0, inconclusive: 1 },
          { index: 2, wins: 0, ties: 0, losses: 1, inconclusive: 1 },
        ],
        comparisons: [
          { a: 1, b: 2, winner: "A", reasoning: "Clearer." },
          { a: 1, b: 2, winner: "inconclusive", reasoning: "Too close." },
        ],
      }),
    );
  const result = await runHook({ tool: "rank_hooks", hooks: [hook, hook] });
  assert.equal(result.ranker, "attentiongrab");
  assert.equal(result.result.comparisons[1].winner, "inconclusive");
});

test("hooks: needs_context is accepted from the writer", async () => {
  globalThis.fetch = async () =>
    Response.json(reply({ status: "needs_context", questions: ["Who is the audience?"] }));
  const result = await runHook({ tool: "write_hooks", brief: "A car", count: 3, language: "english" });
  assert.equal(result.result.status, "needs_context");
  assert.deepEqual(result.result.questions, ["Who is the audience?"]);
});
