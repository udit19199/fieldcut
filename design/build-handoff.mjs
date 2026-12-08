import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const dir = import.meta.dirname;

function scene(take, e = 0, view) {
  const V = [{ mx: 640, my: 120, bx: 300, s: 1 }, { mx: 570, my: 150, bx: 400, s: 1.35 }, { mx: 200, my: 110, bx: 560, s: .75 }][take];
  const H = 262, r = 46 + 38 * e;
  let o = '<rect width="800" height="450" fill="#060606"/>';
  for (let i = 0; i < 90; i++) o += '<circle cx="' + (i * 137.5 % 800).toFixed(1) + '" cy="' + (i * 71.3 % 235).toFixed(1) + '" r="' + (i % 7 ? .8 : 1.7) + '" fill="#fff" opacity="' + (.25 + (i % 5) * .13) + '"/>';
  for (let k = 6; k >= 1; k--) o += '<circle cx="' + V.mx + '" cy="' + V.my + '" r="' + (r + k * 11) + '" fill="none" stroke="#fff" opacity="' + (.172 - k * .028) + '"/>';
  o += '<circle cx="' + V.mx + '" cy="' + V.my + '" r="' + r + '" fill="#f4f4f4"/>';
  for (const [dx, dy, cr] of [[-.3, -.2, .17], [.28, .12, .24], [-.08, .46, .1]]) o += '<circle cx="' + (V.mx + dx * r) + '" cy="' + (V.my + dy * r) + '" r="' + cr * r + '" fill="#d4d4d4"/>';
  const ridge = (y, a, f, fill, op) => { let d = "M0 " + H; for (let x = 0; x <= 800; x += 10) d += "L" + x + " " + (y - Math.abs(Math.sin(x * f + take * 2)) * a - Math.abs(Math.sin(x * f * 2.7)) * a * .35).toFixed(1); return '<path d="' + d + 'L800 ' + H + 'Z" fill="' + fill + '" stroke="#fff" stroke-opacity="' + op + '"/>'; };
  o += ridge(H - 6, 62, .0085, "#101010", .35) + ridge(H, 28, .016, "#0a0a0a", .55);
  o += '<rect y="' + H + '" width="800" height="' + (450 - H) + '" fill="#050505"/>';
  for (let i = 0; i < 20; i++) {
    const y = H + 5 + i * i * .46 + i * 2;
    let d = "";
    for (let x = 0; x <= 800; x += 8) d += (x ? "L" : "M") + x + " " + (y + Math.sin(x * (.05 - i * .0015) + i * 1.7 + take) * (1 + i * .22)).toFixed(1);
    o += '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="' + (.6 + i * .04) + '" opacity="' + (.12 + i * .012) + '" stroke-dasharray="' + (30 + i * 6) + " " + (8 + (i % 4) * 9) + '"/>';
  }
  for (let i = 0; i < 16; i++) { const w = (r * 1.5) * (1 - i / 22) * (.5 + (i * 37 % 10) / 14); o += '<rect x="' + (V.mx - w / 2 + (i % 2 ? 7 : -7)) + '" y="' + (H + 6 + i * 10) + '" width="' + w + '" height="2" rx="1" fill="#fff" opacity="' + (.7 - i * .035) + '"/>'; }
  o += '<g transform="translate(' + V.bx + ' ' + (H + 46) + ') scale(' + V.s + ')"><path d="M-62 0H66L46 22H-44Z" fill="#fff"/><path d="M0 -4V-112" stroke="#fff" stroke-width="2.5"/><path d="M5 -108C44 -80 58 -40 56 -10H5Z" fill="#fff"/><path d="M-5 -92C-24 -66 -40 -38 -48 -10H-5Z" fill="#bdbdbd"/><path d="M0 -112l18 5-18 6z" fill="#fff"/><path d="M-50 30H54M-30 38H34M-14 46H18" stroke="#fff" opacity=".4" stroke-width="2"/></g>';
  [[-170, -30, 1], [-130, -52, .8], [-205, -62, .65], [-105, -14, .55], [-235, -24, .5]].forEach(([dx, dy, s], i) => {
    o += '<path transform="translate(' + (V.mx + dx) + ' ' + (V.my + dy + (1 - e) * 18) + ') scale(' + s + ')" d="M-16 0Q-8 -10 0 0Q8 -10 16 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="' + Math.max(0, e * 1.6 - i * .12) + '"/>';
  });
  return '<svg viewBox="' + (view || "0 0 800 450") + '" preserveAspectRatio="xMidYMid slice">' + o + "</svg>";
}

