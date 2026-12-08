(() => {
const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);
const BG = "#0b0b0a", GROUND = "#1a1917", CRATER = "#121110", EDGE = "#2d2b28", SUIT = "#e9e6df", SUIT2 = "#bdb8ae", TEXT = "#f5f3ef", ACC = "#d1fe17";

document.head.insertAdjacentHTML("beforeend", `<style>
.fs{display:block;width:100%;height:100%;--spd:1}
.fs *{transform-box:fill-box}
.fs .tw{animation:fs-tw calc(3s * var(--spd)) ease-in-out infinite}
.fs .rise{animation:fs-rise calc(9s * var(--spd)) ease-in-out infinite alternate}
.fs .line{transform-origin:0 0;animation:fs-line calc(2.6s * var(--spd)) ease-in-out infinite alternate}
.fs .bob{animation:fs-bob calc(2.6s * var(--spd)) ease-in-out infinite alternate}
.fs .dust{animation:fs-dust calc(7s * var(--spd)) linear infinite}
.fs .ttl{opacity:0}
@keyframes fs-tw{50%{opacity:.2}}
@keyframes fs-rise{to{transform:translateY(-10px)}}
@keyframes fs-line{to{transform:skewX(4deg)}}
@keyframes fs-bob{to{transform:translateY(4px)}}
@keyframes fs-dust{from{transform:translate(0,0);opacity:0}25%{opacity:.6}to{transform:translate(-50px,-30px);opacity:0}}
@media (prefers-reduced-motion:reduce){.fs *{animation:none!important}}
</style>`);

function astronaut() {
  return `<g>
<path d="M-40 34Q-30 6 0 4Q34 2 44 34Z" fill="#26241f"/>
<rect x="-30" y="-58" width="24" height="40" rx="6" fill="${SUIT2}"/>
<rect x="-20" y="-56" width="38" height="46" rx="12" fill="${SUIT}"/>
<path d="M-8 -14Q14 -12 24 6L34 6L36 16L18 16Q8 0 -10 0Z" fill="${SUIT}"/>
<path d="M-14 -12Q-4 4 6 8L14 8L14 18L2 18Q-14 10 -20 -6Z" fill="${SUIT2}"/>
<rect x="30" y="8" width="12" height="9" rx="3" fill="${SUIT2}"/>
<path d="M10 -40Q30 -40 38 -30L40 -24L30 -20Q24 -30 10 -30Z" fill="${SUIT}"/>
<circle cx="0" cy="-74" r="21" fill="${SUIT}"/>
<path d="M-12 -82Q2 -92 16 -80Q18 -68 6 -64Q-10 -62 -14 -72Z" fill="#0a0908"/>
<path d="M-6 -82Q2 -86 10 -80" fill="none" stroke="#5f5a53" stroke-width="2" stroke-linecap="round"/>
<path d="M36 -27L150 -112" stroke="#9b968e" stroke-width="2.5" stroke-linecap="round"/>
</g>`;
}

function moon({ take = 0 } = {}) {
  const V = [{ ax: 300, ay: 316, s: 1, ex: 620, ey: 110, er: 44 }, { ax: 260, ay: 330, s: 1.5, ex: 640, ey: 90, er: 40 }, { ax: 470, ay: 316, s: 1, ex: 180, ey: 100, er: 50, flip: true }, { ax: 330, ay: 340, s: 1.15, ex: 560, ey: 150, er: 78 }][take % 4];
  let o = `<rect width="800" height="450" fill="${BG}"/>`;
  o += range(70).map((i) => `<circle class="${i % 4 ? "" : "tw"}" style="animation-delay:-${n(rnd(i) * 3)}s" cx="${n(rnd(i * 3 + take) * 800)}" cy="${n(rnd(i * 7 + take) * 260)}" r="${i % 11 ? .8 : 1.6}" fill="${TEXT}" opacity="${n(.3 + rnd(i + 5) * .6)}"/>`).join("");
  o += `<g class="rise"><circle cx="${V.ex}" cy="${V.ey}" r="${V.er}" fill="${TEXT}"/>${[[-.35, -.2, .38, .22], [.2, .25, .3, .18], [.3, -.35, .2, .12], [-.1, .45, .25, .1]].map(([dx, dy, rx, ry]) => `<ellipse cx="${n(V.ex + dx * V.er)}" cy="${n(V.ey + dy * V.er)}" rx="${n(rx * V.er)}" ry="${n(ry * V.er)}" fill="#c9c4ba"/>`).join("")}<path d="M${V.ex + V.er * .2} ${V.ey - V.er}A${V.er} ${V.er} 0 0 1 ${V.ex + V.er * .2} ${V.ey + V.er}A${V.er * .78} ${V.er} 0 0 0 ${V.ex + V.er * .2} ${V.ey - V.er}Z" fill="${BG}" opacity=".55"/></g>`;
  o += `<path d="M0 300Q120 286 240 296T480 290T800 298V450H0Z" fill="${GROUND}" stroke="${EDGE}" stroke-width="1.5"/>`;
  o += [[90, 380, 60, 10], [700, 360, 46, 8], [220, 420, 80, 12], [610, 425, 50, 8]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${CRATER}" stroke="${EDGE}"/>`).join("");
  const px = V.flip ? 260 : 520;
  o += `<ellipse cx="${px}" cy="370" rx="118" ry="22" fill="#000" stroke="${EDGE}" stroke-width="1.5"/>`;
  o += range(12).map((i) => `<circle class="tw" style="animation-delay:-${n(rnd(i + 40) * 3)}s" cx="${n(px - 100 + rnd(i + 20) * 200)}" cy="${n(362 + rnd(i + 30) * 16)}" r=".9" fill="${TEXT}"/>`).join("");
  const bx = px + (V.flip ? 30 : -30), lx = n((bx - V.ax) / (V.flip ? -V.s : V.s)), ly = n((366 - V.ay) / V.s);
  o += `<g transform="translate(${V.ax} ${V.ay}) scale(${V.flip ? -V.s : V.s} ${V.s})">${astronaut()}<path d="M150 -112L${lx} ${ly}" stroke="#6f6a62" stroke-width="${n(1 / V.s)}"/></g>`;
  o += `<g class="bob"><circle cx="${px + (V.flip ? 30 : -30)}" cy="366" r="4" fill="${ACC}"/></g>`;
  o += range(10).map((i) => `<circle class="dust" style="animation-delay:-${n(rnd(i) * 7)}s" cx="${n(V.ax - 40 + rnd(i * 3) * 120)}" cy="${n(V.ay + 10 + rnd(i * 5) * 20)}" r="1.2" fill="${SUIT2}"/>`).join("");
  return o;
}

window.shot = (kind, opts = {}) => `<svg class="fs" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="push" style="transform-origin:${opts.take === 2 ? 470 : 330}px 300px;transform-box:view-box">${moon(opts)}</g><g class="ttl"><text x="400" y="420" text-anchor="middle" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="500" font-size="22" letter-spacing="10" fill="${TEXT}">LOW TIDE</text></g><rect class="fade" width="800" height="450" fill="#000" opacity="0"/></svg>`;
})();
