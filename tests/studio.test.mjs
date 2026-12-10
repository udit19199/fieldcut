import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, describe, it } from "node:test";
import { build } from "esbuild";
import { startFakeFal } from "../scripts/fake-fal.mjs";
import { browserOptions } from "./browser.mjs";
import { bundle } from "./bundle.mjs";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "tests", ".out");
const PORTS = { fal: 8792, llm: 8793, page: 8794, mcp: 8795 };
const PLAN = {
  title: "Morning light",
  voiceover: "Every morning the light finds a new way in. Catch it before it is gone.",
  hook: {
    picture: "sunrise over a quiet city",
    caption: "Catch the light",
    seconds: 2,
    motion: "slow push in",
  },
  shots: [
    { picture: "light through a window onto a desk", caption: "It finds a way in", seconds: 1.5 },
    { picture: "a cup of coffee in warm light", caption: "Before it is gone", seconds: 1.5 },
  ],
};
const hostPage = `<!doctype html><html><body style="margin:0"><iframe id="fc" style="width:1280px;height:720px;border:0" src="/filmcraft/index.html?empty&fresh&norecover&nowebcodecs&host=parent"></iframe><script src="/bundle.js"></script><script>FS.startStudio(document.getElementById("fc"));</script></body></html>`;
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };

const dataDir = fs.mkdtempSync(path.join(tmpdir(), "fieldcut-studio-"));
Object.assign(process.env, {
  DATA_DIR: dataDir,
  RATE_LIMIT_DB_PATH: path.join(dataDir, "rate.db"),
  FAL_BASE_URL: `http://127.0.0.1:${PORTS.fal}`,
  OPENCODE_BASE_URL: `http://127.0.0.1:${PORTS.llm}`,
  OPENCODE_API_KEY: "fake-opencode-key",
  FIELDCUT_KEYS: `k1:${Buffer.alloc(32, 3).toString("base64")}`,
  STUDIO_URL: `http://127.0.0.1:${PORTS.page}/`,
  BROWSER_PATH: browserOptions.executablePath,
  BETTER_AUTH_URL: `http://127.0.0.1:${PORTS.mcp}`,
  BETTER_AUTH_SECRET: "fieldcut-studio-test-secret-0123456789abcdef",
});

const servers = [];
let fal;
let handleMcp;
let getMedia;
let account;
const SCOPES = new Set(["fieldcut:read", "fieldcut:edit", "fieldcut:spend"]);
const AGENTS = {
  mcp: { agent: { userId: "studio-user", scopes: SCOPES, client: "Studio test" } },
  other: { agent: { userId: "other-user", scopes: SCOPES, client: "Other test" } },
};
let studioPure;
let llmCalls = 0;

const listen = async (port, handler) =>
  await new Promise((resolve) => {
    const server = http.createServer(handler).listen(port, "127.0.0.1", () => {
      servers.push(server);
      resolve(server);
    });
  });

const body = async (req) => Buffer.concat(await req.toArray());

const send = async (res, response) => {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
};

const MCP = `http://127.0.0.1:${PORTS.mcp}/mcp`;
const OTHER = `http://127.0.0.1:${PORTS.mcp}/other`;
const CAMERA = "dolly-in";

const call = async (url, name, args = {}, headers = {}) => {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  assert.equal(res.status, 200);
  const { result } = await res.json();
  return result;
};

const ok = async (url, name, args, headers) => {
  const result = await call(url, name, args, headers);
  assert.ok(!result.isError, `${name} ${JSON.stringify(args)} -> ${JSON.stringify(result.content)}`);
  return result;
};

const settle = async (project, job) => {
  for (;;) {
    const { structuredContent } = await ok(MCP, "jobs_wait", { project, jobs: [job] });
    if (structuredContent.all_terminal) {
      return structuredContent.jobs[0];
    }
  }
};

const waitJob = async (project, job) => {
  const view = await settle(project, job);
  assert.equal(view.status, "completed", JSON.stringify(view));
  return view.result;
};

const download = async (url, name) => {
  const res = await fetch(url);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "video/mp4");
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
};

const probe = (file) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], {
    encoding: "utf-8",
  });
  assert.equal(r.status, 0, r.stderr);
  const info = JSON.parse(r.stdout);
  return {
    video: info.streams.find((s) => s.codec_type === "video"),
    audio: info.streams.find((s) => s.codec_type === "audio"),
    seconds: Number(info.format.duration),
  };
};

