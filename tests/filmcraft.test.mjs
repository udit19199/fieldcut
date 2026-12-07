import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright-core";

import { browserOptions } from "./browser.mjs";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "tests", ".out");
const PORT = 8770;
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".png": "image/png",
};
const hostPage = `<!doctype html><html><body style="margin:0"><iframe id="fc" style="width:1280px;height:720px;border:0" src="/filmcraft/index.html?empty&fresh&norecover&nowebcodecs"></iframe><script src="/bundle.js"></script><script>window.editorReady = FC.createEditor(document.getElementById("fc")).then((e) => { window.editor = e; });</script></body></html>`;

let server;
let browser;
let page;

const serve = async () =>
  await new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (url === "/") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(hostPage);
        return;
      }
      const file =
        url === "/bundle.js"
          ? path.join(outDir, "bundle.js")
          : url.startsWith("/fixtures/")
            ? path.join(root, "tests", url)
            : path.join(root, "public", url);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    s.listen(PORT, "127.0.0.1", () => {
      resolve(s);
    });
  });

const run = (name, args = {}) => page.evaluate(([n, a]) => window.editor.run(n, a), [name, args]);

const ok = async (name, args = {}) => {
  const r = await run(name, args);
  assert.equal(r.ok, true, `${name} ${JSON.stringify(args)} -> ${JSON.stringify(r)}`);
  return r.result;
};

const near = (actual, expected, tolerance, label) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} +- ${tolerance}, got ${actual}`,
  );
};

const probe = (file) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], {
    encoding: "utf-8",
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

const meanVolume = (file) => {
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"],
    { encoding: "utf-8" },
  );
  const m = /mean_volume: (-?[\d.]+|-inf) dB/.exec(r.stderr);
  assert.ok(m, r.stderr);
  return m[1] === "-inf" ? -200 : Number(m[1]);
};

const exportToFile = async (range, file) => {
  const result = await page.evaluate(async (r) => {
    const marks = [];
    const t0 = performance.now();
    const blob = await window.editor.exportMp4(r, (d) => marks.push([d, Math.round(performance.now() - t0)]));
    const ms = Math.round(performance.now() - t0);
    const url = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(reader.result);
      };
      reader.readAsDataURL(blob);
    });
    return { url, ms, marks, type: blob.type };
  }, range);
  fs.writeFileSync(file, Buffer.from(result.url.split(",")[1], "base64"));
  return result;
};

before(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await build({
    entryPoints: [path.join(root, "src/lib/filmcraft/index.ts")],
    bundle: true,
    format: "iife",
    globalName: "FC",
    target: "es2022",
    outfile: path.join(outDir, "bundle.js"),
  });
  server = await serve();
  browser = await chromium.launch(browserOptions);
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => {
    console.log("PAGE ERROR", e.message);
  });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.evaluate(() => window.editorReady);
  await page.evaluate(async () => {
    const blob = await (await fetch("/fixtures/web-test.mp4")).blob();
    await window.editor.load({
      id: "clip1",
      name: "web-test.mp4",
      blob,
      durationS: 8,
      width: 640,
      height: 360,
      source: "sample",
      createdAt: 0,
    });
    window.base = await window.editor.snapshot();
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
});

beforeEach(async () => {
  await page.evaluate(() => window.editor.restore(window.base));
});

describe("export", () => {
  it("exportMp4 writes an H.264 + AAC MP4 of the whole edited sequence", async () => {
    await ok("split_at", { seconds: 3 });
    await ok("add_text", { text: "Export", start_s: 1, end_s: 3, position: "center" });
    await ok("grade", { saturation: 150 });
    const file = path.join(outDir, "export-full.mp4");
    const r = await exportToFile(null, file);
    console.log(`exportMp4 whole 8 s clip: ${r.ms} ms`);
    assert.equal(r.type, "video/mp4");
    assert.ok(r.marks.length > 5);
    assert.equal(r.marks.at(-1)[0], 1);
    assert.ok(
      r.marks.every(([d], i) => i === 0 || d >= r.marks[i - 1][0] - 1e-9),
      "progress never goes backwards",
    );
    const info = probe(file);
    const video = info.streams.find((s) => s.codec_type === "video");
    const audio = info.streams.find((s) => s.codec_type === "audio");
    assert.equal(video.codec_name, "h264");
    assert.equal(audio.codec_name, "aac");
    assert.equal(video.width, 640);
    assert.equal(video.height, 360);
    assert.equal(video.r_frame_rate, "30/1");
    near(Number(info.format.duration), 8, 0.15, "ffprobe duration");
    near(Number(video.nb_frames), 240, 2, "frames");
    const decode = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], { encoding: "utf-8" });
    assert.equal(decode.status, 0, decode.stderr);
    assert.equal(decode.stderr.trim(), "");
    assert.ok(meanVolume(file) > -45, `audio is audible: ${meanVolume(file)} dB`);
  });
});
