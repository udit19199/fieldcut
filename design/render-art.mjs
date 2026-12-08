
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const repo = "/Users/uditagarwal19199/Workspace/projects/fieldcut";
const { chromium } = createRequire(repo + "/package.json")("playwright-core");
const { browserOptions } = await import(repo + "/tests/browser.mjs");
const b = await chromium.launch(typeof browserOptions === "function" ? browserOptions() : browserOptions);
const p = await b.newPage();

function render({ style, take, edit }) {
  const W = 1280, H = 720, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const CREAM = [239, 233, 218], PERI = [169, 164, 255], BG = [13, 13, 11];

  if (style === "dunes") {
    g.fillStyle = "rgb(13,13,11)"; g.fillRect(0, 0, W, H);
    const m = [[860, 230, 105], [420, 200, 70], [660, 330, 170]][take];
    g.fillStyle = edit ? "#a9a4ff" : "#efe9da"; g.beginPath(); g.arc(m[0], m[1], m[2], 0, 7); g.fill();
    for (let i = 0; i < 6; i++) {
      const base = 340 + i * 68, shade = 120 - i * 21;
      const grad = g.createLinearGradient(0, base - 80, 0, base + 170);
      grad.addColorStop(0, "rgb(" + [shade + 22, shade + 20, shade + 13].join() + ")");
      grad.addColorStop(1, "rgb(13,13,11)");
      g.fillStyle = grad; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, base + Math.sin(x * (0.0037 + i * 0.0004) + i * 1.9 + take * 2.3) * (62 - i * 5) + Math.sin(x * 0.009 + i + take) * 18);
      g.lineTo(W, H); g.fill();
    }
    return c.toDataURL("image/jpeg", 0.92);
  }

  const len = (...v) => Math.hypot(...v);
  const norm = (v) => { const l = len(...v); return v.map((x) => x / l); };
  const sphere = (q, c0, r) => len(q[0] - c0[0], q[1] - c0[1], q[2] - c0[2]) - r;
  const torus = (q, c0, R, r, tx) => {
    const x = q[0] - c0[0], y0 = q[1] - c0[1], z0 = q[2] - c0[2];
    const y = y0 * Math.cos(tx) - z0 * Math.sin(tx), z = y0 * Math.sin(tx) + z0 * Math.cos(tx);
    return len(len(x, y) - R, z) - r;
  };
  const forms = [
    { big: [-0.75, -0.1, 0], ring: [0.75, 0.05, 0], small: [1.95, 0.75, 0.2], tilt: 0.95 },
    { big: [0.9, -0.25, -0.2], ring: [-0.7, 0.1, 0], small: [-2.0, -0.7, 0.3], tilt: 0.5 },
    { big: [0, 0.2, -0.5], ring: [0, -0.1, 0.2], small: [-1.7, 0.8, 0], tilt: 1.3 },
  ][take];
  const scene = (q) => {
    if (style === "clay") {
      const a = sphere(q, forms.big, 0.85), t = torus(q, forms.ring, 0.82, 0.24, forms.tilt), s = sphere(q, forms.small, 0.34);
      const d = Math.min(a, t, s);
      return [d, d === s ? 1 : 0];
    }
    const R = 1.1, tw = [3, 5, 2][take], tilt = [0.75, 0.45, 1.05][take];
    const y = q[1] * Math.cos(tilt) - q[2] * Math.sin(tilt), z = q[1] * Math.sin(tilt) + q[2] * Math.cos(tilt);
    const ang = Math.atan2(y, q[0]), u = len(q[0], y) - R, v = z, a = ang * tw / 2;
    const ru = u * Math.cos(a) - v * Math.sin(a), rv = u * Math.sin(a) + v * Math.cos(a);
    const dx = Math.abs(ru) - 0.42, dy = Math.abs(rv) - 0.11;
    const d = len(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.09;
    return [d * 0.6, ang > 0.15 && ang < 1.25 ? 1 : 0];
  };
  const dist = (q) => scene(q)[0];
  const light = norm([-0.6, 0.75, 0.55]);
  const img = g.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const rd = norm([(px - W / 2) / (H / 2), (H / 2 - py) / (H / 2), -3]);
    let t = 3, hit = null, near = 1;
    for (let i = 0; i < 90 && t < 8; i++) {
      const q = [rd[0] * t, rd[1] * t, 5 + rd[2] * t];
      const d = dist(q);
      near = Math.min(near, d);
      if (d < 0.0015) { hit = q; break; }
      t += d;
    }
    let col = BG;
    if (hit) {
      const e = 0.002;
      const n = norm([0, 1, 2].map((k) => { const a = [...hit], z = [...hit]; a[k] += e; z[k] -= e; return dist(a) - dist(z); }));
      let shadow = 1, s = 0.03;
      for (let i = 0; i < 28 && s < 3; i++) {
        const d = dist(hit.map((x, k) => x + light[k] * s));
        shadow = Math.min(shadow, Math.max(0, 8 * d / s));
        s += Math.max(0.03, d);
      }
      let ao = 0;
      for (let i = 1; i <= 4; i++) ao += Math.max(0, i * 0.06 - dist(hit.map((x, k) => x + n[k] * i * 0.06))) / i;
      const diff = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) * shadow;
      const rim = Math.pow(1 - Math.max(0, -(n[0] * rd[0] + n[1] * rd[1] + n[2] * rd[2])), 3);
      const k = Math.max(0.05, (0.13 + 0.9 * diff + 0.22 * rim) * (1 - Math.min(0.75, ao * 2.2)));
      const base = edit && scene(hit)[1] ? PERI : CREAM;
      col = base.map((v, i) => BG[i] + (v - BG[i]) * Math.min(1, k));
    }
    const o = (py * W + px) * 4, grain = (Math.random() - 0.5) * 5;
    img.data[o] = col[0] + grain; img.data[o + 1] = col[1] + grain; img.data[o + 2] = col[2] + grain; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL("image/jpeg", 0.92);
}

p.setDefaultTimeout(0);
for (const style of (process.argv[2] ? [process.argv[2]] : ["clay", "ribbon", "dunes"])) {
  for (const [name, take, edit] of [["1", 0, false], ["2", 1, false], ["3", 2, false], ["e", 0, true]]) {
    const url = await p.evaluate(render, { style, take, edit });
    writeFileSync(`${import.meta.dirname}/${style}-${name}.jpg`, Buffer.from(url.split(",")[1], "base64"));
  }
}
await b.close();
