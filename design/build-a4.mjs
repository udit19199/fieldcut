
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;
const INK = "#efe9da", ACC = "#d1fe17", PAPER = "#12110d";
const EDIT = process.argv[2], HEAD = process.argv[3], NAME = process.argv[4], STONE = "#8a857b";
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
let uid = 0;

const svg = (w, h, body, view) => `<svg viewBox="${view ?? `0 0 ${w} ${h}`}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
const sheet = (w, h, inner) => `<rect width="${w}" height="${h}" fill="${PAPER}"/>${inner}`;

function truchet(seed, edit, view) {
  const r = rng(seed * 7919), t = 40, cols = 16, rows = 10;
  let body = "";
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const flip = r() > 0.5, X = x * t, Y = y * t, h = t / 2;
    const hot = edit && Math.hypot(x - 10.5, y - 3.5) < 2.4;
    const d = (flip !== Boolean(hot))
      ? `M${X + h} ${Y}A${h} ${h} 0 0 1 ${X} ${Y + h}M${X + t} ${Y + h}A${h} ${h} 0 0 0 ${X + h} ${Y + t}`
      : `M${X + h} ${Y}A${h} ${h} 0 0 0 ${X + t} ${Y + h}M${X} ${Y + h}A${h} ${h} 0 0 1 ${X + h} ${Y + t}`;
    body += `<path d="${d}" fill="none" stroke="${hot ? EDIT : INK}" stroke-width="11"/>`;
  }
  return svg(640, 400, sheet(640, 400, body), view);
}

function sunrise(seed, edit, view) {
  const cx = [220, 400, 320][seed % 3], base = 270;
  const id = "c" + uid++;
  let rings = "";
  for (let i = 12; i >= 1; i--) {
    const rad = i * (seed % 3 === 2 ? 30 : seed % 3 === 0 ? 22 : 26);
    const hot = edit && i <= 3;
    rings += `<circle cx="${cx}" cy="${base}" r="${rad}" fill="${i % 2 ? (hot ? EDIT : INK) : PAPER}" opacity="${hot ? 1 : Math.max(0.12, 1 - i * 0.075)}"/>`;
  }
  let water = "";
  for (let i = 0; i < 12; i++) {
    const y = base + 8 + i * 11, w = 620 - i * 38;
    water += `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="${Math.max(1.5, 5 - i * 0.3)}" rx="2" fill="${INK}" opacity="${0.75 - i * 0.055}"/>`;
  }
  return svg(640, 400, sheet(640, 400, `<clipPath id="${id}"><rect width="640" height="${base}"/></clipPath><g clip-path="url(#${id})">${rings}</g>${water}`), view);
}

function ribbon(seed, edit, view) {
  let body = "";
  const amp = [90, 125, 70][seed % 3], freq = [1.1, 0.85, 1.5][seed % 3];
  for (let k = 0; k < 46; k++) {
    let a = "", hotPath = "";
    for (let x = -20; x <= 660; x += 6) {
      const u = x / 640 * Math.PI * 2 * freq;
      const y = 200 + Math.sin(u + k * 0.045 + seed) * amp + Math.sin(u * 2.1 - k * 0.09) * 26 + (k - 23) * 3.1 * Math.cos(u * 0.7 + seed);
      a += (a ? "L" : "M") + x + " " + y.toFixed(1);
      if (x >= 350 && x <= 480) hotPath += (hotPath ? "L" : "M") + x + " " + y.toFixed(1);
    }
    body += `<path d="${a}" fill="none" stroke="${INK}" stroke-width="1.2" opacity="${0.18 + 0.7 * Math.sin(k / 45 * Math.PI)}"/>`;
    if (edit) body += `<path d="${hotPath}" fill="none" stroke="${ACC}" stroke-width="1.8"/>`;
  }
  return svg(640, 400, sheet(640, 400, body), view);
}

const grain = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="260" height="260" filter="url(#n)" opacity=".16"/></svg>')}")`;

