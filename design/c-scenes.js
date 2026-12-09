(() => {
const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);
const IO = "cubic-bezier(.77,0,.175,1)", OUT = "cubic-bezier(.23,1,.32,1)";

document.head.insertAdjacentHTML("beforeend", `<style>
.cs{display:block;width:100%;height:100%}
.cs *{transform-box:fill-box}
.cs .drift{animation:cs-drift 50s linear infinite alternate}
.cs .tw{animation:cs-tw 2.4s ease-in-out infinite}
.cs .sway{transform-origin:50% 0;animation:cs-sway 3s ease-in-out infinite alternate}
.cs .flower{transform-origin:50% 100%;animation:cs-flower 4s ease-in-out infinite alternate}
.cs .burst{transform-origin:center;animation:cs-burst 2.6s ${OUT} infinite}
.cs .blur{animation:cs-blur 1.6s linear infinite}
.cs .flick{animation:cs-flick 4s steps(1) infinite}
.cs .bob{animation:cs-bob 3s ease-in-out infinite alternate}
.cs .push{transition:transform 1600ms ${IO}}
.cs .warm{opacity:0;transition:opacity 1400ms ${OUT}}
.cs .fw{opacity:0;transition:opacity 900ms ${OUT}}
.cs .card{opacity:0;transition:opacity 900ms ${OUT}}
.cs .card text{transition:letter-spacing 1400ms ${OUT}}
.e-push .cs .push{transform:scale(1.4)}
.e-warm .cs .warm{opacity:1}
.e-fw .cs .fw{opacity:1}
.e-card .cs .card{opacity:1}
@keyframes cs-drift{to{transform:translateX(70px)}}
@keyframes cs-tw{50%{opacity:.15}}
@keyframes cs-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes cs-flower{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
@keyframes cs-burst{0%{transform:scale(.15);opacity:0}15%{opacity:1}70%{opacity:.9}100%{transform:scale(1);opacity:0}}
@keyframes cs-blur{from{transform:translateX(0)}to{transform:translateX(-400px)}}
@keyframes cs-flick{0%,70%{opacity:1}71%,85%{opacity:.3}}
@keyframes cs-bob{to{transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.cs *{animation:none!important}}
</style>`);

const DEFS = `<defs>
<linearGradient id="csSunset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2b64"/><stop offset=".32" stop-color="#5b3f8c"/><stop offset=".55" stop-color="#e0607e"/><stop offset=".72" stop-color="#f7a35c"/><stop offset=".82" stop-color="#ffd38a"/></linearGradient>
<linearGradient id="csSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0907a"/><stop offset=".25" stop-color="#7b4f86"/><stop offset="1" stop-color="#1b2550"/></linearGradient>
<linearGradient id="csNight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b1f"/><stop offset=".7" stop-color="#1c2452"/><stop offset="1" stop-color="#3a2f5e"/></linearGradient>
<linearGradient id="csNoon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6fd6"/><stop offset=".6" stop-color="#7fbaf5"/><stop offset="1" stop-color="#d8eeff"/></linearGradient>
<linearGradient id="csBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1838"/><stop offset=".55" stop-color="#34488f"/><stop offset=".9" stop-color="#c28ab5"/></linearGradient>
<linearGradient id="csWarm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>
<linearGradient id="csCan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#93b30c"/><stop offset=".28" stop-color="#ecff8a"/><stop offset=".5" stop-color="#d1fe17"/><stop offset=".85" stop-color="#86a30a"/><stop offset="1" stop-color="#aecb14"/></linearGradient>
<linearGradient id="csLid" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d8f96"/><stop offset=".4" stop-color="#f2f3f6"/><stop offset="1" stop-color="#7a7c84"/></linearGradient>
<linearGradient id="csCardBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></linearGradient>
<radialGradient id="csGlow"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".3" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="csLamp"><stop offset="0" stop-color="#ffb35c" stop-opacity=".9"/><stop offset="1" stop-color="#ff6a3d" stop-opacity="0"/></radialGradient>
<filter id="csMute"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope=".92" intercept=".05"/><feFuncG type="linear" slope=".92" intercept=".05"/><feFuncB type="linear" slope=".92" intercept=".05"/></feComponentTransfer></filter>
<filter id="csBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="csSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>`;

function cloud(cx, cy, s, seed, body = "#fff4ec", shade = "#c99ab8", lit = "#fffaf4") {
  const P = [];
  for (let k = 0; k < 8; k++) P.push([-1.15 + k * .33 + rnd(seed + k) * .1, 0, .22 + rnd(seed + k * 2) * .08]);
  for (let k = 0; k < 5; k++) P.push([-.7 + k * .35 + rnd(seed + k + 20) * .1, -.28 - rnd(seed + k + 30) * .08, .3 + rnd(seed + k + 40) * .08]);
  for (let k = 0; k < 3; k++) P.push([-.32 + k * .32 + rnd(seed + k + 50) * .12, -.62 - rnd(seed + k + 60) * .12, .28 + rnd(seed + k + 70) * .08]);
  const at = ([x, y, r], dx = 0, dy = 0, m = 1) => `<circle cx="${n(cx + (x * 100 + dx) * s)}" cy="${n(cy + (y * 100 + dy) * s)}" r="${n(r * 100 * s * m)}"/>`;
  return `<g><g fill="${shade}">${P.map((q) => at(q, 0, 10)).join("")}<rect x="${n(cx - 130 * s)}" y="${n(cy)}" width="${n(260 * s)}" height="${n(26 * s)}" rx="${n(13 * s)}"/></g><g fill="${body}">${P.map((q) => at(q)).join("")}</g><g fill="${lit}">${P.filter((q) => q[1] < -.2).map((q) => at(q, -5, -7, .8)).join("")}</g></g>`;
}

function can(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="bob">
<ellipse cx="0" cy="44" rx="34" ry="7" fill="#000" opacity=".35" filter="url(#csBlur)"/>
<rect x="-24" y="-44" width="48" height="88" rx="7" fill="url(#csCan)"/>
<rect x="-24" y="-12" width="48" height="30" fill="#f5f3ef"/>
<circle cx="0" cy="3" r="9" fill="#0a0908"/><path d="M-14 3H-10M10 3H14M0 -11V-8M0 14V17" stroke="#0a0908" stroke-width="2" stroke-linecap="round"/>
<text x="0" y="-20" text-anchor="middle" fill="#2c3a06" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="9" letter-spacing="1.5">LUMEN</text>
<text x="0" y="31" text-anchor="middle" fill="#2c3a06" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="500" font-size="6" letter-spacing="1">YUZU SODA</text>
<ellipse cx="0" cy="-44" rx="24" ry="5" fill="url(#csLid)"/><ellipse cx="0" cy="-45" rx="17" ry="3" fill="#b9bbc2"/>
<rect x="-15" y="-40" width="5" height="80" rx="2.5" fill="#fff" opacity=".45"/>
${range(9).map((i) => `<circle cx="${n(-18 + rnd(i) * 36)}" cy="${n(-34 + rnd(i + 5) * 70)}" r="${n(.8 + rnd(i + 2) * 1.2)}" fill="#fff" opacity=".7"/>`).join("")}
</g></g>`;
}

function burst(x, y, r, color, delay) {
  return `<g class="burst" style="animation-delay:-${delay}s">${range(16).map((i) => { const a = i / 16 * Math.PI * 2; return `<path d="M${n(x + Math.cos(a) * r * .25)} ${n(y + Math.sin(a) * r * .25)}L${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`; }).join("")}<circle cx="${x}" cy="${y}" r="${r * .9}" fill="${color}" opacity=".18" filter="url(#csSoft)"/></g>`;
}

function seaside({ take = 0, product = true } = {}) {
  const sx = [520, 300, 610][take % 3];
  let o = `${DEFS}<!--fg--><g class="push" style="transform-origin:${product ? (take ? 560 : 300) : 400}px 330px;transform-box:view-box"><g filter="url(#csMute)">`;
  o += `<rect width="800" height="450" fill="url(#csSunset)"/>`;
  o += `<circle cx="${sx}" cy="262" r="150" fill="url(#csGlow)"/><circle cx="${sx}" cy="262" r="44" fill="#fff3d1"/>`;
  o += `<g class="drift">${cloud(200, 150, 1, 3)}</g>`;
  o += `<rect y="270" width="800" height="180" fill="url(#csSea)"/>`;
  o += range(26).map((i) => { const w = 30 + rnd(i) * 70; return `<rect class="tw" style="animation-delay:-${n(rnd(i + 3) * 2.4)}s" x="${n(sx - w / 2 + (rnd(i + 8) - .5) * (40 + i * 6))}" y="${276 + i * 6}" width="${n(w)}" height="2" rx="1" fill="#ffe2a8" opacity=".8"/>`; }).join("");
  o += `<path d="M0 270Q120 262 230 270T470 268T800 266" fill="none" stroke="#ffd9a0" stroke-opacity=".6"/>`;
  o += `<path d="M0 372H800V450H0Z" fill="#5a3426"/><path d="M0 372H800" stroke="#c98a5e" stroke-width="3"/><path d="M0 384H800" stroke="#3a1f16" stroke-width="2"/>`;
  o += range(9).map((i) => `<rect x="${i * 100 + 20}" y="380" width="8" height="70" fill="#3a1f16"/>`).join("");
  o += `<g class="fw">${burst(170, 90, 60, "#fff1d6", 0)}${burst(330, 60, 46, "#fff1d6", .9)}${burst(620, 80, 56, "#fff1d6", 1.6)}${burst(720, 150, 38, "#fff1d6", .4)}</g>`;
  o += `</g>`;
  if (product) o += can(take ? 560 : 300, 330, 1.25);
  o += `</g><rect class="warm" width="800" height="450" fill="url(#csWarm)" style="mix-blend-mode:overlay"/><circle class="warm" cx="${sx}" cy="262" r="260" fill="url(#csGlow)" style="mix-blend-mode:screen"/>`;
  o += `<g class="card"><rect width="800" height="450" fill="url(#csCardBg)"/><text x="400" y="392" text-anchor="middle" fill="#fff" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="40" letter-spacing="10">LUMEN</text><text x="400" y="422" text-anchor="middle" fill="#d1fe17" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-size="15" letter-spacing="3">TASTE THE SUMMER</text></g>`;
  return svg(o);
}

function festival({ product = true } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="url(#csNight)"/>`;
  o += burst(180, 110, 70, "#fff1d6", 0) + burst(420, 70, 54, "#fff1d6", 1) + burst(640, 120, 64, "#fff1d6", 1.7) + burst(540, 50, 34, "#fff1d6", .5);
  o += `<path d="M0 300L120 270L260 290L420 250L600 285L800 260V450H0Z" fill="#141a3a"/>`;
  o += `<path d="M-20 170Q400 250 820 170" fill="none" stroke="#2a2342" stroke-width="2"/>`;
  o += range(11).map((i) => { const t = i / 10, x = -20 + t * 840, y = 170 + Math.sin(t * Math.PI) * 78; return `<g class="sway" style="animation-delay:-${n(rnd(i) * 3)}s"><path d="M${n(x)} ${n(y)}v8" stroke="#2a2342" stroke-width="2"/><circle cx="${n(x)}" cy="${n(y + 26)}" r="30" fill="url(#csLamp)"/><rect x="${n(x - 11)}" y="${n(y + 8)}" width="22" height="34" rx="9" fill="${i % 2 ? "#ff6a3d" : "#ff9f45"}"/><path d="M${n(x - 11)} ${n(y + 16)}h22M${n(x - 11)} ${n(y + 33)}h22" stroke="#7a2416" stroke-width="1.5"/></g>`; }).join("");
  o += `<path d="M0 360H800V450H0Z" fill="#7a3b22"/><path d="M0 360H800" stroke="#c46a3c" stroke-width="4"/><path d="M0 368H800" stroke="#4a2414" stroke-width="2"/>`;
  o += `<path d="M560 360V250H780V360" fill="none" stroke="#3a1f16" stroke-width="8"/><path d="M540 250H800L780 220H560Z" fill="#c8323a"/><path d="M560 220H780" stroke="#fff" stroke-dasharray="20 20" stroke-width="6" opacity=".9"/>`;
  o += "<!--fg-->";
  if (product) o += can(300, 318, 1.15);
  return svg(o);
}

function sunflower({ product = true } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="url(#csNoon)"/>`;
  o += `<g class="drift">${cloud(330, 220, 2.1, 7, "#ffffff", "#a9bfe8", "#ffffff")}</g>`;
  o += `<path d="M0 300Q200 282 420 296T800 290V450H0Z" fill="#5fae4e"/><path d="M0 330Q260 310 520 326T800 320V450H0Z" fill="#2f7d32"/>`;
  o += range(12).map((i) => { const x = rnd(i) * 820 - 10, y = 320 + rnd(i + 4) * 120, s = .5 + (y - 320) / 120; return `<g class="flower" style="animation-delay:-${n(rnd(i + 2) * 4)}s"><path d="M${n(x)} ${n(y)}V${n(y + 60 * s)}" stroke="#2e6b1f" stroke-width="${n(3 * s)}"/>${range(12).map((k) => `<ellipse cx="${n(x + 11 * s)}" cy="${n(y)}" rx="${n(8 * s)}" ry="${n(3.6 * s)}" transform="rotate(${k * 30} ${n(x)} ${n(y)})" fill="${k % 2 ? "#ffb81c" : "#ffd23f"}"/>`).join("")}<circle cx="${n(x)}" cy="${n(y)}" r="${n(7 * s)}" fill="#6d4c2f"/></g>`; }).sort(() => 0).join("");
  o += "<!--fg-->";
  if (product) o += `<path d="M180 360H420V378H180Z" fill="#8a5a3a"/><path d="M200 378V420M400 378V420" stroke="#6a3f26" stroke-width="8"/>` + can(300, 314, 1.1);
  return svg(o);
}

function train({ product = true } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="#2b2f3f"/>`;
  o += `<rect x="70" y="50" width="660" height="260" rx="22" fill="url(#csNoon)"/>`;
  o += `<g><svg x="70" y="50" width="660" height="260" viewBox="0 0 660 260"><g class="drift">${cloud(200, 90, .9, 3, "#fff", "#a9bfe8", "#fff")}${cloud(520, 70, .7, 9, "#fff", "#a9bfe8", "#fff")}</g><g class="blur">${range(14).map((i) => `<path d="M${i * 120} 180q60 -${n(30 + rnd(i) * 40)} 120 0V260H${i * 120}Z" fill="${i % 2 ? "#4f9a43" : "#3b8a3a"}"/>`).join("")}${range(30).map((i) => `<rect x="${i * 50}" y="${n(205 + rnd(i) * 30)}" width="${n(30 + rnd(i) * 40)}" height="3" fill="#cfeec0" opacity=".6"/>`).join("")}</g></svg></g>`;
  o += `<rect x="70" y="50" width="660" height="260" rx="22" fill="none" stroke="#1a1d29" stroke-width="16"/><path d="M400 50V310" stroke="#1a1d29" stroke-width="10"/>`;
  o += `<path d="M0 320H800V450H0Z" fill="#3a3f55"/><path d="M40 318H760V336H40Z" fill="#555b78"/>`;
  o += `<rect x="70" y="50" width="660" height="260" rx="22" fill="#fff" opacity=".05"/>`;
  o += "<!--fg-->";
  if (product) o += can(560, 276, 1.05);
  return svg(o);
}

function rooftop({ product = true } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="url(#csBlue)"/>`;
  o += `<circle cx="640" cy="90" r="26" fill="#fdf1d8"/><circle cx="640" cy="90" r="80" fill="url(#csGlow)" opacity=".4"/>`;
  let x = -10, i = 0;
  while (x < 820) {
    const w = 40 + rnd(i + 30) * 60, h = 80 + rnd(i * 5 + 2) * 140;
    o += `<rect x="${n(x)}" y="${n(360 - h)}" width="${n(w)}" height="${n(h)}" fill="${i % 2 ? "#141b33" : "#18213f"}"/>`;
    for (let k = 0; k < 12; k++) if (rnd(i * 13 + k) > .45) o += `<rect class="${rnd(k + i) > .9 ? "flick" : ""}" x="${n(x + 6 + rnd(k * 7 + i) * (w - 14))}" y="${n(360 - h + 10 + k * 13)}" width="5" height="6" fill="#ffd27a" opacity=".9"/>`;
    x += w + 3; i++;
  }
  o += `<path d="M0 360H800V450H0Z" fill="#0b1024"/><path d="M0 360H800" stroke="#4a5aa0" stroke-width="2"/>`;
  o += "<!--fg-->";
  if (product) o += can(400, 316, 1.15);
  return svg(o);
}

const svg = (body) => { const i = body.indexOf("<!--fg-->"); const bg = i < 0 ? body : body.slice(0, i), fg = i < 0 ? "" : body.slice(i); const d = bg.indexOf("</defs>") + 7; return `<svg class="cs" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${bg.slice(0, d)}<g filter="url(#csMute)">${bg.slice(d)}</g>${fg}</svg>`; };
window.shot = (kind, opts) => ({ seaside, festival, sunflower, train, rooftop })[kind](opts);
})();