const PREVIEW = { x: 240, y: 138, w: 640, h: 360 };
const SLOTS = [0, 1, 2].map((i) => ({ x: 25 + i * (348.667 + 12), y: 220, w: 348.667, h: 196.125 }));
const COMPOSER = { x: 240, y: 585, w: 640, h: 94 };

const css = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:860px;overflow:hidden;background:#000;color:#f5f3ef;font-family:"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
body{display:grid;place-items:center;position:relative}
.window{position:relative;z-index:1;display:grid;grid-template-rows:40px minmax(0,1fr);width:1120px;height:700px;overflow:hidden;border:1px solid rgb(255 255 255/.1);border-radius:16px;background:rgb(10 9 8/.78);backdrop-filter:blur(28px) saturate(150%);box-shadow:inset 0 1px 0 rgb(255 255 255/.05),0 40px 80px -24px rgb(0 0 0/.9);transform:translateY(calc(var(--rise,0) * 130%))}
.bar{display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid rgb(255 255 255/.07);background:rgb(255 255 255/.02);font-size:13px;font-weight:600}
.body{position:relative;min-height:0}
#dots{position:absolute;inset:0;z-index:2;pointer-events:none}
.globe{position:absolute;inset:0;z-index:0}
.slot{position:absolute;z-index:1;border-radius:8px;outline:1px solid rgb(255 255 255/.1);outline-offset:-1px;opacity:var(--ui,0)}
.composer{position:absolute;left:0;right:0;bottom:20px;display:grid;gap:4px;width:min(80%,640px);margin:0 auto;padding:8px;border:1px solid rgb(255 255 255/.09);border-radius:10px;background:rgb(17 16 15/.68);backdrop-filter:blur(18px) saturate(160%);box-shadow:inset 0 1px 0 rgb(255 255 255/.05),0 16px 40px -16px rgb(0 0 0/.9);opacity:var(--ui,0)}
.prompt{display:flex;min-height:40px;align-items:center;padding:6px 8px 4px;font-size:14px;line-height:22px;color:#858585}
.controls{display:flex}
.generate{margin-left:auto;padding:7px 14px;border-radius:8px;background:#d1fe17;color:#000;font-size:13px;font-weight:600}
.window.ghost .bar{border-bottom-color:transparent;background:none}
.window.ghost .bar span{color:#9b968e;opacity:var(--ui,0)}
.window.ghost .composer{background:none;border-color:transparent;box-shadow:none;backdrop-filter:none}
.window.ghost .prompt{color:#6f6a62}
.window.ghost .generate{background:none;color:#6f6a62;outline:none}
.label{position:absolute;left:24px;bottom:18px;font:400 11px ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.04em;color:#6f6a62}
`;

const composer = `
<div class="composer">
  <div class="prompt">Describe the shot…</div>
  <div class="controls"><span class="generate">Generate</span></div>
</div>`;

const artBank = [0, 1, 2].map((t) => '<div data-art hidden>' + scene(t) + "</div>").join("");

const engine = (cfg) => `
(async () => {
  const cfg = __CFG__;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const mix = (a, b, p) => a + (b - a) * p;
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const smooth = (v) => v * v * (3 - 2 * v);
  const mixColor = (a, b, p) => [mix(a[0], b[0], p), mix(a[1], b[1], p), mix(a[2], b[2], p)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cvs = document.querySelector("#dots");
  const ctx = cvs.getContext("2d");
  cvs.width = Math.round(cfg.w * dpr);
  cvs.height = Math.round(cfg.h * dpr);
  cvs.style.width = cfg.w + "px";
  cvs.style.height = cfg.h + "px";
  ctx.scale(dpr, dpr);
  const arts = Array.from(document.querySelectorAll("[data-art]"));
  function svgUrl(svg) {
    const copy = svg.cloneNode(true);
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", "800");
    copy.setAttribute("height", "450");
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  }
  async function raster(take, w, h) {
    const svg = arts[take] && arts[take].querySelector("svg");
    if (!svg) return null;
    const img = new Image();
    img.src = svgUrl(svg);
    await img.decode();
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  }
  const dots = [];
  for (const rect of cfg.rects || []) {
    const data = await raster(rect.take, rect.w, rect.h);
    const cols = Math.max(1, Math.round(rect.w / cfg.cell));
    const rows = Math.max(1, Math.round(rect.h / cfg.cell));
    const cw = rect.w / cols;
    const ch = rect.h / rows;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = Math.min(data.width - 1, Math.round((gx + 0.5) * cw * dpr));
        const py = Math.min(data.height - 1, Math.round((gy + 0.5) * ch * dpr));
        const i = (py * data.width + px) * 4;
        dots.push({ fx: rect.x + (gx + 0.5) * cw, fy: rect.y + (gy + 0.5) * ch, cw, ch, color: [data.data[i], data.data[i + 1], data.data[i + 2]], delay: Math.random() });
      }
    }
  }
  if (cfg.chrome) {
    const data = await raster(0, 800, 450);
    const shapes = [];
    const line = (pts, x0, y0, x1, y1) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= n; i++) pts.push([mix(x0, x1, i / n), mix(y0, y1, i / n)]);
    };
    const arc = (pts, cx, cy, r, a0, a1) => {
      const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) * r));
      for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    };
    const roundRect = (x, y, w, h, r) => {
      const pts = [];
      shapes.push(pts);
      line(pts, x + r, y, x + w - r, y);
      arc(pts, x + w - r, y + r, r, -Math.PI / 2, 0);
      line(pts, x + w, y + r, x + w, y + h - r);
      arc(pts, x + w - r, y + h - r, r, 0, Math.PI / 2);
      line(pts, x + w - r, y + h, x + r, y + h);
      arc(pts, x + r, y + h - r, r, Math.PI / 2, Math.PI);
      line(pts, x, y + h - r, x, y + r);
      arc(pts, x + r, y + r, r, Math.PI, Math.PI * 1.5);
    };
    const straight = (x0, y0, x1, y1) => { const pts = []; shapes.push(pts); line(pts, x0, y0, x1, y1); };
    roundRect(1, 1, cfg.w - 2, cfg.h - 2, 16);
    straight(1, 40, cfg.w - 1, 40);
    roundRect(240, 585, 640, 94, 10);
    const targets = [];
    for (const pts of shapes) {
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const len = cum[cum.length - 1];
      const count = Math.max(2, Math.round(len / cfg.spacing));
      for (let i = 0; i < count; i++) {
        const at = (i / count) * len;
        let j = 1;
        while (j < cum.length - 1 && cum[j] < at) j++;
        const f = (at - cum[j - 1]) / Math.max(0.0001, cum[j] - cum[j - 1]);
        targets.push([mix(pts[j - 1][0], pts[j][0], f), mix(pts[j - 1][1], pts[j][1], f)]);
      }
    }
    targets.forEach((p, i) => {
      const px = Math.floor(Math.random() * data.width);
      const py = Math.floor(Math.random() * data.height);
      const at = (py * data.width + px) * 4;
      dots.push({ fx: p[0], fy: p[1], cw: 1.2, ch: 1.2, color: [data.data[at], data.data[at + 1], data.data[at + 2]], flat: [245, 243, 239], delay: (1 - i / targets.length) * 0.9 });
    });
  }
  if (cfg.background) {
    const data = await raster(0, 800, 450);
    for (let i = 0; i < cfg.count; i++) {
      const px = Math.floor(Math.random() * data.width);
      const py = Math.floor(Math.random() * data.height);
      const k = (py * data.width + px) * 4;
      dots.push({ fx: 0, fy: 0, cw: 1, ch: 1, color: [data.data[k], data.data[k + 1], data.data[k + 2]], delay: Math.random() });
    }
  }
  const n = dots.length;
  dots.forEach((d, i) => {
    const y = 1 - (i / (n - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996323;
    d.sx = Math.cos(a) * ring;
    d.sy = y;
    d.sz = Math.sin(a) * ring;
  });
  let manual = null;
  const start = performance.now();
  const track = document.querySelector(".track");
  let scrollProgress = 0;
  if (cfg.scroll && track) {
    const { scroll } = await import("https://cdn.jsdelivr.net/npm/motion@15.0.1/+esm");
    scroll((progress) => { scrollProgress = progress; }, { target: track });
  }
  let shown = null;
  let last = 0;
  function draw(now) {
    const dt = Math.min(40, now - last || 16);
    last = now;
    let t = manual;
    if (t === null && cfg.scroll) {
      shown = shown === null ? scrollProgress : shown + (scrollProgress - shown) * (1 - Math.exp(-dt / 110));
      t = shown;
    } else if (t === null) {
      t = ((now - start) / cfg.cycle) % 1;
    }
    const back = cfg.scroll ? 0 : smooth(seg(t, 0.92, 1));
    const mo = cfg.morph || [0.12, 0.5];
    const m = cfg.background ? 1 : clamp(1 - smooth(seg(t, mo[0], mo[1])) + back);
    const uiRange = cfg.uiIn || [0.52, 0.64];
    const uiOut = cfg.scroll ? 1 : 1 - seg(t, 0.9, 0.98);
    const ui = cfg.background ? seg(t, 0.28, 0.5) * uiOut : seg(t, uiRange[0], uiRange[1]) * uiOut;
    document.documentElement.style.setProperty("--ui", ui.toFixed(3));
    if (cfg.background) document.documentElement.style.setProperty("--rise", (1 - smooth(seg(t, 0.18, 0.48))).toFixed(3));
    ctx.clearRect(0, 0, cfg.w, cfg.h);
    const spin = (now / 1000) * 0.22;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const ct = Math.cos(-0.28), st = Math.sin(-0.28);
    for (const d of dots) {
      const k = clamp((m - d.delay * 0.14) / 0.86);
      const rx = d.sx * cs + d.sz * sn;
      const rz = -d.sx * sn + d.sz * cs;
      const ry = d.sy * ct - rz * st;
      const rz2 = d.sy * st + rz * ct;
      const px = cfg.cx + rx * cfg.R;
      const py = cfg.cy - ry * cfg.R;
      const near = (rz2 + 1) / 2;
      const drift = Math.sin(Math.PI * k) * (d.delay - 0.5) * cfg.R * 0.55;
      const x = mix(d.fx, px, k) + drift;
      const y = mix(d.fy, py, k) - drift * 0.6;
      const w = mix(d.cw, 1.6, k);
      const h = mix(d.ch, 1.6, k);
      const shade = mix(1, 0.22 + 0.78 * near * near, k);
      const fadeRange = cfg.fade || [0.58, 0.72];
      const fade = cfg.chrome ? 1 - seg(t, fadeRange[0], fadeRange[1]) : 1;
      const c = d.flat ? mixColor(d.flat, d.color, k) : d.color;
      let alpha = mix(1, 0.18 + 0.82 * near, k) * fade;
      if (cfg.chrome) alpha *= mix(0.55, 1, k);
      if (alpha <= 0.01) continue;
      ctx.fillStyle = "rgba(" + Math.round(c[0] * shade) + "," + Math.round(c[1] * shade) + "," + Math.round(c[2] * shade) + "," + alpha.toFixed(2) + ")";
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
    }
    if (manual === null) requestAnimationFrame(draw);
  }
  window.demo = { seek: (v) => { manual = v; draw(performance.now()); } };
  if (reduce) { manual = 0.7; draw(performance.now()); } else { requestAnimationFrame(draw); }
})();
`.replace("__CFG__", JSON.stringify(cfg));

const configs = {
  "n1-preview": { w: 1120, h: 700, cell: 6, cx: 560, cy: 350, R: 240, cycle: 7000, rects: [{ ...PREVIEW, take: 1 }] },
  "n2-slots": { w: 1120, h: 700, cell: 6, cx: 560, cy: 350, R: 240, cycle: 7000, rects: SLOTS.map((s, i) => ({ ...s, take: i })) },
  "n3-chrome": { w: 1120, h: 700, cell: 6, cx: 560, cy: 350, R: 240, cycle: 7600, chrome: true, spacing: 1.5, morph: [0.1, 0.55], uiIn: [0.6, 0.72], fade: [0.64, 0.8] },
  "n3-scroll": { w: 1120, h: 700, cell: 6, cx: 560, cy: 350, R: 240, chrome: true, spacing: 1.5, morph: [0.06, 0.5], uiIn: [0.52, 0.64], fade: [0.55, 0.68], scroll: true, track: 260 },
  "n4-background": { w: 1440, h: 860, cell: 6, cx: 720, cy: 430, R: 430, cycle: 6500, background: true, count: 2800 },
};

const slot = (s) => '<div class="slot" style="left:' + s.x + 'px;top:' + s.y + 'px;width:' + s.w + 'px;height:' + s.h + 'px"></div>';

const bodies = {
  "n1-preview": '<div class="window"><div class="bar"><span>Fieldcut</span></div><div class="body">' + composer + '</div>' + slot(PREVIEW) + '<canvas id="dots"></canvas></div><div class="label">01 · preview tile</div>',
  "n2-slots": '<div class="window"><div class="bar"><span>Fieldcut</span></div><div class="body">' + composer + '</div>' + SLOTS.map(slot).join("") + '<canvas id="dots"></canvas></div><div class="label">02 · take slots</div>',
  "n3-chrome": '<div class="window ghost"><div class="bar"><span>Fieldcut</span></div><div class="body">' + composer + '</div><canvas id="dots"></canvas></div><div class="label">03 · window chrome</div>',
  "n3-scroll": '<div class="track"><div class="pin"><div class="window ghost"><div class="bar"><span>Fieldcut</span></div><div class="body">' + composer + '</div><canvas id="dots"></canvas></div></div></div><div class="label">03 · window chrome · scroll</div>',
  "n4-background": '<div class="globe"><canvas id="dots"></canvas></div><div class="window"><div class="bar"><span>Fieldcut</span></div><div class="body">' + composer + '</div></div><div class="label">04 · background</div>',
};

const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
for (const [name, cfg] of Object.entries(configs)) {
  const file = dir + "/" + name + ".html";
  const scrollCss = cfg.scroll ? '<style>html,body{height:auto;overflow:visible}body{display:block}.track{height:' + cfg.track + 'vh}.pin{position:sticky;top:0;display:grid;place-items:center;height:100vh}.label{position:fixed}</style>' : '';
  const doc = (extra) => '<!doctype html><meta charset="utf-8"><title>' + name + '</title><style>' + css + '</style>' + scrollCss + '<body>' + artBank + bodies[name] + '<script>' + engine(cfg) + '</script>' + extra + '</body>';
  writeFileSync(file, doc(""));
  await p.goto("file://" + file, { waitUntil: "load" });
  await p.waitForFunction(() => window.demo);
  await p.evaluate(() => window.demo.seek(0.7));
  await p.waitForTimeout(150);
  await p.screenshot({ path: dir + "/" + name + ".png" });
  if (!cfg.scroll) writeFileSync(file, doc("<script>document.body.style.zoom=Math.min(innerWidth/1440,innerHeight/860)</script>"));
}
await b.close();
console.log("built animated", Object.keys(configs).join(" "));
