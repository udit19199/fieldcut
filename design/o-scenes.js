const H = 262;
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);
const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };

const css = `
.sc{display:block;width:100%;height:100%}
.sc *{transform-box:fill-box}
.sc .tw{animation:sc-tw 3.2s ease-in-out infinite}
.sc .sw{animation:sc-flow linear infinite}
.sc .gl{animation:sc-gl 2.4s ease-in-out infinite}
.sc .bob{animation:sc-bob 4.8s ease-in-out infinite;transform-origin:50% 100%}
.sc .grow{transform-origin:center;transition:transform 1400ms cubic-bezier(.77,0,.175,1)}
.sc .in{opacity:0;transform:translateY(18px);transition:opacity 900ms cubic-bezier(.23,1,.32,1),transform 1200ms cubic-bezier(.23,1,.32,1)}
.sc .flap{animation:sc-flap .9s ease-in-out infinite;transform-origin:center}
.sc .drift{animation:sc-drift 14s ease-in-out infinite alternate}
.sc .win{animation:sc-win 5s steps(1) infinite}
.sc .rain{animation:sc-rain .7s linear infinite}
.sc .rip{animation:sc-rip 1.6s cubic-bezier(.23,1,.32,1) infinite;transform-origin:center}
.sc .lane{animation:sc-lane 1.1s linear infinite}
.sc .sink{transition:transform 1600ms cubic-bezier(.77,0,.175,1)}
.sc .title{opacity:0;letter-spacing:.5em;transition:opacity 900ms cubic-bezier(.23,1,.32,1) 300ms,letter-spacing 1600ms cubic-bezier(.23,1,.32,1) 300ms}
.ed .sc .grow{transform:scale(1.7)}
.ed .sc .in{opacity:1;transform:none}
.ed .sc .sink{transform:translateY(46px)}
.ed .sc .title{opacity:1;letter-spacing:.22em}
.sc .cap{opacity:0;letter-spacing:.7em;transition:opacity 900ms cubic-bezier(.23,1,.32,1) 200ms,letter-spacing 1400ms cubic-bezier(.23,1,.32,1) 200ms}
.sc .bt,.sc .bb{transition:transform 900ms cubic-bezier(.77,0,.175,1)}
.sc .bt{transform:translateY(-100%)}.sc .bb{transform:translateY(100%)}
.e-moon .sc .grow{transform:scale(1.7)}
.e-birds .sc .in{opacity:1;transform:none}
.e-bars .sc .bt,.e-bars .sc .bb{transform:none}
.e-title .sc .cap{opacity:1;letter-spacing:.32em}
@keyframes sc-tw{50%{opacity:.15}}
@keyframes sc-flow{to{stroke-dashoffset:-200}}
@keyframes sc-gl{50%{opacity:.25}}
@keyframes sc-bob{50%{transform:translateY(-5px) rotate(-1.5deg)}}
@keyframes sc-flap{50%{transform:scaleY(.4)}}
@keyframes sc-drift{to{transform:translateX(40px)}}
@keyframes sc-win{0%,62%{opacity:1}63%,80%{opacity:.15}81%{opacity:1}}
@keyframes sc-rain{to{transform:translateY(60px)}}
@keyframes sc-rip{from{transform:scale(.2);opacity:.8}to{transform:scale(1);opacity:0}}
@keyframes sc-lane{to{stroke-dashoffset:-60}}
@media (prefers-reduced-motion:reduce){.sc *{animation:none!important}}
`;
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const stars = (k, maxY, seed = 1) => range(k).map((i) => `<circle class="${i % 3 ? "" : "tw"}" style="animation-delay:-${n(rnd(i + seed) * 3)}s" cx="${n(rnd(i * 3 + seed) * 800)}" cy="${n(rnd(i * 7 + seed) * maxY)}" r="${i % 9 ? .8 : 1.6}" fill="#fff" opacity="${n(.25 + rnd(i + 11) * .6)}"/>`).join("");

function ridge(seed, y, a, f, fill, op, base = H) {
  let d = `M0 ${base}`;
  for (let x = 0; x <= 800; x += 10) d += `L${x} ${n(y - Math.abs(Math.sin(x * f + seed * 2)) * a - Math.abs(Math.sin(x * f * 2.7)) * a * .35)}`;
  return `<path d="${d}L800 ${base}Z" fill="${fill}" stroke="#fff" stroke-opacity="${op}"/>`;
}

