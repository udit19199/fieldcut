(() => {
const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);
const EASE = "cubic-bezier(.77,0,.175,1)";
const OUT = "cubic-bezier(.23,1,.32,1)";

const css = `
.bs{display:block;width:100%;height:100%}
.bs *{transform-box:fill-box}
.bs .drift{animation:bs-drift 40s linear infinite alternate}
.bs .flap{transform-origin:center;animation:bs-flap .8s ease-in-out infinite}
.bs .fly{animation:bs-fly 22s linear infinite}
.bs .rain{animation:bs-rain .9s linear infinite}
.bs .steam{animation:bs-steam 3.4s ease-in-out infinite}
.bs .blades{transform-origin:50% 100%;animation:bs-wind 3s ease-in-out infinite alternate}
.bs .blink{animation:bs-blink 1s steps(1) infinite}
.bs .train{animation:bs-train 7s linear infinite}
.bs .bokeh{animation:bs-bokeh 4s ease-in-out infinite alternate}
.bs .cursor{animation:bs-caret 1s steps(1) infinite}
.bs .push{transition:transform 1600ms ${EASE}}
.bs .gold{opacity:0;transition:opacity 1400ms ${OUT}}
.bs .sky2{opacity:0;transition:opacity 1400ms ${OUT}}
.bs .idle{transition:opacity 700ms ${OUT}}
.bs .ui{opacity:0;transition:opacity 900ms ${OUT} 200ms}
.bs .tag{opacity:0;transform:translateY(10px);transition:opacity 900ms ${OUT},transform 1100ms ${OUT}}
.e-push .bs .push{transform:scale(1.32)}
.e-gold .bs .gold,.e-gold .bs .sky2{opacity:1}
.e-screen .bs .idle{opacity:0}.e-screen .bs .ui{opacity:1}
.e-tag .bs .tag{opacity:1;transform:none}
@keyframes bs-drift{to{transform:translateX(60px)}}
@keyframes bs-flap{50%{transform:scaleY(.35)}}
@keyframes bs-fly{from{transform:translateX(0)}to{transform:translateX(-900px)}}
@keyframes bs-rain{to{transform:translateY(80px)}}
@keyframes bs-steam{0%{opacity:0;transform:translateY(6px)}40%{opacity:.5}100%{opacity:0;transform:translateY(-22px)}}
@keyframes bs-wind{from{transform:skewX(-6deg)}to{transform:skewX(5deg)}}
@keyframes bs-blink{50%{opacity:.15}}
@keyframes bs-train{from{transform:translateX(900px)}to{transform:translateX(-1900px)}}
@keyframes bs-bokeh{to{opacity:.25}}
@keyframes bs-caret{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.bs *{animation:none!important}}
`;
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const DEFS = `<defs>
<linearGradient id="bsDusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151515"/><stop offset=".55" stop-color="#4a4a4a"/><stop offset=".9" stop-color="#b5b5b5"/></linearGradient>
<linearGradient id="bsGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a2a"/><stop offset=".5" stop-color="#8d8d8d"/><stop offset=".88" stop-color="#ececec"/></linearGradient>
<linearGradient id="bsDay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c5c5c"/><stop offset=".6" stop-color="#a9a9a9"/><stop offset="1" stop-color="#e2e2e2"/></linearGradient>
<linearGradient id="bsCloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#d2d2d2"/><stop offset="1" stop-color="#7d7d7d"/></linearGradient>
<linearGradient id="bsCloudD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9c9c9"/><stop offset=".7" stop-color="#6e6e6e"/><stop offset="1" stop-color="#3e3e3e"/></linearGradient>
<radialGradient id="bsGlow"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".3" stop-color="#fff" stop-opacity=".4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<pattern id="bsTone" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".7" fill="#000"/></pattern>
<filter id="bsBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="bsSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
</defs>`;

function cloud(cx, cy, s, seed, dark) {
  const P = [];
  for (let k = 0; k < 8; k++) P.push([-1.15 + k * .33 + rnd(seed + k) * .1, 0, .22 + rnd(seed + k * 2) * .08]);
  for (let k = 0; k < 5; k++) P.push([-.7 + k * .35 + rnd(seed + k + 20) * .1, -.28 - rnd(seed + k + 30) * .08, .3 + rnd(seed + k + 40) * .08]);
  for (let k = 0; k < 3; k++) P.push([-.32 + k * .32 + rnd(seed + k + 50) * .12, -.62 - rnd(seed + k + 60) * .12, .28 + rnd(seed + k + 70) * .08]);
  const at = ([x, y, r], dx = 0, dy = 0, m = 1) => `<circle cx="${n(cx + (x * 100 + dx) * s)}" cy="${n(cy + (y * 100 + dy) * s)}" r="${n(r * 100 * s * m)}"/>`;
  const shade = dark ? "#4a4a4a" : "#8c8c8c", body = dark ? "#9c9c9c" : "#e4e4e4", lit = dark ? "#c4c4c4" : "#fff";
  return `<g><g fill="${shade}">${P.map((q) => at(q, 0, 10)).join("")}<rect x="${n(cx - 130 * s)}" y="${n(cy)}" width="${n(260 * s)}" height="${n(26 * s)}" rx="${n(13 * s)}"/></g><g fill="${body}">${P.map((q) => at(q)).join("")}</g><g fill="${lit}">${P.filter((q) => q[1] < -.2).map((q) => at(q, -5, -7, .8)).join("")}</g></g>`;
}

const bird = (x, y, s, i) => `<g transform="translate(${n(x)} ${n(y)}) scale(${s})"><path class="flap" style="animation-delay:-${n(i * .13)}s" d="M-12 0Q-6 -8 0 0Q6 -8 12 0" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"/></g>`;

function wires(y0, sag, poles, op = 1) {
  let o = "";
  for (let k = 0; k < 4; k++) {
    const y = y0 + k * 9;
    o += `<path d="M-20 ${y + 30}Q${poles[0] / 2} ${y + sag + 30} ${poles[0]} ${y}Q${(poles[0] + poles[1]) / 2} ${y + sag} ${poles[1]} ${y}Q${(poles[1] + 820) / 2} ${y + sag} 820 ${y + 18}" fill="none" stroke="#050505" stroke-width="1.4" opacity="${op}"/>`;
  }
  for (const x of poles) o += `<rect x="${x - 4}" y="${y0 - 30}" width="8" height="${450 - y0 + 30}" fill="#050505"/><rect x="${x - 34}" y="${y0 - 6}" width="68" height="5" fill="#050505"/><rect x="${x - 24}" y="${y0 + 14}" width="48" height="4" fill="#050505"/>`;
  return o;
}

function fieldcutUI(x, y, w, h) {
  const k = w / 300;
  return `<g transform="translate(${x} ${y}) scale(${n(k)})">
<rect width="300" height="${n(h / k)}" fill="#0a0908"/>
<text x="16" y="24" fill="#f5f3ef" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="600" font-size="13">Fieldcut</text>
${range(3).map((i) => `<rect x="${16 + i * 92}" y="40" width="84" height="47" fill="#2a2826"/>`).join("")}
<rect x="16" y="${n(h / k - 42)}" width="268" height="30" fill="#171615" stroke="#2d2b28"/>
<text x="26" y="${n(h / k - 23)}" fill="#c9c5be" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-size="10">Make a launch video for Fieldcut</text>
<rect class="cursor" x="186" y="${n(h / k - 33)}" width="1.2" height="12" fill="#f5f3ef"/>
<rect x="232" y="${n(h / k - 37)}" width="46" height="20" fill="#d1fe17"/>
<text x="255" y="${n(h / k - 23.5)}" text-anchor="middle" fill="#0a0908" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="500" font-size="9">Generate</text>
</g>`;
}

function city({ take = 0 } = {}) {
  let o = `${DEFS}<g class="push" style="transform-origin:228px 168px;transform-box:view-box">`;
  o += `<rect width="800" height="450" fill="url(#bsDusk)"/><rect class="sky2" width="800" height="450" fill="url(#bsGold)"/>`;
  o += `<circle cx="590" cy="268" r="46" fill="#f4f4f4"/><circle cx="590" cy="268" r="140" fill="url(#bsGlow)" opacity=".5"/>`;
  o += `<g class="gold"><circle cx="590" cy="268" r="260" fill="url(#bsGlow)" opacity=".7"/>${range(9).map((i) => `<path d="M590 268L${n(590 + Math.cos(i * .7 - 2.6) * 900)} ${n(268 + Math.sin(i * .7 - 2.6) * 900)}L${n(590 + Math.cos(i * .7 - 2.52) * 900)} ${n(268 + Math.sin(i * .7 - 2.52) * 900)}Z" fill="#fff" opacity=".07"/>`).join("")}</g>`;
  o += `<g class="drift">${cloud(420, 120, 1.25, 3)}${cloud(720, 90, .9, 11)}${cloud(120, 70, .7, 21, true)}</g>`;
  let x = -10, i = 0;
  while (x < 820) { const w = 26 + rnd(i + 5) * 40, h = 40 + rnd(i * 3 + 1) * 80; o += `<rect x="${n(x)}" y="${n(330 - h)}" width="${n(w)}" height="${n(h + 30)}" fill="#3c3c3c"/>`; x += w + 1; i++; }
  x = 340; i = 0;
  while (x < 820) {
    const w = 44 + rnd(i + 30) * 56, h = 70 + rnd(i * 5 + 2) * 110;
    o += `<rect x="${n(x)}" y="${n(360 - h)}" width="${n(w)}" height="${n(h + 20)}" fill="#151515"/>`;
    for (let k = 0; k < 9; k++) if (rnd(i * 13 + k) > .5) o += `<rect x="${n(x + 6 + rnd(k * 7 + i) * (w - 14))}" y="${n(360 - h + 10 + k * 13)}" width="4" height="5" fill="#d9d9d9" opacity=".75"/>`;
    x += w + 3; i++;
  }
  o += `<rect x="96" y="96" width="270" height="290" fill="#121212"/><rect x="96" y="96" width="270" height="290" fill="url(#bsTone)" opacity=".5"/>`;
  o += `<rect x="114" y="112" width="228" height="128" fill="#000" stroke="#fff" stroke-opacity=".35"/>`;
  o += `<g class="idle"><rect x="118" y="116" width="220" height="120" fill="#222"/>${range(12).map((k) => `<rect x="118" y="${118 + k * 10}" width="220" height="1" fill="#fff" opacity=".07"/>`).join("")}</g>`;
  o += `<g class="ui">${fieldcutUI(118, 116, 220, 120)}<rect x="118" y="116" width="220" height="120" fill="url(#bsGlow)" opacity=".12"/></g>`;
  o += range(14).map((k) => `<rect x="${110 + (k % 7) * 34}" y="${262 + Math.floor(k / 7) * 40}" width="18" height="22" fill="#d9d9d9" opacity="${n(.25 + rnd(k) * .5)}"/>`).join("");
  o += `<rect y="372" width="800" height="78" fill="#0a0a0a"/>`;
  o += wires(170, 34, [640, 760]);
  o += `<g class="fly" style="animation-delay:-${take * 6}s">${[[820, 150, 1], [850, 170, .8], [880, 140, .7], [905, 162, .6]].map(([bx, by, s], k) => bird(bx, by, s, k)).join("")}</g>`;
  o += `</g>`;
  o += `<g class="tag"><rect x="0" y="384" width="800" height="66" fill="#000" opacity=".55"/><text x="400" y="424" text-anchor="middle" fill="#fff" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="500" font-size="26" letter-spacing="-.5">Describe it once.</text></g>`;
  return svg(o);
}

function desk() {
  let o = `${DEFS}<rect width="800" height="450" fill="#0d0d0d"/>`;
  o += `<rect x="40" y="40" width="330" height="250" fill="#2b2b2b"/>`;
  o += range(16).map((k) => `<circle class="bokeh" style="animation-delay:-${n(rnd(k) * 4)}s" cx="${n(60 + rnd(k * 3) * 290)}" cy="${n(140 + rnd(k * 5) * 130)}" r="${n(6 + rnd(k) * 12)}" fill="#fff" opacity=".5" filter="url(#bsBlur)"/>`).join("");
  o += range(40).map((k) => `<path class="rain" style="animation-delay:-${n(rnd(k + 9) * .9)}s" d="M${n(46 + rnd(k * 2) * 320)} ${n(30 + rnd(k * 7) * 180)}l-3 20" stroke="#fff" stroke-opacity=".35"/>`).join("");
  o += `<rect x="40" y="40" width="330" height="250" fill="none" stroke="#050505" stroke-width="10"/><path d="M205 40V290M40 165H370" stroke="#050505" stroke-width="7"/>`;
  o += `<circle cx="700" cy="60" r="160" fill="url(#bsGlow)" opacity=".18"/>`;
  o += `<path d="M0 330H800V450H0Z" fill="#1d1d1d"/><path d="M0 330H800" stroke="#fff" stroke-opacity=".12"/>`;
  o += `<path d="M300 130H640V318H300Z" fill="#050505"/>`;
  o += fieldcutUI(310, 140, 320, 168);
  o += `<path d="M262 318H678L700 336H240Z" fill="#2a2a2a"/><path d="M440 326H500" stroke="#111" stroke-width="3"/>`;
  o += `<rect x="150" y="296" width="44" height="40" rx="3" fill="#e2e2e2"/><path d="M194 304q16 0 16 12t-16 12" fill="none" stroke="#e2e2e2" stroke-width="5"/>`;
  o += range(3).map((k) => `<path class="steam" style="animation-delay:-${k * 1.1}s" d="M${160 + k * 12} 288q-6 -10 0 -20t0 -20" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>`).join("");
  o += `<rect x="700" y="210" width="10" height="120" fill="#050505"/><path d="M660 214L750 214L725 172L685 172Z" fill="#050505"/><ellipse cx="705" cy="224" rx="60" ry="14" fill="#fff" opacity=".25" filter="url(#bsBlur)"/>`;
  return svg(o);
}

function field({ take = 0 } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="url(#bsDay)"/>`;
  o += `<g class="drift">${cloud(take ? 560 : 300, 210, 2, 7 + take)}${cloud(take ? 160 : 650, 150, 1.1, 31)}</g>`;
  o += `<path d="M0 300Q200 270 420 292T800 282V450H0Z" fill="#8a8a8a"/><path d="M0 330Q260 300 520 326T800 318V450H0Z" fill="#4a4a4a"/>`;
  o += range(7).map((k) => { const px = 470 + k * 52 - k * k * 2, h = 80 - k * 9; return `<rect x="${px}" y="${330 - h - k * 3}" width="${3 - k * .3}" height="${h}" fill="#2a2a2a"/><rect x="${px - 10 + k}" y="${330 - h - k * 3}" width="${22 - k * 2}" height="2" fill="#2a2a2a"/>`; }).join("");
  o += `<path d="M0 360Q300 340 800 356V450H0Z" fill="#1c1c1c"/>`;
  for (let g = 0; g < 3; g++) {
    let blades = "";
    for (let k = 0; k < 70; k++) { const bx = rnd(k + g * 100) * 820 - 10, by = 370 + g * 26 + rnd(k * 3 + g) * 20, h = 18 + rnd(k + 5) * 26; blades += `<path d="M${n(bx)} ${n(by)}q${n(3 - rnd(k) * 6)} ${n(-h / 2)} ${n(6 - rnd(k + 2) * 12)} ${n(-h)}" fill="none" stroke="${g === 2 ? "#000" : "#0d0d0d"}" stroke-width="${2 + g}" stroke-linecap="round"/>`; }
    o += `<g class="blades" style="animation-delay:-${g * .7}s">${blades}</g>`;
  }
  o += `<g class="fly">${[[840, 120, 1], [870, 140, .8], [900, 110, .7]].map(([bx, by, s], k) => bird(bx, by, s, k)).join("")}</g>`;
  return svg(o);
}

