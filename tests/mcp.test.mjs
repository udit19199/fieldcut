import assert from "node:assert/strict";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { browserOptions } from "./browser.mjs";

const BASE = "http://localhost:3210";
const CLIENT = "fieldcut-test";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const toolsFile = path.join(root, "tests", ".out", "mcp-editor-tools.mjs");

const HOOKS = [
  { picture: "Close-up of the bottle", on_screen_text: "SMELLS NEW", speech: "none", sound: "none" },
  { picture: "Driver smiling at the wheel", on_screen_text: "FRESH DRIVE", speech: "none", sound: "none" },
  { picture: "Car on an open road", on_screen_text: "EVERY MILE", speech: "none", sound: "none" },
];

let browser;
let page;
let session;
let toolSpecs;
let rpcId = 0;
let llmCalls = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function waitJobs(jobs, limitMs) {
  const deadline = Date.now() + limitMs;
  for (;;) {
    const result = await call("jobs_wait", { jobs, timeout_seconds: 15 });
    assert.ok(!result.isError, text(result));
    if (result.structuredContent.all_terminal) return result.structuredContent.jobs;
    assert.ok(Date.now() < deadline, `jobs still running: ${JSON.stringify(result.structuredContent.jobs)}`);
    await sleep(result.structuredContent.poll_after_seconds * 1000);
  }
}

