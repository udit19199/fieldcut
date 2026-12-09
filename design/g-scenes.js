(() => {
const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);
const BG = "#0b0b0a", DARK = "#151412", MID = "#24221f", STONE = "#d8d4cb", STONE2 = "#a9a398", TEXT = "#f5f3ef";

document.head.insertAdjacentHTML("beforeend", `<style>
.gs{display:block;width:100%;height:100%}
.gs *{transform-box:fill-box}
.gs .tw{animation:gs-tw 3s ease-in-out infinite}
.gs .march{animation:gs-march 1.1s ease-in-out infinite alternate}
.gs .flame{transform-origin:50% 100%;animation:gs-flame .9s ease-in-out infinite alternate}
.gs .ember{animation:gs-ember 4s linear infinite}
.gs .smoke{animation:gs-smoke 9s linear infinite}
.gs .crack{stroke-dasharray:420;animation:gs-crack 5s cubic-bezier(.77,0,.175,1) infinite}
.gs .drift{animation:gs-drift 12s ease-in-out infinite alternate}
@keyframes gs-tw{50%{opacity:.2}}
@keyframes gs-march{to{transform:translateY(-4px)}}
@keyframes gs-flame{from{transform:scaleY(.82)}to{transform:scaleY(1.08)}}
@keyframes gs-ember{from{transform:translateY(0);opacity:0}15%{opacity:1}to{transform:translateY(-260px);opacity:0}}
@keyframes gs-smoke{from{transform:translate(0,0);opacity:0}20%{opacity:.5}to{transform:translate(40px,-200px);opacity:0}}
@keyframes gs-crack{0%,15%{stroke-dashoffset:420}60%,100%{stroke-dashoffset:0}}
@keyframes gs-drift{to{transform:translateX(18px)}}
@media (prefers-reduced-motion:reduce){.gs *{animation:none!important}}
</style>`);

const stars = (k, h, seed) => range(k).map((i) => `<circle class="${i % 3 ? "" : "tw"}" style="animation-delay:-${n(rnd(i + seed) * 3)}s" cx="${n(rnd(i * 3 + seed) * 450)}" cy="${n(rnd(i * 7 + seed) * h)}" r="${i % 9 ? .9 : 1.7}" fill="${TEXT}" opacity="${n(.3 + rnd(i) * .6)}"/>`).join("");

function colosseum() {
  let o = `<rect width="450" height="800" fill="${BG}"/>${stars(60, 420, 1)}<circle cx="320" cy="170" r="46" fill="${STONE}"/>`;
  o += `<path d="M20 640V330Q225 290 430 330V420L400 420V380L370 380V640Z" fill="${MID}"/>`;
  for (let t = 0; t < 3; t++) for (let k = 0; k < 7; k++) { const x = 36 + k * 50, y = 360 + t * 92; if (t === 0 && k > 5) continue; o += `<path d="M${x} ${y + 70}V${y + 26}Q${x + 17} ${y} ${x + 34} ${y + 26}V${y + 70}Z" fill="${BG}"/>`; }
  o += range(6).map((i) => `<circle class="smoke" style="animation-delay:-${n(i * 1.5)}s" cx="${n(380 + rnd(i) * 30)}" cy="${n(390)}" r="${n(14 + rnd(i + 2) * 12)}" fill="${STONE2}" opacity="0"/>`).join("");
  o += `<rect y="640" width="450" height="160" fill="${DARK}"/><path d="M0 640H450" stroke="#2d2b28" stroke-width="2"/>`;
  return o;
}

function legion() {
  let o = `<rect width="450" height="800" fill="${DARK}"/><circle cx="225" cy="390" r="120" fill="${STONE}"/>`;
  o += `<g class="drift">${range(3).map((i) => `<rect x="${n(-40 + i * 170)}" y="${n(250 + i * 40)}" width="${n(150 + i * 30)}" height="6" fill="${MID}"/>`).join("")}</g>`;
  o += `<rect y="520" width="450" height="280" fill="${BG}"/>`;
  for (let r = 0; r < 3; r++) {
    const y = 470 + r * 70, s = 1 + r * .35, gap = 46 * s;
    let row = "";
    for (let k = -1; k < 450 / gap + 1; k++) {
      const x = k * gap + (r % 2 ? gap / 2 : 0);
      row += `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><path d="M-9 -38A9 9 0 0 1 9 -38V-30H-9Z" fill="#000"/><path d="M-2 -48Q0 -54 8 -50L6 -44Q2 -46 -2 -44Z" fill="#000"/><rect x="-8" y="-30" width="16" height="34" fill="#000"/><rect x="-16" y="-24" width="12" height="26" rx="2" fill="#000"/><path d="M12 -60V6" stroke="#000" stroke-width="2.2"/><path d="M12 -66L15 -58H9Z" fill="#000"/></g>`;
    }
    o += `<g class="march" style="animation-delay:-${r * .3}s">${row}</g>`;
  }
  return o;
}

function embers() {
  let o = `<rect width="450" height="800" fill="${BG}"/><rect y="300" width="450" height="300" fill="${MID}"/>`;
  o += `<path d="M0 560V470H40V430H70V470H110V400Q140 360 170 400V470H200V440H230V380H250V440H290V470H330V420L360 400L390 420V470H450V560Z" fill="#000"/>`;
  o += range(9).map((i) => `<rect x="${44 + i * 42}" y="${n(486 + rnd(i) * 30)}" width="6" height="${n(60 - rnd(i) * 30)}" fill="#000"/>`).join("");
  o += range(8).map((i) => { const x = 20 + i * 56, h = 60 + rnd(i) * 80; return `<path class="flame" style="animation-delay:-${n(rnd(i + 3))}s" d="M${x} 560Q${n(x + 10)} ${n(560 - h * .6)} ${n(x + 22)} ${n(560 - h)}Q${n(x + 34)} ${n(560 - h * .5)} ${x + 44} 560Z" fill="${i % 2 ? STONE : STONE2}"/>`; }).join("");
  o += range(26).map((i) => `<circle class="ember" style="animation-delay:-${n(rnd(i) * 4)}s" cx="${n(rnd(i * 3) * 450)}" cy="${n(520 + rnd(i * 5) * 40)}" r="${n(1.2 + rnd(i + 1) * 1.6)}" fill="${TEXT}"/>`).join("");
  o += `<rect y="560" width="450" height="240" fill="${DARK}"/>`;
  return o;
}

function bust() {
  let o = `<rect width="450" height="800" fill="#121110"/>${stars(20, 300, 9)}`;
  o += `<path d="M150 690Q120 620 180 590Q200 560 196 520Q150 500 150 430Q146 330 230 300Q320 290 326 380Q330 410 318 430L330 470Q320 480 312 478Q316 510 290 520Q284 560 300 590Q370 620 330 690Z" fill="${STONE}"/>`;
  o += `<path d="M196 520Q230 530 260 516" fill="none" stroke="${STONE2}" stroke-width="3"/>`;
  o += range(7).map((i) => `<ellipse cx="${n(170 + i * 22)}" cy="${n(318 - Math.sin(i / 6 * Math.PI) * 18)}" rx="12" ry="6" transform="rotate(${-30 + i * 10} ${n(170 + i * 22)} ${n(318 - Math.sin(i / 6 * Math.PI) * 18)})" fill="${STONE2}"/>`).join("");
  o += `<path class="crack" d="M270 300L258 360L276 398L250 452L268 500L246 560L262 620" fill="none" stroke="#0b0b0a" stroke-width="4" stroke-linejoin="round"/>`;
  o += `<rect y="690" width="450" height="110" fill="${BG}"/>`;
  return o;
}

const SCENES = { colosseum, legion, embers, bust };
window.shot = (kind, wide) => `<svg class="gs" viewBox="0 0 450 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="push" style="transform-origin:225px ${wide ? 400 : 520}px;transform-box:view-box">${SCENES[kind]()}</g></svg>`;
})();
