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
const TIME_SCALE = process.env.CI ? 4 : 1;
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

const fails = async (name, args = {}) => {
  const r = await run(name, args);
  assert.equal(r.ok, false, `${name} ${JSON.stringify(args)} should fail but gave ${JSON.stringify(r)}`);
  assert.ok(r.error.length > 5, "the error text must not be empty");
  return r.error;
};

const inspect = () => page.evaluate(() => window.editor.inspect());

const pixels = (seconds) =>
  page.evaluate(async (t) => {
    const blob = await window.editor.frame(t);
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(64, 36);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, 64, 36);
    return {
      w: bitmap.width,
      h: bitmap.height,
      type: blob.type,
      data: [...ctx.getImageData(0, 0, 64, 36).data],
    };
  }, seconds);

const changed = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d =
      Math.abs(a.data[i] - b.data[i]) +
      Math.abs(a.data[i + 1] - b.data[i + 1]) +
      Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (d > 60) {
      n++;
    }
  }
  return n;
};

const meanDiff = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.data.length; i++) {
    sum += Math.abs(a.data[i] - b.data[i]);
  }
  return sum / a.data.length;
};

const mean = (a, channel) => {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    sum += channel === undefined ? (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3 : a.data[i + channel];
    count++;
  }
  return sum / count;
};

const grayness = (a) => {
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    sum += Math.abs(a.data[i] - a.data[i + 1]) + Math.abs(a.data[i + 1] - a.data[i + 2]);
  }
  return sum / (a.data.length / 4);
};