const md5 = (file) => createHash("md5").update(fs.readFileSync(file)).digest("hex");

before(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  ({ handleMcp } = await bundle("studio-server", path.join(root, "src/lib/server/mcp-endpoint.ts"), {
    external: ["playwright-core"],
  }));
  ({ GET: getMedia } = await bundle("media-route", path.join(root, "src/app/api/media/[media]/route.ts"), {
    external: ["playwright-core"],
  }));
  account = await bundle("studio-account", [
    'export { saveKey } from "./src/lib/server/vault";',
    'export { setCap } from "./src/lib/server/spend";',
  ]);
  studioPure = await bundle("studio-pure", [
    'export { fitShots } from "./src/lib/filmcraft/story";',
    'export { parsePlan } from "./src/lib/server/story";',
  ]);
  await build({
    entryPoints: [path.join(root, "src/lib/studio-host.ts")],
    bundle: true,
    format: "iife",
    globalName: "FS",
    target: "es2022",
    outfile: path.join(outDir, "studio-host.js"),
    logLevel: "silent",
  });
  fal = await startFakeFal({ port: PORTS.fal });
  servers.push(fal);
  await listen(PORTS.llm, async (req, res) => {
    llmCalls++;
    const asked = (await body(req)).includes("fake-fail");
    const plan = asked ? { ...PLAN, voiceover: "fake-fail" } : PLAN;
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        id: "fake",
        object: "chat.completion",
        created: 0,
        model: "deepseek-v4.1-flash",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: `\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`` },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );
  });
  await listen(PORTS.page, (req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (url === "/") {
      res.writeHead(200, { "content-type": "text/html" }).end(hostPage);
      return;
    }
    const file = url === "/bundle.js" ? path.join(outDir, "studio-host.js") : path.join(root, "public", url);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await listen(PORTS.mcp, async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORTS.mcp}`);
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: req.method === "POST" ? await body(req) : undefined,
    });
    const [area, kind, id] = url.pathname.split("/").filter(Boolean);
    if (area === "api" && kind === "media") {
      await send(res, await getMedia(request, { params: Promise.resolve({ media: id }) }));
      return;
    }
    await send(res, await handleMcp(request, AGENTS[area]));
  });
});

after(async () => {
  await Promise.all(
    servers.map(
      (server) =>
        new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        }),
    ),
  );
});

describe("plan and timing", () => {
  it("parses a fenced plan and rejects a plan without a hook", async () => {
    const { parsePlan, fitShots } = studioPure;
    assert.deepEqual(parsePlan(`Here:\n\`\`\`json\n${JSON.stringify(PLAN)}\n\`\`\``), PLAN);
    assert.throws(() => parsePlan(JSON.stringify({ ...PLAN, hook: undefined })), /unusable plan/);
    assert.throws(() => parsePlan("no json here"), /unusable plan/);
    const fit = fitShots(
      [
        { seconds: 3, limitS: 2 },
        { seconds: 3, limitS: Number.POSITIVE_INFINITY },
        { seconds: 4, limitS: Number.POSITIVE_INFINITY },
      ],
      10.5,
    );
    assert.deepEqual(
      fit.map((shot) => shot.lengthS),
      [2, 3.6333333333333333, 4.866666666666666],
    );
    assert.equal(Math.round(fit.reduce((sum, shot) => sum + shot.lengthS, 0) * 30), 315);
  });
});

