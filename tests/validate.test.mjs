import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}tests/.out`;

await build({
  entryPoints: { validate: `${root}src/lib/server/validate.ts` },
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: out,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { checkLlmRequest, checkFalSubmit, checkRegenerate, checkHookRequest, checkRelayResult } = await import(
  pathToFileURL(`${out}/validate.js`).href
);

const problem = (run) => {
  try {
    run();
    return null;
  } catch (error) {
    return error;
  }
};

const IMAGE = "data:image/png;base64,iVBORw0KGgo=";
const llm = (extra = {}) => ({
  model: "deepseek-v4.1-flash",
  session: "s1",
  tools: [],
  messages: [{ role: "user", content: "Hi" }],
  ...extra,
});
const generation = (extra = {}) => ({
  modelId: "wan-3-t2v",
  input: { prompt: "A car", durationS: 5, aspect: "16:9", resolution: "720p" },
  ...extra,
});
const hook = { picture: "p", on_screen_text: "o", speech: "s", sound: "s" };

test("llm: accepts the editor shape and rejects bad messages", () => {
  assert.equal(
    problem(() => checkLlmRequest(llm())),
    null,
  );
  assert.equal(problem(() => checkLlmRequest(llm({ messages: [null] })))?.status, 400);
  assert.equal(problem(() => checkLlmRequest(llm({ session: "a\nb" })))?.status, 400);
  assert.equal(problem(() => checkLlmRequest(llm({ tools: "none" })))?.status, 400);
  assert.equal(problem(() => checkLlmRequest(llm({ extra: true })))?.status, 400);
});

test("fal: accepts model constraints and rejects unsupported values", () => {
  assert.equal(
    problem(() => checkFalSubmit(generation())),
    null,
  );
  assert.equal(
    problem(() =>
      checkFalSubmit(
        generation({ input: { prompt: "x", durationS: 99, aspect: "16:9", resolution: "720p" } }),
      ),
    )?.status,
    400,
  );
  assert.equal(
    problem(() =>
      checkFalSubmit(
        generation({ input: { prompt: "x", durationS: 5, aspect: "nope", resolution: "720p" } }),
      ),
    )?.status,
    400,
  );
  assert.equal(problem(() => checkFalSubmit(generation({ modelId: "wan-3-i2v" })))?.status, 400);
  assert.equal(
    problem(() =>
      checkFalSubmit(
        generation({
          input: { prompt: "x", durationS: 0, aspect: "1:1", resolution: "1MP" },
          modelId: "flux-2-t2i",
        }),
      ),
    ),
    null,
  );
});

test("regenerate: requires a reference image", () => {
  const body = {
    originalPrompt: "A car",
    editSummary: "Open on the wince",
    durationS: 5,
    aspect: "9:16",
    resolution: "720p",
  };
  assert.equal(problem(() => checkRegenerate(body))?.status, 400);
  assert.equal(
    problem(() => checkRegenerate({ ...body, referenceImage: IMAGE })),
    null,
  );
  assert.equal(
    problem(() =>
      checkRegenerate({
        ...body,
        referenceImage: IMAGE,
        originalPrompt: "a".repeat(4000),
        editSummary: "b".repeat(4000),
      }),
    )?.status,
    400,
  );
});

test("hooks: accepts each tool and rejects bad counts and shapes", () => {
  assert.equal(
    problem(() => checkHookRequest({ tool: "write_hooks", brief: "A car", count: 3, language: "english" })),
    null,
  );
  assert.equal(
    problem(() => checkHookRequest({ tool: "write_hooks", brief: "A car", count: 4, language: "english" }))
      ?.status,
    400,
  );
  assert.equal(
    problem(() => checkHookRequest({ tool: "rank_hooks", hooks: [hook, hook] })),
    null,
  );
  assert.equal(
    problem(() => checkHookRequest({ tool: "rank_hooks", hooks: [hook, hook], context: "" })),
    null,
  );
  assert.equal(
    problem(() => checkHookRequest({ tool: "rank_hooks", hooks: [{ picture: "p" }, hook] }))?.status,
    400,
  );
  assert.equal(
    problem(() =>
      checkHookRequest({
        tool: "rank_openings",
        openings: [
          { id: "hook-1", hook },
          { id: "hook-2", hook },
        ],
      }),
    ),
    null,
  );
});

test("relay: accepts only typed outcomes", () => {
  assert.equal(
    problem(() => checkRelayResult({ id: "cmd", outcome: { ok: true, result: { revision: 1 } } })),
    null,
  );
  assert.equal(
    problem(() =>
      checkRelayResult({
        id: "cmd",
        outcome: { ok: true, result: {}, image: { data: "abc", mimeType: "image/jpeg" } },
      }),
    ),
    null,
  );
  assert.equal(
    problem(() => checkRelayResult({ id: "cmd", outcome: { ok: false, error: "nope" } })),
    null,
  );
  assert.equal(problem(() => checkRelayResult({ id: "cmd", outcome: { ok: true } }))?.status, 400);
  assert.equal(problem(() => checkRelayResult({ id: "cmd", outcome: { ok: false } }))?.status, 400);
});