const css = `
*{box-sizing:border-box;margin:0;padding:0}
body{width:1440px;height:860px;overflow:hidden;position:relative;background:#060605;color:${INK};font-family:"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
body::after{content:"";position:absolute;inset:0;background:${grain};pointer-events:none;mix-blend-mode:screen;opacity:.55}
.mono,.prompt,.name,.say,nav div{font-family:ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.04em}
nav{position:absolute;top:28px;left:64px;right:64px;display:flex;justify-content:space-between;font-weight:600;font-size:16px;z-index:2}
nav div{font-weight:400;font-size:12px;color:#8d887c;display:flex;gap:24px}
h1{font-weight:500;letter-spacing:-.055em;line-height:.94;color:#fbf8ef}
svg{display:block;width:100%;height:100%}
.abs{position:absolute}
.player{padding:10px;border-radius:12px;background:#0c0b09;border:1px solid #2a2823;box-shadow:0 40px 90px -20px #000,0 0 0 1px #000}
.prompt{font-size:13px;color:#b9b4a6;padding:4px 6px 12px;display:flex;justify-content:space-between}
.screen{border-radius:4px;overflow:hidden;aspect-ratio:16/10}
.track{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;height:22px;position:relative}
.track i{border-radius:4px;background:repeating-linear-gradient(90deg,#2b2923 0 1px,transparent 1px 14px),#17160f}
.track i:last-of-type{box-shadow:inset 0 -3px ${ACC}}
.track b{position:absolute;left:83.3%;top:-7px;bottom:-7px;width:2px;background:#fbf8ef}
.stages{display:grid;grid-template-columns:repeat(3,1fr);margin-top:20px}
.stage{display:flex;flex-direction:column;align-items:center;gap:14px}
.art{height:112px;display:flex;align-items:center;justify-content:center;gap:10px}
.print{border-radius:4px;overflow:hidden;outline:1px solid #2f2c25;outline-offset:-1px;box-shadow:0 14px 30px -10px #000}
.name{font-size:13px;color:#d8d3c5}
.say{font-size:12px;color:#9b968a;max-width:110px;line-height:18px}
.loop{height:22px;margin:12px 16.66% 0;border:1px solid #45423a;border-top:0;border-radius:0 0 10px 10px;position:relative}
.loop::before{content:"";position:absolute;left:-4.5px;top:0;width:8px;height:8px;border:solid #8d887c;border-width:1px 0 0 1px;rotate:45deg}
`;

const nav = `<nav>Fieldcut<div><span>docs</span><span>sign in</span><span style="color:#fbf8ef">sign up</span></div></nav>`;
const title = (size) => `<h1 style="font-size:${size}px">Generate video.<br>Keep the cut.</h1>`;
const player = (art, prompt, style) => `<div class="abs player" style="${style}"><div class="prompt"><span>${prompt}</span><span style="color:#6f6b60">00:04</span></div><div class="screen">${art(1, true)}</div></div>`;
const stages = (art, say, zoom, style) => `<div class="abs" style="${style}"><div class="track"><i></i><i></i><i></i><b></b></div><div class="stages">
<div class="stage"><div class="art">${[0, 1, 2].map((s) => `<div class="print" style="width:104px;height:66px">${art(s)}</div>`).join("")}</div><div class="name">generate</div></div>
<div class="stage"><div class="art"><div class="print" style="width:150px;height:96px;outline:2px solid #fbf8ef">${art(1)}</div></div><div class="name">pick</div></div>
<div class="stage"><div class="art"><div class="print" style="width:104px;height:104px;border-radius:52px;outline:1.5px solid ${ACC}">${art(1, true, zoom)}</div><div class="say">${say}</div></div><div class="name">edit</div></div>
</div><div class="loop"></div></div>`;

function tiles(seed, edit, view, cols = 10) {
  const r = rng(seed * 7919), t = 640 / cols, h = t / 2, rows = Math.ceil(cols * 0.625);
  let body = "";
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const flip = r() > 0.5, X = x * t, Y = y * t;
    const hot = edit && Math.hypot((x + 0.5) * t - 440, (y + 0.5) * t - 140) < 90;
    const d = flip !== Boolean(hot)
      ? `M${X + h} ${Y}A${h} ${h} 0 0 1 ${X} ${Y + h}M${X + t} ${Y + h}A${h} ${h} 0 0 0 ${X + h} ${Y + t}`
      : `M${X + h} ${Y}A${h} ${h} 0 0 0 ${X + t} ${Y + h}M${X} ${Y + h}A${h} ${h} 0 0 1 ${X + h} ${Y + t}`;
    body += `<path d="${d}" fill="none" stroke="${hot ? EDIT : INK}" stroke-width="${t * 0.27}"/>`;
  }
  return svg(640, 400, sheet(640, 400, body), view);
}