function water(seed) {
  let o = `<rect y="${H}" width="800" height="${450 - H}" fill="#050505"/>`;
  for (let i = 0; i < 18; i++) {
    const y = H + 5 + i * i * .5 + i * 2;
    let d = "";
    for (let x = -20; x <= 820; x += 8) d += `${x > -20 ? "L" : "M"}${x} ${n(y + Math.sin(x * (.05 - i * .0015) + i * 1.7 + seed) * (1 + i * .22))}`;
    o += `<path class="sw" style="animation-duration:${n(9 - i * .3)}s" d="${d}" fill="none" stroke="#fff" stroke-width="${n(.6 + i * .04)}" opacity="${n(.12 + i * .013)}" stroke-dasharray="${30 + i * 6} ${8 + (i % 4) * 9}"/>`;
  }
  return o;
}

const bird = (x, y, s, i) => `<g transform="translate(${n(x)} ${n(y)}) scale(${s})"><path class="flap" style="animation-delay:-${n(i * .17)}s" d="M-16 0Q-8 -10 0 0Q8 -10 16 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></g>`;

const SEA = [{ mx: 640, my: 120, bx: 300, s: 1 }, { mx: 560, my: 150, bx: 400, s: 1.3 }, { mx: 200, my: 110, bx: 560, s: .8 }];

function sea({ take = 0 } = {}) {
  const v = SEA[take], r = 44;
  let o = `<rect width="800" height="450" fill="#060606"/>${stars(80, 230, take + 1)}`;
  o += `<g class="grow" style="transform-origin:${v.mx}px ${v.my}px;transform-box:view-box">`;
  for (let k = 6; k >= 1; k--) o += `<circle cx="${v.mx}" cy="${v.my}" r="${r + k * 11}" fill="none" stroke="#fff" opacity="${n(.17 - k * .027)}"/>`;
  o += `<circle cx="${v.mx}" cy="${v.my}" r="${r}" fill="#f4f4f4"/>`;
  for (const [dx, dy, cr] of [[-.3, -.2, .17], [.28, .12, .24], [-.08, .46, .1]]) o += `<circle cx="${n(v.mx + dx * r)}" cy="${n(v.my + dy * r)}" r="${n(cr * r)}" fill="#d4d4d4"/>`;
  o += `</g>${ridge(take, H - 6, 62, .0085, "#101010", .35)}${ridge(take + 3, H, 28, .016, "#0a0a0a", .55)}${water(take)}`;
  for (let i = 0; i < 14; i++) { const w = 66 * (1 - i / 20) * (.5 + rnd(i) * .7); o += `<rect class="gl" style="animation-delay:-${n(rnd(i + 4) * 2.4)}s" x="${n(v.mx - w / 2 + (i % 2 ? 7 : -7))}" y="${H + 6 + i * 11}" width="${n(w)}" height="2" rx="1" fill="#fff" opacity="${n(.7 - i * .04)}"/>`; }
  o += `<g transform="translate(${v.bx} ${H + 46}) scale(${v.s})"><g class="bob"><path d="M-62 0H66L46 22H-44Z" fill="#fff"/><path d="M0 -4V-112" stroke="#fff" stroke-width="2.5"/><path d="M5 -108C44 -80 58 -40 56 -10H5Z" fill="#fff"/><path d="M-5 -92C-24 -66 -40 -38 -48 -10H-5Z" fill="#bdbdbd"/><path d="M0 -112l18 5-18 6z" fill="#fff"/></g><path d="M-50 30H54M-30 38H34M-14 46H18" stroke="#fff" opacity=".35" stroke-width="2"/></g>`;
  o += `<g class="in"><g class="drift">${[[-190, -10, 1], [-150, -36, .8], [-225, -44, .65], [-120, 4, .55], [-255, -4, .5]].map(([dx, dy, s], i) => bird(v.mx + (v.mx > 400 ? dx : -dx), v.my + dy, s, i)).join("")}</g></g>`;
  o += `<rect class="bt" width="800" height="52" fill="#000"/><rect class="bb" y="398" width="800" height="52" fill="#000"/>`;
  o += `<text class="cap" x="400" y="432" text-anchor="middle" fill="#fff" font-family="Geist,Inter,Helvetica Neue,Arial,sans-serif" font-weight="500" font-size="22">MOONRISE</text>`;
  return svg(o);
}

