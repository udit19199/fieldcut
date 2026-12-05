import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "tests", ".out");
const PORT = 8771;
const types = {
  ".html": "text/html",
  ".png": "image/png",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
};
const hostPage = `<!doctype html><html><body style="margin:0"><iframe id="fc" style="width:1280px;height:720px;border:0" src="/filmcraft/index.html?empty&fresh&norecover&nowebcodecs"></iframe><script src="/agent-bundle.js"></script></body></html>`;

const call = (id, name, args) => ({
  id,
  type: "function",
  function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
});

const script = [
  [call("c1", "set_plan", { steps: ["Cut at 3s", "Add a title"] }), call("c2", "split_at", { seconds: 3 })],
  [call("c3", "add_text", "{broken"), call("c4", "trim_clip", { clip: 999999 })],
  [call("c5", "add_text", { text: "FRESH DRIVE", start_s: 0, end_s: 3 })],
  [call("c6", "check_frame", { seconds: 1 })],
  [call("c7", "finish", { summary: "Cut at 3 s and added the title." })],
];

let server;
let browser;
let page;
const requests = [];

before(async () => {
  await build({
    stdin: {
      contents: `export { createEditor } from "./src/lib/filmcraft"; export { runAgent } from "./src/lib/agent";`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    format: "iife",
    globalName: "FC",
    outfile: path.join(outDir, "agent-bundle.js"),
    alias: { "@": path.join(root, "src") },
    logLevel: "silent",
  });
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x").pathname;
    if (url === "/") return res.writeHead(200, { "content-type": "text/html" }).end(hostPage);
    const file =
      url === "/agent-bundle.js"
        ? path.join(outDir, "agent-bundle.js")
        : url.startsWith("/fixtures/")
          ? path.join(root, "tests", url)
          : path.join(root, "public", url);
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));
  browser = await chromium.launch({
    executablePath: "/Applications/Helium.app/Contents/MacOS/Helium",
    headless: true,
    args: ["--enable-unsafe-webgpu"],
  });
  page = await browser.newPage({ viewport: { width: 1300, height: 760 } });
  await page.route("**/api/llm", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const tool_calls = script[requests.length - 1];
    await route.fulfill({
      json: { model: body.model, message: { role: "assistant", content: null, tool_calls } },
    });
  });
  await page.goto(`http://127.0.0.1:${PORT}/`);
});

after(async () => {
  await browser.close();
  server.close();
});

test("the agent loop edits the real editor from scripted model replies", async () => {
  const outcome = await page.evaluate(async () => {
    const editor = await FC.createEditor(document.getElementById("fc"));
    const blob = await (await fetch("/fixtures/web-test.mp4")).blob();
    await editor.load({
      id: "t",
      name: "web-test.mp4",
      blob,
      durationS: 8,
      width: 640,
      height: 360,
      source: "upload",
      createdAt: 0,
    });
    const events = [];
    const result = await FC.runAgent({
      editor,
      instruction: "Cut at 3 seconds and add the title FRESH DRIVE for the first 3 seconds",
      model: "deepseek-v4.1-flash",
      session: "test",
      userKey: "",
      context: "",
      maxTurns: 8,
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
    });
    return { result, events, timeline: await editor.inspect() };
  });

  assert.equal(outcome.result.summary, "Cut at 3 s and added the title.");
  assert.equal(outcome.result.turns, 5);
  assert.equal(outcome.timeline.video.length, 2);
  assert.equal(outcome.timeline.titles[0].text, "FRESH DRIVE");

  assert.deepEqual(outcome.events[0], { type: "plan", items: ["Cut at 3s", "Add a title"] });
  const last = new Map();
  for (const event of outcome.events) if (event.type === "step") last.set(event.step.id, event.step);
  const steps = [...last.values()];
  assert.deepEqual(
    steps.map((step) => [step.tool, step.status]),
    [
      ["split_at", "ok"],
      ["trim_clip", "error"],
      ["add_text", "ok"],
      ["check_frame", "ok"],
    ],
  );
  assert.match(steps[3].frameUrl, /^data:image\/jpeg;base64,/);

  for (const request of requests) {
    const answered = new Set();
    const asked = [];
    for (const message of request.messages) {
      if (message.role === "assistant") for (const c of message.tool_calls ?? []) asked.push(c.id);
      if (message.role === "tool") answered.add(message.tool_call_id);
      if (message.role === "user")
        assert.deepEqual(
          asked.filter((id) => !answered.has(id)),
          [],
        );
    }
  }
  const third = requests[2].messages;
  assert.match(
    third.find((m) => m.tool_call_id === "c3").content,
    /^ERROR: the arguments were not a JSON object/,
  );
  assert.match(third.find((m) => m.tool_call_id === "c4").content, /^ERROR: /);
  const final = requests[4].messages.at(-1);
  assert.equal(final.role, "user");
  assert.equal(final.content[1].type, "image_url");
  assert.ok(requests[0].tools.some((tool) => tool.name === "add_text"));
});
