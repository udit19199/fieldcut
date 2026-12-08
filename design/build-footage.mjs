
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;

const shot = (clip, w, h, { zoom = 1, at = [0.5, 0.5], filter = "none", extra = "", t = 1, r = 14 } = {}) =>
  `<div class="shot" style="width:${w}px;height:${h}px;border-radius:${r}px;${extra}"><img src="${clip}-${t}.jpg" style="transform-origin:${at[0] * 100}% ${at[1] * 100}%;transform:scale(${zoom});filter:${filter}"></div>`;

const GRADE = "saturate(1.35) contrast(1.08) brightness(1.08)";

function lens(c, d, accent) {
  const h = d * 2.8, w = h * 16 / 9;
  return `<div style="flex:none;width:${d}px;height:${d}px;border-radius:50%;outline:2px solid ${accent};filter:${GRADE};background:url(${c.clip}-1.jpg) ${d / 2 - c.at[0] * w}px ${d / 2 - c.at[1] * h}px / ${w}px ${h}px no-repeat"></div>`;
}

function parts(c, accent, muted) {
  const flat = muted ? "grayscale(1) brightness(.9)" : "none";
  const box = (w, h) => `<span style="position:absolute;left:${c.at[0] * w - h * 0.17}px;top:${c.at[1] * h - h * 0.17}px;width:${h * 0.34}px;height:${h * 0.34}px;border:2px solid ${accent};border-radius:8px"></span>`;
  const marked = (w, h, r) => `<div style="position:relative">${shot(c.clip, w, h, { filter: GRADE, r })}${box(w, h)}</div>`;
  const takes = (w, h) => [[1, [0.5, 0.5], 1], [1.35, c.at, 3], [1.8, [0.7, 0.4], 1]].map(([zoom, at, t]) => shot(c.clip, w, h, { zoom, at, t, filter: flat, r: 10 })).join("");
  const pick = (w, h) => shot(c.clip, w, h, { filter: flat, extra: "outline:2px solid #efe9da;outline-offset:3px" });
  const edit = (w, h, d) => marked(w, h, 14) + lens(c, d, accent);
  return { marked, takes, pick, edit };
}

const css = `
*{box-sizing:border-box;margin:0;padding:0}
body{width:1440px;height:860px;overflow:hidden;position:relative;background:#000;color:#efe9da;font-family:"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
html{background:#000}
nav{position:absolute;top:28px;left:64px;right:64px;display:flex;justify-content:space-between;font-weight:600;font-size:16px}
nav div,.name{font:400 12px ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.05em;color:#8a857b}
nav div{display:flex;gap:24px}
h1{font-weight:500;letter-spacing:-.045em;line-height:1.04;color:#fbf8ef;font-size:56px}
.cta{display:inline-block;margin-top:32px;background:#efe9da;color:#000;font-size:15px;font-weight:600;padding:13px 24px;border-radius:999px}
.abs{position:absolute}
.shot{overflow:hidden;flex:none;position:relative;isolation:isolate}
.shot img{width:100%;height:100%;object-fit:cover;display:block}
.line{height:2px;border-radius:2px;background:#2a2923}
.head{position:absolute;width:14px;height:18px;margin-left:-7px;top:-9px;background:#d1fe17;border-radius:4px;clip-path:polygon(0 0,100% 0,100% 60%,50% 100%,0 60%)}
.stem{position:absolute;width:2px;margin-left:-1px;top:0;height:20px;background:#d1fe17}
.stages{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.stage{display:flex;flex-direction:column;justify-content:space-between;height:200px;padding:18px 0 4px;align-items:center}
.pane .stage{background:#0e0e0c;border-radius:22px;padding:18px 0 16px}
.art{display:flex;align-items:center;justify-content:center;gap:12px;flex:1}
`;

const nav = `<nav>Fieldcut<div><span>docs</span><span>sign in</span><span style="color:#fbf8ef">sign up</span></div></nav>`;
const stages = (p, top, pane, left = 64, right = 64) => `<div class="abs" style="left:${left}px;right:${right}px;top:${top}px">
<div class="line" style="position:relative"><span class="stem" style="left:83.5%"></span><span class="head" style="left:83.5%"></span></div>
<div class="stages ${pane ? "pane" : ""}" style="margin-top:28px">
<div class="stage"><div class="art">${p.takes(120, 74)}</div><div class="name">generate</div></div>
<div class="stage"><div class="art">${p.pick(200, 112)}</div><div class="name">pick</div></div>
<div class="stage"><div class="art">${p.edit(192, 108, 118)}</div><div class="name">edit</div></div>
</div></div>`;

const coast = { clip: "coast-drive", at: [0.16, 0.49] };
const city = { clip: "night-city", at: [0.8, 0.55] };
const shoes = { clip: "red-sneakers", at: [0.34, 0.7] };

const side = (p, pane) => nav
  + `<div class="abs" style="left:64px;top:236px"><h1>Don’t reroll.<br>Recut.</h1><span class="cta">Start creating</span></div>`
  + `<div class="abs" style="left:552px;top:80px">${p.marked(824, 464, 22)}</div>`
  + stages(p, 580, pane);

const centred = (p) => nav
  + `<div class="abs" style="left:0;right:0;top:72px;text-align:center"><h1 style="font-size:46px">Don’t reroll. Recut.</h1></div>`
  + `<div class="abs" style="left:360px;top:152px">${p.marked(720, 405, 22)}</div>`
  + stages(p, 592, false);

const mirrored = (p) => nav
  + `<div class="abs" style="left:64px;top:80px">${p.marked(824, 464, 22)}</div>`
  + `<div class="abs" style="left:952px;top:236px"><h1>Don’t reroll.<br>Recut.</h1><span class="cta">Start creating</span></div>`
  + stages(p, 580, true);

const mocks = {
  "f1-road-periwinkle": side(parts(coast, "#a9a4ff"), true),
  "f2-city-iceblue": centred(parts(city, "#a8d4f0")),
  "f3-shoes-lilac": mirrored(parts(shoes, "#d3b4f5")),
  "f4-road-quiet-butter": side(parts(coast, "#f1d493", true), false),
};

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
for (const [name, html] of Object.entries(mocks)) {
  const file = `${dir}/${name}.html`;
  const doc = (extra) => `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${html}${extra}</body>`;
  writeFileSync(file, doc(""));
  await p.goto("file://" + file, { waitUntil: "load" });
  await p.screenshot({ path: `${dir}/${name}.png` });
  writeFileSync(file, doc("<script>document.body.style.zoom=Math.min(innerWidth/1440,innerHeight/860)</script>"));
}
await b.close();