before(async () => {
  await build({
    stdin: {
      contents: `export { toolSpecs } from "./src/lib/filmcraft/tools";`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    outfile: toolsFile,
    logLevel: "silent",
  });
  ({ toolSpecs } = await import(pathToFileURL(toolsFile).href));
  browser = await chromium.launch(browserOptions);
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => localStorage.setItem("fieldcut.falKey", "test"));
  await page.route("**/api/hooks", async (route) => {
    const body = route.request().postDataJSON();
    if (body.tool === "write_hooks") {
      return route.fulfill({ json: { ranker: "open-model", result: { status: "drafted", hooks: HOOKS } } });
    }
    const standing = (index, wins, losses) => ({ index, wins, ties: 0, losses, inconclusive: 0 });
    return route.fulfill({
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
  await page.waitForFunction(() => sessionStorage.getItem("fieldcut.agentLink"), null, { timeout: 60000 });
  session = await page.evaluate(() => sessionStorage.getItem("fieldcut.agentLink"));
});

after(async () => {
  await browser?.close();
});

test("the bare /mcp URL lists tools and tells the agent how to connect", async () => {
  const init = await rpc("/mcp", "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: CLIENT, version: "1" },
  });
  assert.equal(init.body.result.serverInfo.name, "fieldcut");
  const list = await rpc("/mcp", "tools/list", {});
  assert.ok(list.body.result.tools.length > 20);
  const status = await call("editor_status", {}, "/mcp");
  assert.equal(status.isError, true);
  assert.match(text(status), /Open http:\/\/localhost:3210\/edit, click Connect an agent/);
});

test("an unknown session says at once that no editor tab is connected", async () => {
  const stranger = `/mcp/${"x".repeat(43)}`;
  const started = Date.now();
  const edit = await call("edit_split_at", { seconds: 1 }, stranger);
  assert.equal(edit.isError, true);
  assert.match(text(edit), /editor tab for this link is not connected/);
  assert.ok(Date.now() - started < 3000);
  const status = await call("editor_status", {}, stranger);
  assert.equal(status.structuredContent.connected, false);
});

test("initialize negotiates the version and remembers the client name", async () => {
  const init = await rpc(mcp(), "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: CLIENT, version: "1" },
  });
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  assert.ok(init.body.result.capabilities.tools);
  const odd = await rpc(mcp(), "initialize", { protocolVersion: "1999-01-01", clientInfo: { name: CLIENT } });
  assert.equal(odd.body.result.protocolVersion, "2025-11-25");
  const note = await rpc(mcp(), "notifications/initialized", {}, null);
  assert.equal(note.status, 202);
  const ping = await rpc(mcp(), "ping", {});
  assert.deepEqual(ping.body.result, {});
  const missing = await rpc(mcp(), "no/such", {});
  assert.equal(missing.body.error.code, -32601);
});

test("tools/list generates one edit_ tool per editor tool, with annotations", async () => {
  const { body } = await rpc(mcp(), "tools/list", {});
  const tools = body.result.tools;
  const edits = tools.filter((tool) => tool.name.startsWith("edit_"));
  const expected = toolSpecs.filter((spec) => !["get_timeline", "undo"].includes(spec.name));
  assert.deepEqual(
    edits.map((tool) => tool.name),
    expected.map((spec) => `edit_${spec.name}`),
  );
  for (const spec of expected) {
    const tool = edits.find((entry) => entry.name === `edit_${spec.name}`);
    const plain = (properties) =>
      JSON.parse(JSON.stringify(properties, (key, value) => (key === "description" ? undefined : value)));
    assert.deepEqual(plain(tool.inputSchema.properties), {
      ...plain(spec.parameters.properties),
      expected_revision: plain(tool.inputSchema.properties.expected_revision),
    });
    assert.deepEqual(tool.inputSchema.required, spec.parameters.required ?? []);
  }
  for (const tool of tools) {
    for (const hint of ["title", "readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
      assert.ok(hint in tool.annotations, `${tool.name} lacks ${hint}`);
    }
  }
  for (const name of [
    "editor_status",
    "open_editor",
    "sequence_inspect",
    "undo",
    "command_batch",
    "render_frame",
    "export_video",
    "jobs_wait",
    "cut_hooks",
    "apply_hook",
    "models_explore",
    "estimate_cost",
    "list_presets",
    "generate_video",
    "generate_image",
    "media_to_editor",
  ]) {
    assert.ok(
      tools.some((tool) => tool.name === name),
      name,
    );
  }
  const bad = await rpc(mcp(), "tools/call", { name: "edit_split_at", arguments: { secs: 1 } });
  assert.equal(bad.body.error.code, -32602);
  assert.match(bad.body.error.message, /accepted: seconds, expected_revision/);
  const long = await rpc(mcp(), "tools/call", {
    name: "jobs_wait",
    arguments: { jobs: ["x"], timeout_seconds: 600 },
  });
  assert.match(long.body.error.message, /timeout_seconds must be at most 15/);
});

test("no tool description names a tool that is not in the list", async () => {
  const { body } = await rpc(mcp(), "tools/list", {});
  const tools = body.result.tools;
  const listed = new Set(tools.map((tool) => tool.name));
  const known = new Set(
    [...listed, ...toolSpecs.map((spec) => spec.name)].filter((name) => name.includes("_")),
  );
  const descriptions = (value) =>
    value && typeof value === "object"
      ? Object.entries(value).flatMap(([key, inner]) =>
          key === "description" && typeof inner === "string" ? [inner] : descriptions(inner),
        )
      : [];
  const wrong = tools.flatMap((tool) =>
    [tool.description, ...descriptions(tool.inputSchema)].flatMap((text) =>
      (text.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [])
        .filter((name) => known.has(name) && !listed.has(name))
        .map((name) => `${tool.name}: ${name}`),
    ),
  );
  assert.deepEqual(wrong, []);
  const trim = tools.find((tool) => tool.name === "edit_trim_clip");
  assert.match(trim.description, /sequence_inspect/);
  assert.match(trim.inputSchema.properties.clip.description, /sequence_inspect/);
});

test("editor_status reports the connected tab once the sample is open", async () => {
  const deadline = Date.now() + 240000;
  let status;
  for (;;) {
    status = (await call("editor_status")).structuredContent;
    if (status?.connected && status.clip && !status.busy) break;
    assert.ok(Date.now() < deadline, `editor never got ready: ${JSON.stringify(status)}`);
    await sleep(2000);
  }
  assert.equal(status.clip, "car-fragrance.mp4");
  assert.ok(status.duration_s > 5);
  assert.equal(typeof status.revision, "number");
});

let original;

test("sequence_inspect returns the timeline and a summary", async () => {
  const result = await call("sequence_inspect");
  original = result.structuredContent;
  assert.ok(original.timeline.video.length >= 1);
  assert.match(original.summary, /^Timeline /);
});

test("command_batch edits, render_frame verifies, undo rolls the batch back", async () => {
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

test("a failing edit returns isError with the engine's message, and a failed batch changes nothing", async () => {
  const failed = await call("edit_split_at", { seconds: 9999 });
  assert.equal(failed.isError, true);
  assert.match(text(failed), /no clip spans 9999s/);
  const unknown = await call("edit_delete_clip", { clip: 99999 });
  assert.equal(unknown.isError, true);
  assert.match(text(unknown), /call sequence_inspect to see the valid ids/);

  const batch = await call("command_batch", {
    steps: [
      { tool: "add_text", args: { text: "GONE", start_s: 0, end_s: 1 } },
      { tool: "split_at", args: { seconds: 9999 } },
    ],
  });
  assert.equal(batch.isError, true);
  assert.match(text(batch), /Step 2 \(split_at\) failed: no clip spans .*rolled back/);
  const after = (await call("sequence_inspect")).structuredContent;
  assert.equal(after.timeline.titles.length, 0);
});

test("expected_revision guards against edits on a changed timeline", async () => {
  const { revision } = (await call("editor_status")).structuredContent;
  const stale = await call("edit_add_text", {
    text: "OLD",
    start_s: 0,
    end_s: 1,
    expected_revision: revision - 1,
  });
  assert.equal(stale.isError, true);
  assert.match(text(stale), /^conflict: the timeline is at revision/);
  const fresh = await call("edit_add_text", {
    text: "NEW",
    start_s: 0,
    end_s: 1,
    expected_revision: revision,
  });
  assert.ok(!fresh.isError, text(fresh));
  assert.equal(fresh.structuredContent.revision, revision + 1);
  assert.equal(fresh.structuredContent.verified, "not_checked");
});

test("export_video runs in the tab and jobs_wait reports the finished MP4", async () => {
  const started = await call("export_video", { start_s: 0, end_s: 2 });
  assert.ok(!started.isError, text(started));
  const [job] = await waitJobs([started.structuredContent.job_id], 300000);
  assert.equal(job.status, "completed", JSON.stringify(job));
  assert.ok(job.result.size_bytes > 10000);
  assert.equal(job.result.duration_s, 2);
});

test("cut_hooks runs the Hook Lab and apply_hook keeps an opening", async () => {
  const started = await call("cut_hooks");
  assert.ok(!started.isError, text(started));
  const [job] = await waitJobs([started.structuredContent.job_id], 600000);
  assert.equal(job.status, "completed", JSON.stringify(job));
  assert.equal(job.result.openings.length, 3);
  assert.equal(job.result.ranked_by, "attentiongrab");
  const best = job.result.openings.find((opening) => opening.rank === 1);
  assert.equal(best.id, "hook-2");
  assert.deepEqual(best.standing, { wins: 2, ties: 0, losses: 0, inconclusive: 0 });
  for (const field of ["picture", "on_screen_text", "speech", "sound"])
    assert.equal(typeof best[field], "string");
  assert.match(
    job.result.rationale,
    /Opening B shows a face in the first second, unlike Opening C\. Opening B names the benefit; Opening C and Opening C do not, so the hook a viewer sees matters\./,
  );
  const applied = await call("apply_hook", { id: "hook-2" });
  assert.ok(!applied.isError, text(applied));
  assert.ok(applied.structuredContent.timeline.titles.some((title) => title.text === "HOOK"));
});

test("every outside call shows in the Chat list as a step row with the client name", async () => {
  await page.getByRole("tab", { name: "Chat" }).click();
  const { rows, frames } = await page.evaluate(async () => {
    const log = document.querySelector("[role='log']");
    const seen = new Set();
    let frames = 0;
    for (let top = 0; top <= log.scrollHeight; top += Math.max(100, log.clientHeight / 2)) {
      log.scrollTop = top;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      for (const row of log.querySelectorAll(".card")) {
        const titles = [...row.querySelectorAll("[title]")].map((element) => element.title);
        seen.add([row.textContent, ...titles].join(" "));
      }
      frames = Math.max(
        frames,
        [...log.querySelectorAll("button")].filter((b) => b.textContent === "Open the checked frame").length,
      );
    }
    return { rows: [...seen].filter((t) => t.includes("via MCP")), frames };
  });
  assert.ok(rows.length >= 10, `only ${rows.length} rows`);
  assert.ok(rows.every((row) => row.includes(`${"fieldcut-test"} via MCP`)));
  for (const tool of [
    "editor_status",
    "sequence_inspect",
    "command_batch",
    "render_frame",
    "undo",
    "edit_split_at",
    "export_video",
    "jobs_wait",
    "cut_hooks",
    "apply_hook",
  ]) {
    assert.ok(
      rows.some((row) => row.includes(tool)),
      `no row for ${tool}`,
    );
  }
  assert.ok(frames >= 1);
  await page.getByRole("button", { name: "Connect an agent" }).click();
  const panel = page.locator("[data-connect-agent]");
  await panel.waitFor({ state: "visible" });
  assert.match(
    await panel.textContent(),
    new RegExp(`claude mcp add --transport http fieldcut ${BASE}/mcp/${session}`),
  );
  assert.match(await panel.locator("[data-link-state]").textContent(), /fieldcut-test connected/);
});

test("generation goes through the tab's fal key and lands in the editor", async () => {
  await page.evaluate(() => localStorage.removeItem("fieldcut.falKey"));
  const nokey = await call("generate_video", {
    model: "pixverse-v6-t2v",
    prompt: "a perfume bottle on a dashboard",
    duration_s: 5,
    aspect_ratio: "16:9",
    resolution: "540p",
  });
  assert.equal(nokey.isError, true);
  assert.match(text(nokey), /No fal.ai key is saved in this browser.*Create page/);
  await page.evaluate(() => localStorage.setItem("fieldcut.falKey", "test"));

  const cost = await call("estimate_cost", { model: "pixverse-v6-t2v", duration_s: 5, resolution: "540p" });
  assert.equal(cost.structuredContent.usd, 0.175);
  const presets = await call("list_presets", { catalog: "camera_moves" });
  assert.ok(presets.structuredContent.presets.some((preset) => preset.id === "dolly-in"));
  const models = await call("models_explore", { type: "video" });
  assert.ok(models.structuredContent.models.every((model) => model.kind === "text-to-video"));

  const started = await call("generate_video", {
    model: "pixverse-v6-t2v",
    prompt: "a perfume bottle on a dashboard",
    duration_s: 5,
    aspect_ratio: "16:9",
    resolution: "540p",
    preset_id: "dolly-in",
  });
  assert.ok(!started.isError, text(started));
  const [job] = await waitJobs([started.structuredContent.job_id], 120000);
  assert.equal(job.status, "completed", JSON.stringify(job));
  assert.match(job.url, /^http:\/\/127\.0\.0\.1:8790\/media\//);
  const loaded = await call("media_to_editor", { job_id: job.job_id });
  assert.ok(!loaded.isError, text(loaded));
  assert.ok(loaded.structuredContent.timeline.durationS > 0);
  assert.match((await call("editor_status")).structuredContent.clip, /^generation-/);
});