function take(kind, view) {
  if (kind === 0) return tiles(1, false, view);
  const r = rng(kind * 4211), t = 64;
  let body = "";
  for (let y = 0; y < 7; y++) for (let x = 0; x < 10; x++) {
    const X = x * t, Y = y * t, f = r() > 0.5;
    if (kind === 1) body += `<path d="M${X} ${f ? Y : Y + t}L${X + t} ${f ? Y + t : Y}" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>`;
    else for (const k of [58, 38, 18]) body += `<path d="M${f ? X : X + t} ${Y + k}A${k} ${k} 0 0 ${f ? 0 : 1} ${f ? X + k : X + t - k} ${Y}" fill="none" stroke="${INK}" stroke-width="7"/>`;
  }
  return svg(640, 400, sheet(640, 400, body), view);
}

const grid = `<style>
body{background:#000}
body::after{display:none}
.cell{position:absolute}
.pane{background:#0f0f0c;border-radius:22px}
nav div,.name{color:${STONE}}
.print{box-shadow:none}
h1{font-size:54px;line-height:1.02}
.cta{display:inline-block;margin-top:36px;background:#d1fe17;color:#000;font-size:15px;font-weight:600;padding:13px 22px;border-radius:999px}
.name{position:absolute;left:20px;bottom:16px}
.head{position:absolute;left:83.333%;top:9px;width:14px;height:18px;margin-left:-7px;border-radius:4px;background:#d1fe17;clip-path:polygon(0 0,100% 0,100% 60%,50% 100%,0 60%)}
.stem{position:absolute;left:83.333%;top:20px;height:30px;width:2px;background:#d1fe17}
.ticks{position:absolute;left:0;right:0;top:34px;height:8px;border-bottom:1px solid #4a4a42;background:repeating-linear-gradient(90deg,#3a3a33 0 1px,transparent 1px 18.2px)}
.art{position:absolute;left:0;right:0;top:0;bottom:36px;height:auto;display:flex;align-items:center;justify-content:center;gap:12px}
</style>`;

const cell = (art, w, h, extra = "") => `<div class="print" style="width:${w}px;height:${h}px;${extra}">${art}</div>`;
const col = 1312 / 3;
const stage = (i, name, art) => `<div class="cell pane" style="left:${i * (col + 6)}px;width:${col - 12}px;top:530px;height:210px"><div class="art">${art}</div><div class="name">${name}</div></div>`;

const mocks = {
  [NAME]: grid + nav
    + `<div class="abs" style="left:64px;top:80px;width:1314px;height:740px;">
<div class="cell" style="left:0;top:0;width:${col}px;height:464px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding-left:0">${title(54).replace("Generate video.<br>Keep the cut.", HEAD)}<span class="cta">Start creating</span></div>
<div class="cell" style="left:${col}px;top:0;width:${col * 2}px;height:464px;display:flex;align-items:center;justify-content:flex-end">${cell(tiles(1, true), 742, 464, "border-radius:22px")}</div>
<div class="abs" style="left:0;right:0;top:500px;height:2px;border-radius:2px;background:#2a2923"></div>
${stage(0, "generate", [0, 1, 2].map((k) => cell(take(k), 118, 80, "border-radius:12px")).join(""))}
${stage(1, "pick", cell(take(0), 208, 130, "border-radius:14px;outline:2px solid #fbf8ef"))}
${stage(2, "edit", cell(tiles(1, true), 196, 124, "border-radius:14px") + cell(tiles(1, true, "360 60 160 160"), 124, 124, "border-radius:62px;outline:2px solid ${EDIT}"))}
<div class="abs" style="left:0;right:0;top:480px;z-index:3"><span class="stem"></span><span class="head"></span></div>
</div>`,
};

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
for (const [name, html] of Object.entries(mocks)) {
  writeFileSync(`${dir}/${name}.html`, `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${html}</body>`);
  await p.goto(`file://${dir}/${name}.html`);
  await p.screenshot({ path: `${dir}/${name}.png` });
  writeFileSync(`${dir}/${name}.html`, `<!doctype html><meta charset="utf-8"><style>${css}html{background:#000}</style><body>${html}<script>document.body.style.zoom=Math.min(innerWidth/1440,innerHeight/860)</script></body>`);
}
await b.close();
