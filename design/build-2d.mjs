
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;

function ball() {
  const FLOOR = 306, R = 19;
  const takes = [
    { x: [50, 235, 430, 595], h: [235, 150, 80] },
    { x: [50, 160, 270, 380, 490, 595], h: [105, 95, 85, 75, 65] },
    { x: [50, 470, 595], h: [262, 55] },
  ];
  const edited = { x: takes[0].x, h: [235, 265, 80] };
  const at = (path, t) => {
    const x = path.x[0] + (path.x.at(-1) - path.x[0]) * t;
    let i = 0;
    while (i < path.h.length - 1 && x > path.x[i + 1]) i++;
    const u = (x - path.x[i]) / (path.x[i + 1] - path.x[i]);
    return [x, FLOOR - R - 4 * path.h[i] * u * (1 - u), u, i];
  };
  const dot = ([x, y, u], fill, opacity = 1) => {
    const squash = u < 0.04 || u > 0.96 ? 1.28 : 1;
    return `<ellipse cx="${x}" cy="${y + R * (1 - 1 / squash)}" rx="${R * squash}" ry="${R / squash}" fill="${fill}" opacity="${opacity}"/>`;
  };
  return (take, { t = 1, edit = false, view = "0 0 640 360" } = {}) => {
    const path = edit ? edited : takes[take];
    let body = `<rect width="640" height="360" fill="#11110e"/><rect x="24" y="${FLOOR}" width="592" height="2" rx="1" fill="#3b3932"/>`;
    if (edit) {
      let d = "";
      for (let s = 0; s <= 1; s += 0.004) { const q = at(takes[0], s); if (q[3] === 1) d += (d ? "L" : "M") + q[0] + " " + q[1]; }
      body += `<path d="${d}" fill="none" stroke="#8a857b" stroke-width="2" stroke-dasharray="3 8" stroke-linecap="round"/>`;
    }
    for (let k = 0; k <= 30; k++) {
      const s = k / 30;
      if (s > t) break;
      const q = at(path, s);
      const changed = edit && q[3] === 1;
      body += dot(q, changed ? "#a9a4ff" : "#efe9da", changed ? 0.8 : 0.18 + 0.42 * (1 - (t - s)));
    }
    const now = at(path, t);
    body += dot(now, edit && now[3] === 1 ? "#a9a4ff" : "#efe9da");
    return `<svg viewBox="${view}">${body}</svg>`;
  };
}

function paper() {
  const frond = (lobes, len, wide) => {
    const left = [], right = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80, w = wide * Math.sin(Math.PI * u) ** 0.5 * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * u * lobes)));
      left.push([-w - 5, len / 2 - len * u]);
      right.push([w + 5, len / 2 - len * u]);
    }
    return "M" + [...left, ...right.reverse()].map((q) => q.map((v) => v.toFixed(1)).join(" ")).join("L") + "Z";
  };
  const blob = (r, n, a) => {
    let d = "";
    for (let i = 0; i <= 90; i++) { const th = i / 90 * Math.PI * 2, k = r * (1 + a * Math.sin(th * n)); d += (d ? "L" : "M") + (Math.cos(th) * k).toFixed(1) + " " + (Math.sin(th) * k).toFixed(1); }
    return d + "Z";
  };
  const CREAM = "#efe9da", STONE = "#8a857b";
  const takes = [
    [[frond(4, 300, 66), 170, 190, -14, CREAM], [blob(58, 5, 0.22), 380, 120, 0, STONE], [blob(78, 3, 0.16), 470, 250, 30, CREAM], [frond(3, 150, 30), 320, 260, 52, STONE]],
    [[blob(105, 6, 0.2), 200, 170, 0, STONE], [frond(5, 290, 46), 430, 185, 22, CREAM], [blob(44, 3, 0.2), 540, 90, 0, CREAM], [frond(3, 170, 36), 120, 260, -60, CREAM]],
    [[frond(3, 280, 92), 320, 185, 8, CREAM], [frond(4, 220, 40), 140, 200, -35, STONE], [frond(4, 220, 40), 500, 170, 40, STONE], [blob(36, 8, 0.25), 480, 80, 0, CREAM]],
  ];
  return (take, { t = 1, edit = false, view = "0 0 640 360" } = {}) => {
    let body = `<rect width="640" height="360" fill="#11110e"/>`;
    takes[take].forEach(([d, x, y, rot, fill], i) => {
      const changed = edit && i === 1;
      const drift = (t - 0.83) * (i % 2 ? 1 : -1);
      if (changed) body += `<path d="${d}" transform="translate(${x} ${y})" fill="none" stroke="#8a857b" stroke-width="2" stroke-dasharray="3 8"/>`;
      body += `<path d="${changed ? blob(80, 7, 0.3) : d}" transform="translate(${x + drift * 50} ${y + drift * 22}) rotate(${rot + drift * 40})" fill="${changed ? "#a9a4ff" : fill}"/>`;
    });
    return `<svg viewBox="${view}">${body}</svg>`;
  };
}

