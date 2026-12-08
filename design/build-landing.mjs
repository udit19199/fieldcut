
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;

const ring = (d, k, solid) => solid
  ? `<path d="${d}" fill="#fff" stroke="#000" stroke-width="2"/>`
  : `<path d="${d}" fill="#000" stroke="#fff" stroke-width="${1 + k}" stroke-opacity="${0.2 + 0.8 * k}"/>`;

const shape = (cx, cy, r, sides, mix, rot) => {
  let d = "";
  for (let i = 0; i <= 72; i++) {
    const a = i / 72 * Math.PI * 2, s = Math.PI * 2 / sides;
    const poly = Math.cos(s / 2) / Math.cos(((a % s) + s) % s - s / 2);
    const k = r * (1 - mix + mix * poly * 1.15);
    d += (d ? "L" : "M") + (cx + Math.cos(a + rot) * k).toFixed(1) + " " + (cy + Math.sin(a + rot) * k).toFixed(1);
  }
  return d + "Z";
};

function bounce(take, edit) {
  const x = [[40, 520, 940, 1240], [40, 300, 560, 820, 1040, 1240], [40, 900, 1240]][take];
  const h = [[400, 280, 150], [200, 180, 160, 140, 110], [420, 130]][take].slice();
  if (edit) h[1] = 430;
  let out = "";
  const n = 58;
  for (let k = 0; k <= n; k++) {
    const px = 40 + 1200 * k / n;
    let i = 0; while (i < h.length - 1 && px > x[i + 1]) i++;
    const u = (px - x[i]) / (x[i + 1] - x[i]);
    out += ring(shape(px, 510 - 4 * h[i] * u * (1 - u), 46, 4, 0, 0), k / n, edit && i === 1);
  }
  return out;
}

function morph(take, edit) {
  const sides = [4, 3, 6][take];
  let out = "";
  const n = 34;
  for (let k = 0; k <= n; k++) {
    const u = k / n, hot = edit && u > 0.38 && u < 0.62;
    const r = 70 + 110 * Math.sin(u * Math.PI) + (hot ? 55 * Math.sin((u - 0.38) / 0.24 * Math.PI) : 0);
    out += ring(shape(190 + 900 * u, 290 + Math.sin(u * Math.PI * 2 + take) * 40, r, sides, u, u * 2.2), u, hot);
  }
  return out;
}

function spiral(take, edit) {
  const turns = [2.6, 1.7, 3.8][take];
  let out = "";
  const n = 70;
  for (let k = 0; k <= n; k++) {
    const u = k / n, a = u * turns * Math.PI * 2, R = 240 * (1 - u * 0.75);
    out += ring(shape(640 + Math.cos(a) * R * 1.5, 280 + Math.sin(a) * R * 0.8, 24 + u * 70, 4, 0, 0), u, edit && u > 0.45 && u < 0.62);
  }
  return out;
}

const art = (fn, take = 0, edit = false, view = "0 0 1280 580") => `<svg viewBox="${view}" preserveAspectRatio="xMidYMid meet">${fn(take, edit)}</svg>`;

const css = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#000;color:#fff}
body{width:1440px;font-family:"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
svg{display:block;width:100%;height:100%}
nav{display:flex;justify-content:space-between;align-items:center;padding:28px 56px;font-size:17px;font-weight:600}
nav div{display:flex;gap:32px;font-weight:400;font-size:14px;color:#8c8c8c}
h1{font-weight:500;letter-spacing:-.055em;line-height:.92}
h2{font-weight:500;font-size:72px;letter-spacing:-.045em;line-height:1}
p{color:#8c8c8c;font-size:20px;margin-top:18px;line-height:1.5}
.cta{display:inline-block;background:#d1fe17;color:#000;font-size:16px;font-weight:600;padding:16px 30px;border-radius:999px}
.hero{height:860px;position:relative;overflow:hidden}
.time{position:absolute;left:56px;right:56px;bottom:44px;height:1px;background:#333}
.time i{position:absolute;left:66%;top:-10px;width:2px;height:21px;background:#fff}
.time i::before{content:"";position:absolute;left:-6px;top:-8px;width:14px;height:12px;border-radius:3px;background:#fff}
section{padding:130px 56px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:56px}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;width:100%}
.card{background:#0c0c0c;border-radius:24px;aspect-ratio:1280/760;padding:24px}
.big{background:#0c0c0c;border-radius:32px;width:1100px;height:540px;padding:20px}
footer{padding:100px 56px 140px;display:flex;flex-direction:column;align-items:center;gap:36px}
`;

const nav = `<nav>Fieldcut<div><span>Docs</span><span>Sign in</span><span style="color:#fff">Sign up</span></div></nav>`;
const below = (fn) => `
<section><div><h2>Describe it once.</h2><p>Get a few takes of your video.</p></div><div class="three">${[0, 1, 2].map((t) => `<div class="card">${art(fn, t)}</div>`).join("")}</div></section>
<section><div><h2>Pick the one you like.</h2></div><div class="big">${art(fn, 0)}</div></section>
<section><div><h2>Change only what’s off.</h2><p>The rest stays exactly as it was.</p></div><div class="big">${art(fn, 0, true)}</div></section>
<footer><h2>Start your first cut.</h2><span class="cta">Start creating</span></footer>`;

const mocks = {
  "j1-giant-type": nav + `<div class="hero" style="height:780px">
<div style="position:absolute;left:0;right:0;bottom:60px;right:0;height:350px">${art(bounce, 0, false, "0 30 1280 530")}</div>
<div style="position:relative;padding:56px 56px 0;display:flex;justify-content:space-between;align-items:flex-start"><h1 style="font-size:132px">Make it.<br>Then fix it.</h1><span class="cta" style="margin-top:24px">Start creating</span></div>
<div class="time"><i></i></div></div>` + below(bounce),
  "j2-centred-stage": nav + `<div class="hero" style="height:780px;text-align:center">
<h1 style="font-size:96px;padding-top:36px">Video you can still change.</h1>
<div style="margin-top:36px"><span class="cta">Start creating</span></div>
<div style="height:420px;margin-top:20px">${art(morph, 0)}</div>
<div class="time"><i></i></div></div>` + below(morph),
  "j3-split": nav + `<div class="hero" style="height:780px">
<div style="position:absolute;right:-170px;top:40px;width:1160px;height:640px">${art(spiral, 0, false, "200 0 880 560")}</div>
<div style="position:relative;padding:190px 56px 0;width:640px"><h1 style="font-size:108px">Don’t start<br>over.</h1><p style="margin:28px 0 36px">Generate a video, then edit just the part you want.</p><span class="cta">Start creating</span></div>
<div class="time"><i></i></div></div>` + below(spiral),
};

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
for (const [name, html] of Object.entries(mocks)) {
  const file = `${dir}/${name}.html`;
  const doc = (extra) => `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${html}${extra}</body>`;
  writeFileSync(file, doc(""));
  await p.goto("file://" + file);
  await p.screenshot({ path: `${dir}/${name}.png` });
  await p.screenshot({ path: `${dir}/${name}-full.png`, fullPage: true });
  writeFileSync(file, doc("<script>document.body.style.zoom=innerWidth/1440</script>"));
}
await b.close();