describe("headless studio, as an agent drives it", () => {
  it("creates a video from an idea with no tab, then edits and re-exports it", {
    timeout: 900_000,
  }, async () => {
    const unset = await call(MCP, "create_video", { idea: "morning light" });
    assert.equal(unset.isError, true);
    assert.match(unset.content[0].text, /Add your fal\.ai key in Fieldcut settings/);
    account.saveKey("studio-user", "fal", "fake-fal-key");
    account.setCap("studio-user", 0.55);

    const created = await ok(MCP, "create_video", { idea: "A post about catching morning light" });
    const { project, job_id } = created.structuredContent;
    assert.match(project, /^[A-Za-z0-9_-]{43}$/);

    const foreign = await call(OTHER, "sequence_inspect", { project });
    assert.equal(foreign.isError, true);
    assert.match(foreign.content[0].text, /No project with that id on this account/);

    const early = await call(MCP, "edit_grade", { project, saturation: 0 });
    assert.equal(early.isError, true);
    assert.match(early.content[0].text, /busy/);

    const made = await waitJob(project, job_id);
    console.log(`create_video result: ${JSON.stringify(made)}`);
    assert.deepEqual([...fal.endpoints].sort(), [
      "fal-ai/flux/schnell",
      "fal-ai/flux/schnell",
      "fal-ai/flux/schnell",
      "fal-ai/kokoro/american-english",
      "pixverse/v6/image-to-video",
    ]);
    const expectedCost = 3 * 0.003 + 5 * 0.035 + (PLAN.voiceover.length / 1000) * 0.02;
    assert.equal(made.fal_cost_usd, Math.round(expectedCost * 10_000) / 10_000);
    assert.ok(made.fal_cost_usd < 0.5);
    assert.equal(made.title, PLAN.title);
    assert.deepEqual(
      made.shots.map((shot) => shot.caption),
      [PLAN.hook.caption, ...PLAN.shots.map((shot) => shot.caption)],
    );

    const first = await download(made.video_url, "studio-created.mp4");
    const created1 = probe(first);
    assert.equal(created1.video.codec_name, "h264");
    assert.equal(created1.audio.codec_name, "aac");
    assert.equal(created1.video.width, 720);
    assert.equal(created1.video.height, 1280);
    assert.ok(Math.abs(created1.seconds - 4.5) < 0.2, `duration ${created1.seconds}`);

    const status = await ok(MCP, "editor_status", { project });
    assert.equal(status.structuredContent.connected, true);
    assert.equal(status.structuredContent.clip, PLAN.title);

    const inspected = await ok(MCP, "sequence_inspect", { project });
    const { timeline, revision } = inspected.structuredContent;
    assert.equal(timeline.video.length, 3);
    assert.equal(timeline.titles.length, 3);
    assert.equal(timeline.audio.length, 1);
    assert.equal(timeline.effects.filter((effect) => effect.zoomAnimated).length, 2);

    const stale = await call(MCP, "edit_grade", { project, saturation: 0, expected_revision: revision + 5 });
    assert.equal(stale.isError, true);
    assert.match(stale.content[0].text, /conflict/);

    const graded = await ok(MCP, "edit_grade", { project, saturation: 0, expected_revision: revision });
    assert.equal(graded.structuredContent.revision, revision + 1);
    const titled = await ok(MCP, "edit_add_text", {
      project,
      text: "Made by an agent",
      start_s: 0,
      end_s: 1.5,
      position: "top",
    });
    assert.equal(titled.structuredContent.timeline.titles.length, 4);

    const frame = await ok(MCP, "render_frame", { project, seconds: 1 });
    assert.equal(frame.content[0].type, "image");
    assert.equal(frame.content[0].mimeType, "image/jpeg");

    const exported = await ok(MCP, "export_video", { project });
    const again = await waitJob(project, exported.structuredContent.job_id);
    assert.notEqual(again.video_url, made.video_url);
    assert.notEqual(new URL(again.video_url).pathname.split("/")[3], project);
    const second = await download(again.video_url, "studio-edited.mp4");
    assert.equal(md5(await download(made.video_url, "studio-created-again.mp4")), md5(first));
    const edited = probe(second);
    assert.equal(edited.video.width, 720);
    assert.ok(Math.abs(edited.seconds - created1.seconds) < 0.1);
    assert.notEqual(md5(second), md5(first));
    console.log(`exported ${first} and ${second}`);
  });

  it("reports a fal.ai failure as a failed job in plain words, and unknown videos as 404", async () => {
    const created = await ok(MCP, "create_video", { idea: "fake-fail" });
    const { project, job_id } = created.structuredContent;
    const view = await settle(project, job_id);
    assert.equal(view.status, "failed");
    assert.match(view.error, /fal\.ai fal-ai\/kokoro\/american-english failed: fake failure/);
    const missing = await fetch(`http://127.0.0.1:${PORTS.mcp}/api/media/${"x".repeat(43)}`);
    assert.equal(missing.status, 404);
    const traversal = await fetch(`http://127.0.0.1:${PORTS.mcp}/api/media/..%2F..%2Frate.db`);
    assert.equal(traversal.status, 404);
  });

  it("records every video in the ledger and refuses one the daily cap cannot cover", async () => {
    const { structuredContent } = await ok(MCP, "spend_ledger", {});
    assert.deepEqual(
      structuredContent.entries.map((entry) => [entry.kind, entry.status]),
      [
        ["create_video", "settled"],
        ["create_video", "settled"],
      ],
    );
    assert.ok(structuredContent.total_usd > 0.3 && structuredContent.total_usd < 0.55);
    const refused = await call(MCP, "create_video", { idea: "one more morning" });
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /would pass your daily spend cap of \$0\.55/);
  });

  it("drives the whole app: generate, library, project from media, edits, history, reopen by replay", {
    timeout: 900_000,
  }, async () => {
    account.setCap("studio-user", 5);
    const { structuredContent: models } = await ok(MCP, "list_models");
    assert.ok(models.models.some((model) => model.id === "pixverse-v6-t2v" && model.max_price_usd > 0));

    const started = await ok(MCP, "generate_media", {
      model: "pixverse-v6-t2v",
      prompt: "A red car on a mountain road",
      duration_s: 5,
      aspect: "9:16",
      resolution: "540p",
      camera: CAMERA,
    });
    let generated;
    for (;;) {
      const { structuredContent } = await ok(MCP, "jobs_wait", { jobs: [started.structuredContent.job_id] });
      if (structuredContent.all_terminal) {
        [generated] = structuredContent.jobs;
        break;
      }
    }
    assert.equal(generated.status, "completed", JSON.stringify(generated));
    const [clip] = generated.result.media;
    const listed = await ok(MCP, "list_media", { kind: "video" });
    assert.ok(
      listed.structuredContent.media.some(
        (item) => item.id === clip.media && item.model === "pixverse-v6-t2v",
      ),
    );
    const downloaded = await fetch(clip.url);
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.headers.get("content-type"), "video/mp4");
    assert.equal(downloaded.headers.get("x-content-type-options"), "nosniff");
    assert.match(downloaded.headers.get("content-security-policy"), /sandbox/);
    const foreignMedia = await call(OTHER, "get_media", { media: clip.media });
    assert.equal(foreignMedia.isError, true);

    const imported = await ok(MCP, "import_media", { url: `http://127.0.0.1:${PORTS.fal}/media/still` });
    assert.equal(imported.structuredContent.kind, "image");
    const svg = await call(MCP, "import_media", { url: `http://127.0.0.1:${PORTS.fal}/media/vector` });
    assert.equal(svg.isError, true);
    assert.match(svg.content[0].text, /not a supported media file/);
    const refused = await call(MCP, "import_media", { url: "https://169.254.169.254/latest/meta-data" });
    assert.equal(refused.isError, true);
    await ok(MCP, "delete_media", { media: imported.structuredContent.id });

    const opened = await ok(MCP, "create_project", { media: clip.media, name: "Car" });
    const { project, job_id, watch_url } = opened.structuredContent;
    assert.match(watch_url, /\/projects\/[A-Za-z0-9_-]{43}$/);
    const ready = await waitJob(project, job_id);
    assert.equal(ready.title, "Car");
    const inspected = await ok(MCP, "sequence_inspect", { project });
    await ok(MCP, "edit_grade", {
      project,
      saturation: 0,
      expected_revision: inspected.structuredContent.revision,
    });
    const titled = await ok(MCP, "edit_add_text", {
      project,
      text: "Replayed",
      start_s: 0,
      end_s: 1,
      position: "top",
    });
    const frame = await ok(MCP, "render_frame", { project, seconds: 0.5 });
    assert.equal(frame.content[0].type, "image");

    const history = await ok(MCP, "project_history", { project });
    assert.deepEqual(
      history.structuredContent.events.map((event) => event.tool),
      ["edit_grade", "edit_add_text", "render_frame"],
    );
    assert.deepEqual(
      history.structuredContent.events.map((event) => event.summary),
      ["Graded saturation 0", 'Added title "Replayed", top, 0–1 s', "Checked the frame at 0:00"],
    );
    assert.equal(history.structuredContent.events[0].actor, "Studio test");
    const projects = await ok(MCP, "list_projects");
    assert.ok(projects.structuredContent.projects.some((entry) => entry.id === project && entry.open));
    assert.equal((await call(OTHER, "project_history", { project })).isError, true);

    await globalThis.studioStore.close(project);
    const closed = await call(MCP, "sequence_inspect", { project });
    assert.equal(closed.isError, true);
    const reopenJob = closed.content[0].text.match(/job (\S+)\)/)[1];
    const reopened = await waitJob(project, reopenJob);
    assert.equal(reopened.replayed_steps, 2);
    const after = await ok(MCP, "sequence_inspect", { project });
    assert.deepEqual(
      after.structuredContent.timeline.titles.map((title) => title.text),
      titled.structuredContent.timeline.titles.map((title) => title.text),
    );

    await ok(MCP, "rename_project", { project, name: "Car, renamed" });
    const exported = await ok(MCP, "export_video", { project });
    const video = await waitJob(project, exported.structuredContent.job_id);
    const got = await ok(MCP, "get_project", { project });
    assert.equal(got.structuredContent.name, "Car, renamed");
    assert.deepEqual(
      got.structuredContent.exports.map((entry) => entry.video_url),
      [video.video_url],
    );
    const library = await ok(MCP, "list_media", { kind: "video" });
    assert.ok(
      library.structuredContent.media.some((row) => row.url === video.video_url && row.origin === "export"),
    );
    await ok(MCP, "delete_project", { project });
    assert.equal((await call(MCP, "get_project", { project })).isError, true);
    assert.equal((await fetch(video.video_url)).status, 404);
    assert.equal(fs.existsSync(path.join(dataDir, "frames", `${project}.jpg`)), false);
  });

  it("runs the editor browser sandboxed and without the server's environment", () => {
    const parentOf = (pid) =>
      Number(fs.readFileSync(`/proc/${pid}/stat`, "utf-8").split(") ")[1].split(" ")[1]);
    const descends = (pid) => {
      for (let at = pid; at > 1; at = parentOf(at)) {
        if (at === process.pid) {
          return true;
        }
      }
      return false;
    };
    const browsers = fs
      .readdirSync("/proc")
      .filter((pid) => /^\d+$/.test(pid) && Number(pid) !== process.pid)
      .flatMap((pid) => {
        try {
          return descends(Number(pid))
            ? [
                {
                  cmd: fs.readFileSync(`/proc/${pid}/cmdline`, "utf-8"),
                  env: fs.readFileSync(`/proc/${pid}/environ`, "utf-8"),
                },
              ]
            : [];
        } catch {
          return [];
        }
      })
      .filter(({ cmd }) => /--user-data-dir|--type=/.test(cmd));
    assert.ok(browsers.length > 0);
    for (const { cmd, env } of browsers) {
      assert.ok(!cmd.includes("--no-sandbox"), cmd);
      assert.ok(!env.includes("FIELDCUT_KEYS") && !env.includes("OPENCODE_API_KEY"), cmd);
    }
  });

  it("counts the story planner against the site's free model budget", async () => {
    account.saveKey("other-user", "fal", "fake-fal-key");
    account.setCap("other-user", 5);
    const rate = new DatabaseSync(path.join(dataDir, "rate.db"));
    const day = new Date().toISOString().slice(0, 10);
    rate
      .prepare("INSERT OR REPLACE INTO daily (bucket, id, day, used) VALUES ('llm', 'site', ?, 3000)")
      .run(day);
    const before = llmCalls;
    const refused = await call(OTHER, "create_video", { idea: "an idea on a spent budget" });
    rate.prepare("DELETE FROM daily WHERE bucket = 'llm' AND id = 'site'").run();
    rate.close();
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /free model budget for today is used up/);
    assert.equal(llmCalls, before);
  });

  it("follows the director recipe: takes, a pick, a one-undo edit request, a frame check, export and the ledger", {
    timeout: 900_000,
  }, async () => {
    const skill = fs.readFileSync(
      path.join(root, "plugins/fieldcut/skills/fieldcut-director/SKILL.md"),
      "utf-8",
    );
    const { result: listed } = await (
      await fetch(MCP, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
    ).json();
    const names = new Set(listed.tools.map((tool) => tool.name));
    const schemas = Object.fromEntries(listed.tools.map((tool) => [tool.name, tool.inputSchema.properties]));
    const fits = (tool, args) => {
      for (const [key, value] of Object.entries(args)) {
        const prop = schemas[tool][key];
        assert.ok(prop, `${tool}.${key}`);
        assert.ok(!prop.enum || prop.enum.includes(value), `${tool}.${key}=${value}`);
        assert.ok(!(value < prop.minimum || value > prop.maximum), `${tool}.${key}=${value}`);
      }
    };
    const steps = [
      "grade",
      "set_speed",
      "zoom",
      "fade",
      "add_text",
      "trim_clip",
      "delete_clip",
      "set_aspect",
      "set_volume",
    ];
    const cited = [
      "account_status",
      "list_models",
      "create_video",
      "generate_media",
      "jobs_wait",
      "create_project",
      "cut_hooks",
      "apply_hook",
      "sequence_inspect",
      "command_batch",
      "undo",
      "render_frame",
      "export_video",
      "spend_ledger",
      "edit_add_text",
      ...steps,
    ];
    for (const name of cited) {
      assert.ok(names.has(name) || names.has(`edit_${name}`), name);
      assert.ok(skill.includes(`\`${name}\``), name);
    }

    const cap = 5;
    account.saveKey("studio-user", "fal", "fake-fal-key");
    account.setCap("studio-user", cap);
    const status = (await ok(MCP, "account_status")).structuredContent;
    assert.ok(status.keys.some((key) => key.provider === "fal"));
    assert.equal(status.daily_cap_usd, cap);
    assert.ok(status.spent_today_usd < cap);

    const { structuredContent: models } = await ok(MCP, "list_models");
    const { max_price_usd } = models.models.find((model) => model.id === "pixverse-v6-t2v");
    assert.ok(max_price_usd > 0);

    const take = {
      model: "pixverse-v6-t2v",
      prompt: "A barista pours latte art, slow dolly in",
      duration_s: 3,
      aspect: "9:16",
      resolution: "360p",
      camera: CAMERA,
      variations: 3,
    };
    fits("generate_media", take);
    const started = await ok(MCP, "generate_media", take);
    const takes = (await waitJob(undefined, started.structuredContent.job_id)).media;
    assert.equal(takes.length, 3);

    const { project, job_id } = (await ok(MCP, "create_project", { media: takes[1].media, name: "Latte" }))
      .structuredContent;
    await waitJob(project, job_id);

    const inspected = (await ok(MCP, "sequence_inspect", { project })).structuredContent;
    const [{ id: clip }] = inspected.timeline.video;
    const recipe = [
      { tool: "set_aspect", args: { aspect: "9:16" } },
      { tool: "grade", args: { temperature: 25, contrast: 20, saturation: 115 } },
      { tool: "set_speed", args: { clip, speed: 1.2 } },
      { tool: "zoom", args: { clip, zoom: 100, end_zoom: 115 } },
      {
        tool: "add_text",
        args: { text: "Watch this", start_s: 0, end_s: 1.5, position: "center", size: 14 },
      },
    ];
    for (const { tool, args } of recipe) {
      fits(`edit_${tool}`, args);
    }
    const batch = (
      await ok(MCP, "command_batch", { project, expected_revision: inspected.revision, steps: recipe })
    ).structuredContent;
    assert.equal(batch.revision, inspected.revision + 1);
    assert.equal(batch.completed, recipe.length);
    const graded = batch.timeline.effects.find((effect) => effect.clip === clip);
    assert.equal(graded.grade.temperature, 25);
    assert.equal(graded.zoomAnimated, true);
    assert.equal(batch.timeline.video[0].speed, 1.2);
    assert.deepEqual(
      batch.timeline.titles.map((title) => title.text),
      ["Watch this"],
    );

    const frame = await ok(MCP, "render_frame", { project, seconds: 1 });
    assert.equal(frame.content[0].type, "image");
    const undone = (await ok(MCP, "undo", { project })).structuredContent;
    assert.notEqual(undone.revision, batch.revision);
    assert.equal(undone.timeline.titles.length, inspected.timeline.titles.length);

    const rerun = (
      await ok(MCP, "command_batch", { project, expected_revision: undone.revision, steps: recipe })
    ).structuredContent;
    assert.equal(rerun.completed, recipe.length);
    assert.equal(rerun.timeline.titles.length, batch.timeline.titles.length);

    const exported = await ok(MCP, "export_video", { project });
    const video = await waitJob(project, exported.structuredContent.job_id);
    const info = probe(await download(video.video_url, "director.mp4"));
    assert.equal(info.video.codec_name, "h264");
    assert.ok(info.video.height > info.video.width);

    const { entries, total_usd } = (await ok(MCP, "spend_ledger", { days: 1 })).structuredContent;
    assert.equal(entries[0].kind, "generate");
    assert.ok(total_usd > 0 && total_usd <= cap);
  });
});