function city({ take = 0 } = {}) {
  const base = 330;
  let o = `<rect width="800" height="450" fill="#060606"/>${stars(40, 160, 7 + take)}<circle cx="${130 + take * 240}" cy="80" r="22" fill="#e8e8e8"/>`;
  let x = -10, i = 0;
  const back = [], front = [];
  while (x < 810) { const w = 34 + rnd(i + take * 13) * 50, h = 70 + rnd(i * 5 + take) * 170; back.push([x, w, h * .8]); x += w + 4; i++; }
  x = -20; i = 0;
  while (x < 820) { const w = 46 + rnd(i * 2 + 40 + take) * 70, h = 60 + rnd(i * 3 + 80 + take) * 150; front.push([x, w, h]); x += w + 6; i++; }
  for (const [bx, w, h] of back) o += `<rect x="${n(bx)}" y="${n(base - h)}" width="${n(w)}" height="${n(h)}" fill="#0b0b0b" stroke="#fff" stroke-opacity=".18"/>`;
  front.forEach(([bx, w, h], j) => {
    o += `<rect x="${n(bx)}" y="${n(base - h)}" width="${n(w)}" height="${n(h)}" fill="#0e0e0e" stroke="#fff" stroke-opacity=".45"/>`;
    for (let wy = base - h + 12; wy < base - 10; wy += 14) for (let wx = bx + 8; wx < bx + w - 10; wx += 12) {
      const s = rnd(wx * .31 + wy * .17 + j);
      if (s > .62) o += `<rect class="${s > .93 ? "win" : ""}" style="animation-delay:-${n(s * 5)}s" x="${n(wx)}" y="${n(wy)}" width="5" height="7" fill="#fff" opacity="${n(.35 + s * .55)}"/>`;
    }
  });
  o += `<rect y="${base}" width="800" height="${450 - base}" fill="#050505"/><path d="M0 ${base}H800" stroke="#fff" stroke-opacity=".6"/>`;
  for (let k = 0; k < 9; k++) o += `<path class="sw" style="animation-duration:${6 + k}s" d="M0 ${base + 14 + k * k * 1.4}H800" stroke="#fff" opacity="${n(.08 + k * .02)}" stroke-dasharray="${10 + k * 8} ${14 + k * 5}"/>`;
  front.forEach(([bx, w], j) => { if (j % 2) o += `<rect class="gl" style="animation-delay:-${j * .3}s" x="${n(bx + w / 3)}" y="${base + 8}" width="${n(w / 3)}" height="${n(40 + rnd(j) * 50)}" fill="#fff" opacity=".07"/>`; });
  let rain = "";
  for (let k = 0; k < 140; k++) { const rx = rnd(k + 300) * 840 - 20, ry = rnd(k + 500) * 450 - 60; rain += `<path class="rain" style="animation-delay:-${n(rnd(k) * .7)}s" d="M${n(rx)} ${n(ry)}l-4 14" stroke="#fff" stroke-width="1" opacity="${n(.25 + rnd(k + 9) * .4)}"/>`; }
  let rip = "";
  for (let k = 0; k < 10; k++) rip += `<ellipse class="rip" style="animation-delay:-${n(rnd(k + 70) * 1.6)}s" cx="${n(40 + rnd(k + 90) * 720)}" cy="${n(base + 20 + rnd(k + 60) * 100)}" rx="18" ry="4" fill="none" stroke="#fff" opacity=".6"/>`;
  o += `<g class="in">${rain}${rip}</g>`;
  return svg(o);
}

function road({ take = 0 } = {}) {
  const hz = 250;
  let o = `<rect width="800" height="450" fill="#070707"/>${stars(30, 140, 20 + take)}`;
  o += `<g class="sink"><circle cx="${400 + (take - 1) * 160}" cy="${hz - 40}" r="70" fill="none" stroke="#fff" opacity=".12"/><circle cx="${400 + (take - 1) * 160}" cy="${hz - 40}" r="52" fill="#efefef"/></g>`;
  o += ridge(10 + take, hz - 2, 70, .007, "#0e0e0e", .3, hz);
  o += ridge(14 + take, hz + 12, 34, .013, "#0a0a0a", .55, hz);
  o += `<rect y="${hz}" width="800" height="${450 - hz}" fill="#050505"/>`;
  for (let k = 0; k < 10; k++) o += `<path d="M${400 - 26 - k * 70} ${hz}L${-900 + k * 40} 450M${400 + 26 + k * 70} ${hz}L${1700 - k * 40} 450" stroke="#fff" opacity="${n(.05 + k * .006)}"/>`;
  o += `<path d="M386 ${hz}L120 450H680L414 ${hz}Z" fill="#0c0c0c"/><path d="M386 ${hz}L120 450M414 ${hz}L680 450" stroke="#fff" stroke-width="2" opacity=".8"/>`;
  o += `<path class="lane" d="M400 ${hz}V450" stroke="#fff" stroke-width="4" stroke-dasharray="18 22" opacity=".9"/>`;
  o += `<text class="title" x="400" y="120" text-anchor="middle" fill="#fff" font-family="Inter,Helvetica Neue,Arial,sans-serif" font-weight="600" font-size="46">OPEN ROAD</text>`;
  return svg(o);
}

const svg = (body) => `<svg class="sc" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

window.scene = (kind, opts) => ({ sea, city, road })[kind](opts);