const css = `
*{box-sizing:border-box;margin:0;padding:0}
html{background:#000}
body{width:1440px;height:860px;overflow:hidden;position:relative;background:#000;color:#efe9da;font-family:"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
nav{position:absolute;top:28px;left:64px;right:64px;display:flex;justify-content:space-between;font-weight:600;font-size:16px}
nav div,.name{font:400 12px ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.05em;color:#8a857b}
nav div{display:flex;gap:24px}
h1{font-weight:500;letter-spacing:-.045em;line-height:1.04;color:#fbf8ef;font-size:56px}
.cta{display:inline-block;margin-top:32px;background:#efe9da;color:#000;font-size:15px;font-weight:600;padding:13px 24px;border-radius:999px}
.abs{position:absolute}
svg{display:block;width:100%;height:100%}
.f{overflow:hidden;border-radius:12px;flex:none;outline:1px solid #26251f;outline-offset:-1px}
#player{left:552px;top:80px;width:824px;height:464px;border-radius:22px}
.line{position:absolute;left:64px;width:1312px;top:564px;height:32px}
.line::before{content:"";position:absolute;left:0;right:0;top:15px;height:2px;border-radius:2px;background:#2a2923}
.head{position:absolute;width:14px;height:18px;margin-left:-7px;top:4px;background:#d1fe17;clip-path:polygon(0 0,100% 0,100% 60%,50% 100%,0 60%);border-radius:4px}
.stem{position:absolute;width:2px;margin-left:-1px;top:16px;height:14px;background:#d1fe17}
input{position:absolute;inset:0;width:100%;opacity:0;cursor:ew-resize}
.stages{position:absolute;left:64px;width:1312px;top:610px;display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.stage{display:flex;flex-direction:column;justify-content:space-between;align-items:center;height:200px;padding:18px 0 16px;background:#0e0e0c;border-radius:22px}
.art{flex:1;display:flex;align-items:center;justify-content:center;gap:12px;position:relative;width:100%}
`;

function page(make) {
  const f = (w, h, svg, extra = "") => `<div class="f" style="width:${w}px;height:${h}px;${extra}">${svg}</div>`;
  const frame = make === "ball" ? ball() : paper();
  const lens = make === "ball" ? "220 0 230 230" : "290 30 180 180";
  document.querySelector("#generate").innerHTML = [0, 1, 2].map((k) => f(124, 78, frame(k))).join("");
  document.querySelector("#pick").innerHTML =
    f(132, 80, frame(1), "position:absolute;left:62px;opacity:.3;rotate:-7deg")
    + f(132, 80, frame(2), "position:absolute;right:62px;opacity:.3;rotate:7deg")
    + f(188, 112, frame(0), "position:relative;outline:2px solid #efe9da;box-shadow:0 14px 30px #000")
    + '<svg style="position:absolute;width:26px;height:26px;left:258px;top:86px" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-4 7z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>';
  document.querySelector("#edit").innerHTML = f(192, 108, frame(0, { edit: true })) + f(118, 118, frame(0, { edit: true, view: lens }), "border-radius:59px;outline:2px solid #a9a4ff");
  const draw = (v) => {
    document.querySelector("#player").innerHTML = frame(0, { t: v, edit: v > 2 / 3 });
    for (const el of document.querySelectorAll(".head,.stem")) el.style.left = v * 100 + "%";
  };
  const input = document.querySelector("input");
  input.addEventListener("input", () => draw(Number(input.value)));
  draw(Number(input.value));
}

const html = (make, fit) => `<!doctype html><meta charset="utf-8"><style>${css}</style><body>
<nav>Fieldcut<div><span>docs</span><span>sign in</span><span style="color:#fbf8ef">sign up</span></div></nav>
<div class="abs" style="left:64px;top:236px"><h1>Don’t reroll.<br>Recut.</h1><span class="cta">Start creating</span></div>
<div class="abs f" id="player"></div>
<div class="line"><span class="stem"></span><span class="head"></span><input type="range" min="0" max="1" step="0.002" value="0.834" aria-label="Playhead"></div>
<div class="stages">${["generate", "pick", "edit"].map((n) => `<div class="stage"><div class="art" id="${n}"></div><div class="name">${n}</div></div>`).join("")}</div>
<script>${ball}\n${paper}\n${page}\npage("${make}");${fit ? "document.body.style.zoom=Math.min(innerWidth/1440,innerHeight/860)" : ""}</script></body>`;

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
for (const [name, make] of [["h1-bounce", "ball"], ["h2-cutpaper", "paper"]]) {
  const file = `${dir}/${name}.html`;
  writeFileSync(file, html(make, false));
  await p.goto("file://" + file);
  await p.screenshot({ path: `${dir}/${name}.png` });
  await p.locator("input").fill("0.3");
  await p.screenshot({ path: `${dir}/${name}-dragged.png` });
  writeFileSync(file, html(make, true));
}
console.log("errors", errors);
await b.close();
