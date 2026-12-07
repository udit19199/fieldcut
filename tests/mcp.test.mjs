import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { chromium } from "playwright-core";

import { browserOptions, newContext } from "./browser.mjs";

const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";

const HOOKS = [
  { picture: "Close-up of the bottle", on_screen_text: "SMELLS NEW", speech: "none", sound: "none" },
  { picture: "Driver smiling at the wheel", on_screen_text: "FRESH DRIVE", speech: "none", sound: "none" },
  { picture: "Car on an open road", on_screen_text: "EVERY MILE", speech: "none", sound: "none" },
];

let browser;
let page;
let session;
let rpcId = 0;
let llmCalls = 0;

const sleep = async (ms) => await new Promise((resolve) => setTimeout(resolve, ms));

async function rpc(url, method, params, id = ++rpcId) {
  const res = await fetch(`${BASE}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", ...(id === null ? {} : { id }), method, params }),
  });
  return { status: res.status, body: res.status === 202 ? null : await res.json() };
}

const mcp = () => `/mcp/${session}`;

async function call(name, args = {}, url = mcp()) {
  const { body } = await rpc(url, "tools/call", { name, arguments: args });
  assert.ok(body.result, `${name} returned ${JSON.stringify(body.error)}`);
  return body.result;
}

const text = (result) => result.content.find((block) => block.type === "text").text;

before(async () => {
  browser = await chromium.launch(browserOptions);
  const context = await newContext(browser, BASE, { viewport: { width: 1440, height: 900 } });
  page = await context.newPage();
  await page.route("**/api/hooks", async (route) => {
    const body = route.request().postDataJSON();
    if (body.tool === "write_hooks") {
      await route.fulfill({ json: { ranker: "open-model", result: { status: "drafted", hooks: HOOKS } } });
      return;
    }
    const standing = (index, wins, losses) => ({ index, wins, ties: 0, losses, inconclusive: 0 });
    await route.fulfill({
      json: {
        ranker: "attentiongrab",
        result: {
          leaderboard: [standing(2, 2, 0), standing(1, 1, 1), standing(3, 0, 2)],
          comparisons: [
            { a: 1, b: 2, winner: "B", reasoning: "Hook 2 shows a face in the first second, unlike hook 3." },
            {
              a: 2,
              b: 3,
              winner: "A",
              reasoning:
                "Hook A names the benefit; Hook B and Hook #3 do not, so the hook a viewer sees matters.",
            },
          ],
        },
      },
    });
  });
  await page.route("**/api/llm", async (route) => {
    llmCalls += 1;
    const body = route.request().postDataJSON();
    const answered = body.messages.some((message) => message.role === "tool");
    const tool_calls = answered
      ? [
          {
            id: `f${llmCalls}`,
            type: "function",
            function: {
              name: "finish",
              arguments: JSON.stringify({
                summary: "Moved the best shot first and added a title.",
                picture: "The bottle in close-up",
                on_screen_text: "SMELLS NEW",
                speech: "none",
                sound: "none",
              }),
            },
          },
        ]
      : [
          {
            id: `t${llmCalls}`,
            type: "function",
            function: { name: "add_text", arguments: JSON.stringify({ text: "HOOK", start_s: 0, end_s: 2 }) },
          },
        ];
    await route.fulfill({
      json: {
        model: body.model,
        servedBy: "scripted",
        message: { role: "assistant", content: null, tool_calls },
      },
    });
  });
  await page.goto(`${BASE}/edit?sample=car-fragrance`);
  await page.waitForFunction(
    () => {
      document.querySelector("[data-agent-trigger]")?.click();
      return sessionStorage.getItem("fieldcut.agentLink");
    },
    null,
    { timeout: 60_000, polling: 500 },
  );
  await page.keyboard.press("Escape");
  session = await page.evaluate(() => sessionStorage.getItem("fieldcut.agentLink"));
});

after(async () => {
  await browser?.close();
});

test("command_batch edits, render_frame verifies, undo rolls the batch back", async () => {
  const deadline = Date.now() + 240_000;
  for (;;) {
    const status = (await call("editor_status")).structuredContent;
    if (status?.connected && status.clip && !status.busy) {
      break;
    }
    assert.ok(Date.now() < deadline, `editor never got ready: ${JSON.stringify(status)}`);
    await sleep(2000);
  }
  const original = (await call("sequence_inspect")).structuredContent;
  const batch = await call("command_batch", {
    steps: [
      { tool: "split_at", args: { seconds: 2 } },
      { tool: "add_text", args: { text: "FRESH DRIVE", start_s: 0, end_s: 2 } },
      { tool: "grade", args: { preset: "Golden Dusk" } },
    ],
  });
  assert.ok(!batch.isError, text(batch));
  const done = batch.structuredContent;
  assert.equal(done.completed, 3);
  assert.equal(done.verified, "not_checked");
  assert.equal(done.timeline.video.length, original.timeline.video.length + 1);
  assert.equal(done.timeline.titles.length, 1);
  assert.ok(done.revision > original.revision);

  const frame = await call("render_frame", { seconds: 1 });
  const image = frame.content.find((block) => block.type === "image");
  assert.equal(image.mimeType, "image/jpeg");
  const size = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
    return { width: bitmap.width, height: bitmap.height };
  }, image.data);
  assert.ok(size.width > 0 && size.width <= 960, JSON.stringify(size));
  assert.equal((await call("editor_status")).structuredContent.verified, "frame_checked");

  const undo = await call("undo");
  assert.ok(!undo.isError, text(undo));
  assert.equal(undo.structuredContent.timeline.titles.length, 0);
  assert.equal(undo.structuredContent.timeline.video.length, original.timeline.video.length);
});

test("mcp: discovery works and the relay requires a signed-in tab", async () => {
  const discover = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server/discover", params: {} }),
  });
  const body = await discover.json();
  assert.ok(body.result.supportedVersions.includes("2026-07-28"));

  const anonymous = await fetch(`${BASE}/api/relay/${session}/next?wait=1`);
  assert.equal(anonymous.status, 401);
});