const near = (actual, expected, tolerance, label) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} +- ${tolerance}, got ${actual}`,
  );
};

const differs = (a, b, label) => {
  assert.ok(changed(a, b) >= 8, `${label}: frames should differ, only ${changed(a, b)} pixels changed`);
};

const same = (a, b, label) => {
  assert.ok(changed(a, b) <= 2, `${label}: frames should match, ${changed(a, b)} pixels changed`);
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

describe("editor basics", () => {
  it("load gives a one clip timeline with audio, 640x360 at 30 fps", async () => {
    const s = await inspect();
    near(s.durationS, 8, 0.05, "duration");
    assert.equal(s.fps, 30);
    assert.equal(s.width, 640);
    assert.equal(s.height, 360);
    assert.equal(s.video.length, 1);
    assert.equal(s.audio.length, 1);
    assert.equal(s.video[0].sourceInS, 0);
    assert.equal(s.video[0].speed, 1);
    assert.deepEqual(s.titles, []);
  });

  it("lists 13 tools with object parameter schemas", async () => {
    const tools = await page.evaluate(() => window.editor.tools);
    assert.deepEqual(
      tools.map((t) => t.name),
      [
        "get_timeline",
        "split_at",
        "trim_clip",
        "delete_clip",
        "move_clip",
        "set_speed",
        "zoom",
        "grade",
        "add_text",
        "fade",
        "set_volume",
        "set_aspect",
        "undo",
      ],
    );
    for (const t of tools) {
      assert.equal(t.parameters.type, "object");
      assert.ok(t.description.length > 30, t.name);
    }
  });

  it("get_timeline returns the same state as inspect", async () => {
    assert.deepEqual(await ok("get_timeline"), await inspect());
  });

  it("frame returns a PNG of the sequence size", async () => {
    const f = await pixels(2);
    assert.equal(f.type, "image/png");
    assert.equal(f.w, 640);
    assert.equal(f.h, 360);
    differs(await pixels(1), await pixels(5), "different times");
  });

  it("unknown tools and unknown clip ids return FilmCraft style errors", async () => {
    assert.match(await fails("make_it_pop"), /unknown tool/);
    assert.match(await fails("delete_clip", { clip: 9999 }), /no clip with id 9999/);
    assert.match(await fails("split_at", { seconds: "abc" }), /must be a number/);
    assert.match(await fails("split_at", { seconds: 1, at: 2 }), /unknown argument arguments\.at/);
    assert.match(await fails("split_at", {}), /missing required argument arguments\.seconds/);
  });
});

describe("cutting", () => {
  it("split_at cuts video and audio together and leaves the picture unchanged", async () => {
    const before = await pixels(4);
    const s = await ok("split_at", { seconds: 3 });
    assert.equal(s.video.length, 2);
    assert.equal(s.audio.length, 2);
    near(s.video[0].endS, 3, 0.001, "first end");
    near(s.video[1].startS, 3, 0.001, "second start");
    near(s.video[1].sourceInS, 3, 0.001, "second source in");
    near(s.durationS, 8, 0.05, "duration");
    same(before, await pixels(4), "split must not change the picture");
  });

  it("split_at fails on an existing cut and outside the timeline", async () => {
    await ok("split_at", { seconds: 3 });
    assert.match(await fails("split_at", { seconds: 3 }), /no clip spans 3s/);
    assert.match(await fails("split_at", { seconds: 50 }), /no clip spans/);
    assert.equal((await inspect()).video.length, 2);
  });

  it("trim_clip moves the source in point, ripples later clips and trims the audio", async () => {
    const s0 = await ok("split_at", { seconds: 3 });
    const before = await pixels(3.5);
    const second = s0.video[1].id;
    const s = await ok("trim_clip", { clip: second, source_in_s: 4 });
    near(s.durationS, 7, 0.05, "duration");
    near(s.video[1].sourceInS, 4, 0.001, "source in");
    near(s.video[1].startS, 3, 0.001, "start");
    near(s.video[1].endS, 7, 0.001, "end");
    near(s.audio[1].sourceInS, 4, 0.001, "audio source in");
    differs(before, await pixels(3.5), "trim changes what plays at 3.5s");
  });

  it("trim_clip can shorten the end and extend a trimmed clip again", async () => {
    const first = (await inspect()).video[0].id;
    const shorter = await ok("trim_clip", { clip: first, source_out_s: 5 });
    near(shorter.durationS, 5, 0.05, "shorter");
    const longer = await ok("trim_clip", { clip: first, source_out_s: 7 });
    near(longer.durationS, 7, 0.05, "longer");
  });

  it("trim_clip rejects a range outside the media", async () => {
    const first = (await inspect()).video[0].id;
    assert.match(await fails("trim_clip", { clip: first, source_out_s: 99 }), /past the end of the media/);
    assert.match(await fails("trim_clip", { clip: first, source_in_s: -1 }), /below 0/);
    assert.match(
      await fails("trim_clip", { clip: first, source_in_s: 6, source_out_s: 5 }),
      /at least one frame/,
    );
    near((await inspect()).durationS, 8, 0.05, "unchanged");
  });

  it("delete_clip removes the clip with its audio and closes the gap", async () => {
    await ok("split_at", { seconds: 3 });
    const s1 = await ok("split_at", { seconds: 6 });
    const before = await pixels(3.5);
    const s = await ok("delete_clip", { clip: s1.video[1].id });
    near(s.durationS, 5, 0.05, "duration");
    assert.equal(s.video.length, 2);
    assert.equal(s.audio.length, 2);
    near(s.video[1].startS, 3, 0.001, "next clip starts where the deleted one began");
    near(s.video[1].sourceInS, 6, 0.001, "next clip source");
    differs(before, await pixels(3.5), "picture after the cut");
  });

  it("move_clip reorders clips without gaps (earlier and later)", async () => {
    await ok("split_at", { seconds: 3 });
    const s1 = await ok("split_at", { seconds: 6 });
    const [a, b, c] = s1.video.map((v) => v.id);
    const before = await pixels(1);
    const s2 = await ok("move_clip", { clip: c, to_index: 0 });
    assert.deepEqual(
      s2.video.map((v) => v.id),
      [c, a, b],
    );
    assert.deepEqual(
      s2.video.map((v) => v.sourceInS),
      [6, 0, 3],
    );
    assert.deepEqual(
      s2.audio.map((v) => Math.round(v.sourceInS)),
      [6, 0, 3],
    );
    near(s2.durationS, 8, 0.05, "duration");
    near(s2.video[1].startS, 2, 0.001, "contiguous");
    near(s2.video[2].startS, 5, 0.001, "contiguous");
    differs(before, await pixels(1), "picture at 1s");
    const s3 = await ok("move_clip", { clip: c, to_index: 2 });
    assert.deepEqual(
      s3.video.map((v) => v.id),
      [a, b, c],
    );
    near(s3.video[1].startS, 3, 0.001, "contiguous after moving later");
    near(s3.video[2].startS, 6, 0.001, "contiguous after moving later");
    near(s3.durationS, 8, 0.05, "duration");
    same(before, await pixels(1), "back in the original order");
    assert.match(await fails("move_clip", { clip: a, to_index: 7 }), /to_index must be/);
    assert.match(await fails("move_clip", { clip: a, to_index: 0 }), /already at index 0/);
  });

  it("set_speed changes the speed and length of picture and audio", async () => {
    const before = await pixels(1);
    const s = await ok("set_speed", { clip: (await inspect()).video[0].id, speed: 2 });
    near(s.durationS, 4, 0.05, "duration");
    assert.equal(s.video[0].speed, 2);
    assert.equal(s.audio[0].speed, 2);
    differs(before, await pixels(1), "picture at 1s");
    const slow = await ok("set_speed", { clip: s.video[0].id, speed: 0.5 });
    near(slow.durationS, 16, 0.1, "slow duration");
    await fails("set_speed", { clip: s.video[0].id, speed: 0 });
  });

  it("trim_clip accounts for clip speed", async () => {
    const s0 = await ok("set_speed", { clip: (await inspect()).video[0].id, speed: 2 });
    const s = await ok("trim_clip", { clip: s0.video[0].id, source_in_s: 2 });
    near(s.video[0].sourceInS, 2, 0.001, "source in");
    near(s.durationS, 3, 0.05, "6 s of source at 2x");
  });
});

describe("picture", () => {
  it("zoom scales the clip, animates from start to end, and can be replaced", async () => {
    const clip = (await inspect()).video[0].id;
    const early = await pixels(0);
    const late = await pixels(7.8);
    const s1 = await ok("zoom", { clip, zoom: 200 });
    assert.equal(s1.effects.find((e) => e.clip === clip).zoomPercent, 200);
    differs(early, await pixels(0), "static zoom early");
    differs(late, await pixels(7.8), "static zoom late");
    const left = await pixels(0);
    await ok("zoom", { clip, zoom: 200, focus_x: 1, focus_y: 0 });
    differs(left, await pixels(0), "focus moved to the top right");
    const s2 = await ok("zoom", { clip, zoom: 100, end_zoom: 300 });
    const e2 = s2.effects.find((e) => e.clip === clip);
    assert.equal(e2.zoomAnimated, true);
    same(early, await pixels(0), "animated zoom starts at 100%");
    differs(late, await pixels(7.8), "animated zoom ends at 300%");
    const s3 = await ok("zoom", { clip, zoom: 100 });
    assert.equal(
      s3.effects?.find((e) => e.clip === clip),
      undefined,
    );
    same(late, await pixels(7.8), "zoom 100 restores the picture");
    await fails("zoom", { clip, zoom: -5 });
  });

  it("grade changes exposure, contrast, saturation and temperature", async () => {
    const clip = (await inspect()).video[0].id;
    const base = await pixels(2);
    const bright = await ok("grade", { clip, exposure: 1.5 });
    assert.equal(bright.effects.find((e) => e.clip === clip).grade.exposure, 1.5);
    const brighter = await pixels(2);
    assert.ok(mean(brighter) > mean(base) + 2, `brighter ${mean(brighter)} vs ${mean(base)}`);
    differs(base, brighter, "exposure +1.5");
    await ok("grade", { clip, exposure: -2 });
    assert.ok(mean(await pixels(2)) < mean(base) - 5, "darker");
    await ok("grade", { clip, exposure: 0, saturation: 0 });
    const gray = await pixels(2);
    assert.ok(grayness(gray) < 3 && grayness(base) > 30, `gray ${grayness(gray)} base ${grayness(base)}`);
    await ok("grade", { clip, saturation: 100, temperature: 80 });
    const warm = await pixels(2);
    assert.ok(
      mean(warm, 0) - mean(warm, 2) > mean(base, 0) - mean(base, 2) + 5,
      "warmer: more red than blue",
    );
    const contrast = await ok("grade", { clip, temperature: 0, contrast: 80 });
    assert.equal(contrast.effects.find((e) => e.clip === clip).grade.contrast, 80);
    const contrasted = await pixels(2);
    assert.ok(
      meanDiff(base, contrasted) > 0.5,
      `contrast changed the picture by ${meanDiff(base, contrasted)}`,
    );
    assert.match(await fails("grade", {}), /preset or at least one/);
    assert.match(await fails("grade", { clip, preset: "Nope" }), /must be one of/);
  });

  it("grade with a named look and without a clip id grades every clip", async () => {
    await ok("split_at", { seconds: 4 });
    const base = await pixels(2);
    const baseLate = await pixels(6);
    await ok("grade", { preset: "Sepia Tone" });
    differs(base, await pixels(2), "first clip look");
    differs(baseLate, await pixels(6), "second clip look");
    const sepia = await pixels(2);
    assert.ok(grayness(sepia) < grayness(base), "sepia is less colourful");
  });

  it("add_text puts a title on screen only between its times", async () => {
    const inside = await pixels(2);
    const outside = await pixels(5);
    const s = await ok("add_text", {
      text: "Hello",
      start_s: 1,
      end_s: 3,
      color: "#ff0000",
      position: "center",
      size: 20,
    });
    assert.equal(s.titles.length, 1);
    assert.equal(s.titles[0].text, "Hello");
    near(s.titles[0].startS, 1, 0.001, "start");
    near(s.titles[0].endS, 3, 0.001, "end");
    differs(inside, await pixels(2), "title visible at 2s");
    same(outside, await pixels(5), "no title at 5s");
    same(await pixels(0.5), (await ok("get_timeline")) && (await pixels(0.5)), "frames are stable");
    const top = await pixels(2);
    await ok("add_text", { text: "Top", start_s: 4, end_s: 6, position: "top" });
    assert.equal((await inspect()).titles.length, 2);
    same(top, await pixels(2), "second title does not appear early");
    assert.match(await fails("add_text", { text: "x", start_s: 5, end_s: 2 }), /start_s and end_s/);
    assert.match(await fails("add_text", { text: "x", start_s: 1, end_s: 2, color: "red" }), /hex colour/);
    const removed = await ok("delete_clip", { clip: s.titles[0].id });
    assert.equal(removed.titles.length, 1);
    near(removed.durationS, 8, 0.05, "title delete does not ripple");
  });

  it("fade in and fade out darken the clip edges and the sound", async () => {
    const clip = (await inspect()).video[0].id;
    const startBase = await pixels(0.1);
    const endBase = await pixels(7.9);
    const midBase = await pixels(4);
    const s1 = await ok("fade", { clip, type: "in", seconds: 1 });
    assert.equal(s1.effects.find((e) => e.clip === clip).opacityAnimated, true);
    assert.ok(
      s1.effects.some((e) => e.levelAnimated === true),
      "audio level is animated",
    );
    assert.ok(mean(await pixels(0.1)) < mean(startBase) * 0.4, "dark at the start");
    same(midBase, await pixels(4), "no change in the middle");
    await ok("fade", { clip, type: "out", seconds: 1 });
    assert.ok(mean(await pixels(7.9)) < mean(endBase) * 0.4, "dark at the end");
    same(midBase, await pixels(4), "middle still untouched");
    assert.match(await fails("fade", { clip, type: "in", seconds: 20 }), /below the clip length/);
  });

  it("fade cross_dissolve blends two clips at a cut", async () => {
    await ok("split_at", { seconds: 3 });
    const s1 = await ok("split_at", { seconds: 6 });
    await ok("delete_clip", { clip: s1.video[1].id });
    const clips = (await inspect()).video;
    const cutBefore = await pixels(3);
    const early = await pixels(1);
    const s2 = await ok("fade", { clip: clips[0].id, type: "cross_dissolve", seconds: 1 });
    assert.ok(
      s2.transitions.some((t) => t.kind === "cross_dissolve" && t.toClip === clips[1].id),
      JSON.stringify(s2.transitions),
    );
    assert.ok(
      s2.transitions.some((t) => t.kind === "constant_power"),
      "audio crossfade",
    );
    differs(cutBefore, await pixels(3), "mid dissolve differs from the hard cut");
    same(early, await pixels(1), "away from the cut nothing changes");
    assert.match(await fails("fade", { clip: clips[1].id, type: "cross_dissolve" }), /no clip after it/);
  });

  it("set_aspect changes the frame to 9:16, 1:1 and back to 16:9", async () => {
    const s1 = await ok("set_aspect", { aspect: "9:16" });
    assert.deepEqual([s1.width, s1.height], [360, 640]);
    const vertical = await pixels(2);
    assert.deepEqual([vertical.w, vertical.h], [360, 640]);
    assert.ok(mean(vertical) > 20, "the clip fills the vertical frame");
    const s2 = await ok("set_aspect", { aspect: "1:1" });
    assert.deepEqual([s2.width, s2.height], [640, 640]);
    const s3 = await ok("set_aspect", { aspect: "16:9" });
    assert.deepEqual([s3.width, s3.height], [640, 360]);
    same(await pixels(2), await pixels(2), "stable");
    const clip = s3.video[0].id;
    assert.equal(
      s3.effects?.find((e) => e.clip === clip),
      undefined,
      "back at full frame fill",
    );
    await fails("set_aspect", { aspect: "3:2" });
  });

  it("zoom stays relative to the filled frame after set_aspect", async () => {
    await ok("set_aspect", { aspect: "9:16" });
    const clip = (await inspect()).video[0].id;
    const base = await pixels(2);
    const s = await ok("zoom", { clip, zoom: 150 });
    assert.equal(s.effects.find((e) => e.clip === clip).zoomPercent, 150);
    differs(base, await pixels(2), "zoom after aspect");
  });
});

describe("titles and edits together", () => {
  it("cutting, trimming, moving, speeding and deleting keep working with a title on the timeline", async () => {
    await ok("add_text", { text: "Over", start_s: 1, end_s: 7 });
    await ok("split_at", { seconds: 3 });
    const s1 = await ok("split_at", { seconds: 6 });
    assert.equal(s1.titles.length, 1);
    const [a, b, c] = s1.video.map((v) => v.id);
    await ok("trim_clip", { clip: b, source_in_s: 4 });
    await ok("move_clip", { clip: c, to_index: 0 });
    await ok("set_speed", { clip: a, speed: 2 });
    await ok("fade", { clip: a, type: "in", seconds: 0.4 });
    await ok("zoom", { clip: b, zoom: 120 });
    await ok("set_volume", { clip: b, volume_percent: 70 });
    const s2 = await ok("delete_clip", { clip: c });
    assert.equal(s2.video.length, 2);
    assert.equal(s2.titles.length, 1);
    assert.equal(s2.titles[0].text, "Over");
    for (let i = 1; i < s2.video.length; i++) {
      near(s2.video[i].startS, s2.video[i - 1].endS, 0.001, "no gaps");
    }
  });
});

describe("sound", () => {
  it("set_volume sets gain in dB from a percent, mutes and unmutes", async () => {
    const s0 = await inspect();
    const audio = s0.audio[0].id;
    const s1 = await ok("set_volume", { clip: s0.video[0].id, volume_percent: 50 });
    near(s1.effects.find((e) => e.clip === audio).gainDb, -6.02, 0.05, "50 percent");
    const s2 = await ok("set_volume", { clip: s0.video[0].id, mute: true });
    assert.equal(s2.effects.find((e) => e.clip === audio).gainDb, -96);
    const s3 = await ok("set_volume", { clip: audio, mute: false });
    assert.equal(
      s3.effects?.find((e) => e.clip === audio),
      undefined,
    );
    assert.match(await fails("set_volume", { clip: audio }), /volume_percent or mute/);
    assert.match(await fails("set_volume", { clip: audio, volume_percent: 900 }), /0 to 400/);
  });
});

describe("history", () => {
  it("undo reverts all steps of the last tool call and a failed call leaves nothing behind", async () => {
    const s0 = await inspect();
    await fails("split_at", { seconds: 0 });
    assert.deepEqual(await inspect(), s0);
    await ok("split_at", { seconds: 3 });
    assert.equal((await inspect()).video.length, 2);
    const undone = await page.evaluate(() => window.editor.undo());
    assert.equal(undone.video.length, 1);
    assert.equal(undone.audio.length, 1);
    assert.deepEqual(undone, s0);
    await ok("split_at", { seconds: 3 });
    await ok("set_speed", { clip: (await inspect()).video[0].id, speed: 2 });
    const viaTool = await ok("undo");
    assert.equal(viaTool.video.length, 2);
    assert.equal(viaTool.video[0].speed, 1);
    await ok("undo");
    assert.equal((await inspect()).video.length, 1);
  });

  it("a tool that fails halfway is rolled back completely", async () => {
    await ok("split_at", { seconds: 3 });
    const s = await inspect();
    const second = s.video[1];
    const error = await fails("trim_clip", { clip: second.id, source_in_s: 4, source_out_s: 99 });
    assert.match(error, /past the end/);
    assert.deepEqual(await inspect(), s);
  });
});

describe("projects", () => {
  it("snapshot, edit, restore brings the earlier timeline back and editing continues", async () => {
    await ok("split_at", { seconds: 3 });
    const frameBefore = await pixels(4);
    const saved = await page.evaluate(async () => [...(await window.editor.snapshot())]);
    assert.ok(saved.length > 1000);
    const stateSaved = await inspect();
    await ok("delete_clip", { clip: stateSaved.video[0].id });
    await ok("add_text", { text: "Edited", start_s: 0.5, end_s: 2 });
    await ok("grade", { exposure: 2 });
    const edited = await inspect();
    assert.equal(edited.video.length, 1);
    const restored = await page.evaluate((bytes) => window.editor.restore(new Uint8Array(bytes)), saved);
    assert.deepEqual(restored, stateSaved);
    same(frameBefore, await pixels(4), "same picture after restore");
    const s = await ok("split_at", { seconds: 6 });
    assert.equal(s.video.length, 3);
  });

  it("one timeline branches into three variants that stay independent", async () => {
    const root = await page.evaluate(async () => [...(await window.editor.snapshot())]);
    await ok("set_speed", { clip: (await inspect()).video[0].id, speed: 2 });
    const a = await page.evaluate(async () => [...(await window.editor.snapshot())]);
    await page.evaluate((b) => window.editor.restore(new Uint8Array(b)), root);
    await ok("set_aspect", { aspect: "9:16" });
    const b = await page.evaluate(async () => [...(await window.editor.snapshot())]);
    await page.evaluate((x) => window.editor.restore(new Uint8Array(x)), root);
    await ok("add_text", { text: "C", start_s: 1, end_s: 2 });
    const c = await page.evaluate(async () => [...(await window.editor.snapshot())]);
    const load = (bytes) => page.evaluate((x) => window.editor.restore(new Uint8Array(x)), bytes);
    const sa = await load(a);
    assert.equal(sa.video[0].speed, 2);
    assert.equal(sa.titles.length, 0);
    assert.equal(sa.width, 640);
    const sb = await load(b);
    assert.equal(sb.width, 360);
    assert.equal(sb.video[0].speed, 1);
    const sc = await load(c);
    assert.equal(sc.titles.length, 1);
    assert.equal(sc.video[0].speed, 1);
    assert.equal(sc.width, 640);
  });

  it("load replaces the timeline when a new clip is loaded", async () => {
    await ok("split_at", { seconds: 3 });
    const s = await page.evaluate(async () => {
      const blob = await (await fetch("/fixtures/web-test.mp4")).blob();
      return window.editor.load({
        id: "clip2",
        name: "second.mp4",
        blob,
        durationS: 8,
        width: 640,
        height: 360,
        source: "sample",
        createdAt: 1,
      });
    });
    assert.equal(s.video.length, 1);
    assert.equal(s.audio.length, 1);
    near(s.durationS, 8, 0.05, "duration");
  });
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

  it("the exported MP4 plays in Chrome and shows the edit", async () => {
    await ok("add_text", {
      text: "Play",
      start_s: 0,
      end_s: 8,
      position: "center",
      size: 30,
      color: "#ff0000",
    });
    const file = path.join(outDir, "export-play.mp4");
    await exportToFile({ startS: 0, endS: 3 }, file);
    const bytes = fs.readFileSync(file).toString("base64");
    const result = await page.evaluate(async (b64) => {
      const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "video/mp4" });
      const video = document.createElement("video");
      video.muted = true;
      video.src = URL.createObjectURL(blob);
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => {
          reject(new Error(`video error ${video.error?.message}`));
        };
      });
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 600));
      const played = video.currentTime;
      video.pause();
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0);
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let red = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) {
          red++;
        }
      }
      return { duration: video.duration, w: video.videoWidth, h: video.videoHeight, played, red };
    }, bytes);
    near(result.duration, 3, 0.15, "browser duration");
    assert.equal(result.w, 640);
    assert.ok(result.played > 0.2, `playback advanced to ${result.played}`);
    assert.ok(result.red > 200, `red title pixels in the played frame: ${result.red}`);
  });

  it("exportMp4 exports a range and honours volume edits", async () => {
    const clip = (await inspect()).video[0].id;
    await ok("set_volume", { clip, mute: true });
    const file = path.join(outDir, "export-muted-range.mp4");
    await exportToFile({ startS: 2, endS: 4 }, file);
    const info = probe(file);
    near(Number(info.format.duration), 2, 0.1, "range duration");
    assert.ok(meanVolume(file) < -70, `muted audio: ${meanVolume(file)} dB`);
    await ok("set_volume", { clip, mute: false });
    const loud = path.join(outDir, "export-range.mp4");
    await exportToFile({ startS: 2, endS: 4 }, loud);
    assert.ok(meanVolume(loud) > -45, `unmuted audio: ${meanVolume(loud)} dB`);
    const bad = await page.evaluate(() =>
      window.editor
        .exportMp4({ startS: 5, endS: 99 }, () => {})
        .then(
          () => "no error",
          (error) => String(error.message),
        ),
    );
    assert.match(bad, /export range/);
  });

  it("exportMp4 follows the vertical frame after set_aspect", async () => {
    await ok("set_aspect", { aspect: "9:16" });
    const file = path.join(outDir, "export-vertical.mp4");
    await exportToFile({ startS: 0, endS: 1 }, file);
    const info = probe(file);
    near(Number(info.format.duration), 1, 0.1, "short export after longer ones");
    const video = info.streams.find((s) => s.codec_type === "video");
    assert.equal(video.width, 360);
    assert.equal(video.height, 640);
  });

  it("exports the 19.5 s 720p advert after trim, keyframed zoom, grade and title within budget", async () => {
    await page.evaluate(async () => {
      const blob = await (await fetch("/samples/car-fragrance.mp4")).blob();
      await window.editor.load({
        id: "advert",
        name: "car-fragrance.mp4",
        blob,
        durationS: 19.5,
        width: 1280,
        height: 720,
        source: "sample",
        createdAt: 0,
      });
    });
    const clip = (await inspect()).video[0].id;
    await ok("trim_clip", { clip, source_in_s: 1 });
    await ok("zoom", { clip, zoom: 100, end_zoom: 115 });
    await ok("grade", { clip, temperature: 30, tint: 8, contrast: 10, saturation: 110 });
    await ok("add_text", { text: "Fresh Drive", start_s: 1, end_s: 4, position: "center" });
    const reference = await pixels(2);
    const file = path.join(outDir, "export-advert.mp4");
    const r = await exportToFile(null, file);
    console.log(`exportMp4 advert, four edits: ${r.ms} ms`);
    assert.ok(r.ms < 45_000 * TIME_SCALE, `export took ${r.ms} ms`);
    const stalls = r.marks.slice(1).map(([, t], i) => t - r.marks[i][1]);
    assert.ok(Math.max(...stalls) < 3000 * TIME_SCALE, `progress stalled for ${Math.max(...stalls)} ms`);
    assert.equal(r.marks.at(-1)[0], 1);
    const info = probe(file);
    const video = info.streams.find((x) => x.codec_type === "video");
    const audio = info.streams.find((x) => x.codec_type === "audio");
    assert.equal(video.codec_name, "h264");
    assert.equal(audio.codec_name, "aac");
    assert.equal(video.width, 1280);
    assert.equal(video.height, 720);
    assert.equal(video.r_frame_rate, "30/1");
    near(Number(info.format.duration), 18.53, 0.15, "ffprobe duration");
    near(Number(video.nb_frames), 556, 2, "frames");
    const raw = spawnSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-ss",
        "2",
        "-i",
        file,
        "-frames:v",
        "1",
        "-vf",
        "scale=64:36",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
      ],
      { encoding: "buffer" },
    );
    assert.equal(raw.status, 0);
    const exported = { data: [...raw.stdout] };
    assert.ok(
      meanDiff(reference, exported) < (process.env.CI ? 8 : 4),
      `graded look matches: ${meanDiff(reference, exported)}`,
    );
  });
});

describe("workspace", () => {
  const frameCall = (method, params) =>
    page.evaluate(
      ([m, p]) => document.querySelector("#fc").contentWindow.filmcraft.request(m, p),
      [method, params],
    );

  const openPanels = async () => {
    const { layout } = await frameCall("ui.docking");
    const walk = (n) => (n.Tabs ? n.Tabs.panels : [...walk(n.Split.first), ...walk(n.Split.second)]);
    return [...walk(layout.root), ...layout.floating.flatMap((f) => f.panels)].sort();
  };

  const headerGaps = async () => {
    const elements = await frameCall("ui.elements");
    const right = (id) => {
      const e = elements.find((x) => x.id === id);
      assert.ok(e, `${id} is on screen`);
      return e.rect[0] + e.rect[2];
    };
    const left = (id) => elements.find((x) => x.id === id).rect[0];
    const { window: size } = await frameCall("ui.inspect");
    const rightGroup = ["header.workspaceName", "header.discord", "header.fullscreen"];
    return {
      menuToRight: Math.min(...rightGroup.map(left)) - right("menu.Help"),
      beyondEdge: right("header.fullscreen") - size[0],
    };
  };

  it("opens with only the Program monitor and the Timeline", async () => {
    assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
  });

  it("keeps that layout after every editor tool, a load, a restore and an export", async () => {
    const clip = (await inspect()).video[0].id;
    await ok("split_at", { seconds: 3 });
    await ok("trim_clip", { clip, source_out_s: 2.5 });
    await ok("set_speed", { clip, speed: 2 });
    await ok("zoom", { clip, zoom: 150 });
    await ok("grade", { exposure: 1 });
    await ok("add_text", { text: "Panels", start_s: 0.5, end_s: 2 });
    await ok("fade", { clip, type: "in", seconds: 0.5 });
    await ok("set_volume", { clip, volume_percent: 50 });
    await ok("move_clip", { clip, to_index: 1 });
    await ok("set_aspect", { aspect: "9:16" });
    await ok("undo");
    await pixels(1);
    await page.evaluate(() => window.editor.exportMp4({ startS: 0, endS: 1 }, () => {}));
    assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
    await page.evaluate(async () => {
      const blob = await (await fetch("/fixtures/web-test.mp4")).blob();
      await window.editor.load({
        id: "clip3",
        name: "third.mp4",
        blob,
        durationS: 8,
        width: 640,
        height: 360,
        source: "sample",
        createdAt: 2,
      });
    });
    assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
    await page.evaluate((b) => window.editor.restore(b), await page.evaluate(() => window.base));
    assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
  });

  it("tidying again leaves the layout and the interface scale as they are", async () => {
    const before = await frameCall("ui.docking");
    await page.evaluate(() => window.editor.restore(window.base));
    assert.deepEqual((await frameCall("ui.docking")).layout, before.layout);
    assert.equal(
      await page.evaluate(() =>
        document
          .querySelector("#fc")
          .contentWindow.filmcraft.execute("prefs.get", { key: "appearance.uiScale" }),
      ),
      "auto",
    );
  });

  it("two editors started together on a reset layout both start and leave the tidy layout", async () => {
    await page.evaluate(() =>
      document.querySelector("#fc").contentWindow.filmcraft.execute("window.workspace.editing", {}),
    );
    assert.ok((await openPanels()).length > 2);
    await page.evaluate(async () => {
      const frame = document.querySelector("#fc");
      return await Promise.all([FC.createEditor(frame), FC.createEditor(frame)]);
    });
    assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
  });

  it("the header does not overlap at frame widths from 1024 to 1600 px", async () => {
    for (const width of [1024, 1280, 1440, 1600]) {
      await page.evaluate((w) => {
        document.querySelector("#fc").style.width = `${w}px`;
      }, width);
      await page.waitForTimeout(600);
      const gaps = await headerGaps();
      assert.ok(gaps.menuToRight >= 16, `${width}px: menus end ${-gaps.menuToRight} px past the right group`);
      assert.ok(gaps.beyondEdge <= 0, `${width}px: the header runs ${gaps.beyondEdge} px past the frame`);
      assert.deepEqual(await openPanels(), ["Program", "Timeline"]);
    }
    await page.evaluate(() => {
      document.querySelector("#fc").style.width = "1280px";
    });
    await page.waitForTimeout(600);
  });
});
