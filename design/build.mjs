
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;
const INK = "#efe9da", ACC = "#d1fe17", PAPER = "#12110d";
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
    body += `<path d="${d}" fill="none" stroke="${hot ? ACC : INK}" stroke-width="11"/>`;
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
    rings += `<circle cx="${cx}" cy="${base}" r="${rad}" fill="${i % 2 ? (hot ? ACC : INK) : PAPER}" opacity="${hot ? 1 : Math.max(0.12, 1 - i * 0.075)}"/>`;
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

const mocks = {
  "a-maze-title-left": nav + `<div class="abs" style="left:-80px;top:-60px;width:1600px;height:1000px;opacity:.045;rotate:-8deg">${truchet(4)}</div>`
    + `<div class="abs" style="left:64px;top:190px">${title(84)}</div>`
    + player(truchet, "a maze that finds its way", "left:696px;top:76px;width:680px")
    + stages(truchet, "reroute this corner", "340 60 160 160", "left:64px;right:64px;top:582px"),
  "b-sunrise-centred": nav + `<div class="abs" style="inset:0;background:radial-gradient(60% 55% at 50% 52%,#2a2618,transparent 70%)"></div>`
    + `<div class="abs" style="left:0;right:0;top:80px;text-align:center"><h1 style="font-size:56px">Generate video. <span style="color:#8d887c">Keep the cut.</span></h1></div>`
    + player(sunrise, "sunrise over still water", "left:460px;top:162px;width:520px")
    + stages(sunrise, "make the sun green", "310 180 180 180", "left:150px;right:150px;top:580px"),
  "c-silk-split": nav + `<div class="abs" style="left:0;top:0;bottom:0;width:520px;opacity:.28;mask-image:linear-gradient(#000,transparent 85%)">${ribbon(2)}</div><div class="abs" style="left:520px;top:0;bottom:0;right:0;background:#0a0a08;border-left:1px solid #1f1e19"></div>`
    + `<div class="abs" style="left:64px;bottom:72px">${title(62)}</div>`
    + player(ribbon, "silk in slow wind", "left:688px;top:80px;width:584px")
    + stages(ribbon, "light up one fold", "345 75 140 140", "left:552px;right:32px;top:574px"),
};

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
for (const [name, html] of Object.entries(mocks)) {
  writeFileSync(`${dir}/${name}.html`, `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${html}</body>`);
  await p.goto(`file://${dir}/${name}.html`);
  await p.screenshot({ path: `${dir}/${name}.png` });
}
await b.close();