function crossing() {
  let o = `${DEFS}<rect width="800" height="450" fill="url(#bsGold)"/><circle cx="200" cy="250" r="60" fill="#f6f6f6"/><circle cx="200" cy="250" r="220" fill="url(#bsGlow)" opacity=".55"/>`;
  o += `<g class="drift">${cloud(560, 110, 1.3, 41)}${cloud(120, 80, .8, 51)}</g>`;
  o += `<path d="M0 300H800V450H0Z" fill="#1a1a1a"/>`;
  o += `<g class="train"><rect x="0" y="236" width="1700" height="70" fill="#0c0c0c"/>${range(34).map((k) => `<rect x="${12 + k * 50}" y="250" width="34" height="22" fill="#cfcfcf" opacity="${k % 9 === 8 ? 0 : .85}"/>`).join("")}<rect x="0" y="296" width="1700" height="6" fill="#000"/></g>`;
  o += `<path d="M0 318H800M0 330H800" stroke="#000" stroke-width="4"/>`;
  o += wires(110, 22, [300, 690]);
  o += `<rect x="560" y="200" width="7" height="200" fill="#050505"/><path d="M528 188L600 236M600 188L528 236" stroke="#050505" stroke-width="10"/><path d="M528 188L600 236M600 188L528 236" stroke="#e6e6e6" stroke-width="5" stroke-dasharray="9 9"/>`;
  o += `<circle class="blink" cx="546" cy="262" r="9" fill="#fff"/><circle class="blink" style="animation-delay:-.5s" cx="582" cy="262" r="9" fill="#fff"/><rect x="530" y="252" width="68" height="20" fill="none" stroke="#050505" stroke-width="3"/>`;
  o += `<path d="M0 450L210 340H250L120 450Z" fill="#000" opacity=".6"/>`;
  return svg(o);
}

const svg = (body) => `<svg class="bs" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

window.shot = (kind, opts) => ({ city, desk, field, crossing })[kind](opts);
})();
