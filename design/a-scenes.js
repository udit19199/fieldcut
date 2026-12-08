const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
const n = (v) => +v.toFixed(2);
const range = (k) => Array.from({ length: k }, (_, i) => i);

const css = `
.as{display:block;width:100%;height:100%}
.as *{transform-box:fill-box}
.as .rays{transform-origin:50% 0;animation:as-rays 10s ease-in-out infinite alternate}
.as .tail{transform-origin:0 15%;animation:as-sway 3.4s ease-in-out infinite alternate}
.as .hairb{transform-origin:50% 0;animation:as-sway2 4s ease-in-out infinite alternate}
.as .pl{transform-origin:50% 100%;animation:as-wave 1.3s ease-in-out infinite alternate}
.as .spk path{transform-origin:center;animation:as-twk 2.4s ease-in-out infinite}
.as .dust{animation:as-up linear infinite}
.as .pet{animation:as-fall linear infinite}
.as .blink{transform-origin:center;animation:as-blink 6s infinite}
.as .twk{transform-origin:center;animation:as-twk2 3s ease-in-out infinite}
.as .bob{animation:as-bob 2.6s ease-in-out infinite alternate}
.as .spot{opacity:0;transition:opacity 1200ms cubic-bezier(.23,1,.32,1)}
.as .bk{opacity:.4;transition:opacity 1200ms cubic-bezier(.23,1,.32,1)}
.as .pens{opacity:0;transform:translateY(18px);transition:opacity 900ms cubic-bezier(.23,1,.32,1),transform 1100ms cubic-bezier(.23,1,.32,1)}
.as .spks{opacity:0;transition:opacity 900ms cubic-bezier(.23,1,.32,1)}
.as .ttl{opacity:0;letter-spacing:.9em;transition:opacity 900ms cubic-bezier(.23,1,.32,1) 150ms,letter-spacing 1500ms cubic-bezier(.23,1,.32,1) 150ms}
.e-spot .as .spot{opacity:1}.e-spot .as .bk{opacity:.85}
.e-glow .as .pens{opacity:1;transform:none}
.e-spark .as .spks{opacity:1}
.e-title .as .ttl{opacity:1;letter-spacing:.45em}
@keyframes as-rays{from{transform:rotate(-2.5deg)}to{transform:rotate(2.5deg)}}
@keyframes as-sway{from{transform:rotate(-5deg)}to{transform:rotate(6deg)}}
@keyframes as-sway2{from{transform:skewX(-2deg)}to{transform:skewX(3deg)}}
@keyframes as-wave{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
@keyframes as-twk{0%,100%{transform:scale(.25);opacity:.2}50%{transform:scale(1);opacity:1}}
@keyframes as-twk2{50%{transform:scale(.82) rotate(18deg);opacity:.8}}
@keyframes as-up{from{transform:translateY(0);opacity:0}20%{opacity:.6}to{transform:translateY(-90px);opacity:0}}
@keyframes as-fall{from{transform:translate(0,0) rotate(0)}to{transform:translate(-160px,300px) rotate(540deg)}}
@keyframes as-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.06)}}
@keyframes as-bob{to{transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.as *{animation:none!important}}
`;
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const DEFS = `<defs>
<radialGradient id="asGlow"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="asBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>
<linearGradient id="asSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0b0b"/><stop offset=".5" stop-color="#2a2a2a"/><stop offset=".78" stop-color="#9a9a9a"/></linearGradient>
<radialGradient id="asIris" cx=".5" cy=".38"><stop offset="0" stop-color="#6b6b6b"/><stop offset=".55" stop-color="#2a2a2a"/><stop offset="1" stop-color="#0b0b0b"/></radialGradient>
<pattern id="asTone" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".9" fill="#fff"/></pattern>
<filter id="asBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
<clipPath id="asAlmond"><path d="M236 252Q400 120 566 238Q400 334 236 252Z"/></clipPath>
</defs>`;

const star4 = (x, y, s, i) => `<path style="animation-delay:-${n(rnd(i + 3) * 2.4)}s" transform="translate(${n(x)} ${n(y)})" d="M0 ${-s}Q${n(s * .14)} ${n(-s * .14)} ${s} 0Q${n(s * .14)} ${n(s * .14)} 0 ${s}Q${n(-s * .14)} ${n(s * .14)} ${-s} 0Q${n(-s * .14)} ${n(-s * .14)} 0 ${-s}Z" fill="#fff"/>`;

function figure(pose) {
  const arms = pose === "mic"
    ? `<path d="M11 -156L16 -159L35 -196L31 -199Z"/><circle cx="33" cy="-199" r="3.4"/><path d="M33 -200L41 -214" stroke-width="4.5" stroke-linecap="round"/><circle cx="42" cy="-216" r="4.6"/><path d="M-11 -156L-15 -153L-46 -127L-42 -123Z"/><circle cx="-44" cy="-125" r="3.2"/>`
    : `<path d="M11 -156L15 -154L19 -112L15 -111Z"/><path d="M-11 -156L-15 -154L-19 -112L-15 -111Z"/>`;
  const body = `
<path class="hairb" d="M-19 -194C-26 -214 24 -216 20 -192C31 -160 31 -118 40 -84C31 -88 24 -94 18 -100C16 -122 12 -150 10 -168L-10 -168C-12 -150 -16 -122 -18 -100C-24 -94 -31 -88 -40 -84C-31 -118 -31 -160 -19 -194Z"/>
<path class="tail" d="M14 -205C42 -216 66 -196 73 -160C79 -131 71 -108 85 -90C62 -98 54 -125 50 -150C46 -172 34 -190 14 -197Z"/>
<ellipse cx="0" cy="-187" rx="16.5" ry="19"/>
<path d="M9 -207L24 -219L26 -204ZM9 -207L5 -222L18 -216Z"/>
<rect x="-4" y="-171" width="8" height="12"/>
<path d="M-13 -161L13 -161L10 -120L-10 -120Z"/>
<path d="M-11 -123L11 -123L36 -82Q31 -75 26 -82Q20 -74 15 -82Q10 -74 5 -82Q0 -74 -5 -82Q-10 -74 -15 -82Q-20 -74 -26 -82Q-31 -75 -36 -82Z"/>
<path d="M-9 -82L-5 -82L-4 -8L-11 -8ZM5 -82L9 -82L11 -8L4 -8Z"/>
<path d="M-13 -10H-3V0H-15ZM3 -10H13V0H3Z"/>
${arms}`;
  return `<g class="bob"><g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" opacity=".7">${body}</g><g fill="#000" stroke="#000" stroke-width="2.6" stroke-linejoin="round">${body}<path d="M-12 -180H12V-150H-12Z"/></g></g>`;
}

function stage({ take = 0 } = {}) {
  const v = [{ x: 400, s: 1 }, { x: 320, s: 1.4 }][take % 2];
  let o = `${DEFS}<rect width="800" height="450" fill="#000"/><rect width="800" height="450" fill="url(#asTone)" opacity=".07"/>`;
  o += `<ellipse class="bk" cx="${v.x}" cy="230" rx="300" ry="240" fill="url(#asGlow)"/>`;
  o += `<g class="rays">${range(9).map((i) => { const a = -60 + i * 15, x2 = 400 + Math.tan(a * Math.PI / 180) * 520; return `<path d="M392 -40L408 -40L${n(x2 + 40)} 480L${n(x2 - 40)} 480Z" fill="#fff" opacity="${n(.025 + rnd(i) * .03)}"/>`; }).join("")}</g>`;
  o += `<g class="spot"><path d="M${v.x - 26} -20L${v.x + 26} -20L${v.x + 175} 372L${v.x - 175} 372Z" fill="url(#asBeam)" opacity=".55"/><ellipse cx="${v.x}" cy="372" rx="180" ry="22" fill="#fff" opacity=".5" filter="url(#asBlur)"/></g>`;
  o += `<rect y="372" width="800" height="78" fill="#060606"/><path d="M0 372H800" stroke="#fff" stroke-opacity=".3"/>`;
  o += range(20).map((i) => `<circle cx="${20 + i * 40}" cy="378" r="1.6" fill="#fff" opacity=".55"/>`).join("");
  o += `<g transform="translate(${v.x} 372) scale(${v.s})">${figure("mic")}</g>`;
  o += `<g class="spks">${[[-150, -230, 12], [140, -250, 9], [-120, -250, 7], [190, -160, 14], [-210, -120, 8], [90, -205, 10], [-40, -260, 6], [230, -280, 7], [-250, -240, 11], [30, -150, 5]].map(([dx, dy, s], i) => star4(v.x + dx, 372 + dy, s, i)).join("")}</g>`;
  o += range(18).map((i) => `<circle class="dust" style="animation-duration:${n(5 + rnd(i) * 5)}s;animation-delay:-${n(rnd(i + 9) * 8)}s" cx="${n(rnd(i * 3) * 800)}" cy="${n(200 + rnd(i * 7) * 170)}" r="${n(.6 + rnd(i) * 1.2)}" fill="#fff"/>`).join("");
  let heads = "", pens = "";
  for (let i = 0; i < 24; i++) {
    const x = i * 35 - 10 + rnd(i) * 14, y = 438 + rnd(i + 40) * 10, r = 20 + rnd(i + 2) * 5;
    heads += `<ellipse cx="${n(x)}" cy="${n(y + 30)}" rx="${n(r * 1.9)}" ry="${n(r * 1.2)}" fill="#030303"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#050505" stroke="#fff" stroke-opacity=".14"/>`;
    const px = x + (i % 2 ? 14 : -12);
    pens += `<g class="pl" style="animation-delay:-${n(rnd(i + 5) * 1.3)}s"><path d="M${n(px)} ${n(y - 4)}L${n(px + 2)} ${n(y - 40)}" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/><circle cx="${n(px + 2)}" cy="${n(y - 44)}" r="10" fill="#fff" opacity=".35" filter="url(#asBlur)"/><circle cx="${n(px + 2)}" cy="${n(y - 43)}" r="3" fill="#fff"/></g>`;
  }
  o += `<g class="pens">${pens}</g>${heads}`;
  o += `<g class="ttl"><text x="400" y="62" text-anchor="middle" fill="#fff" font-family="Geist,Helvetica Neue,Arial,sans-serif" font-weight="300" font-size="30">FIRST LIGHT</text></g>`;
  return svg(o);
}

function eye({ take = 0 } = {}) {
  let o = `${DEFS}<rect width="800" height="450" fill="#d6d6d6"/><rect width="800" height="450" fill="url(#asTone)" opacity=".25"/>`;
  o += `<g class="blink">`;
  o += `<path d="M236 252Q400 120 566 238Q400 334 236 252Z" fill="#f6f6f6"/>`;
  o += `<g clip-path="url(#asAlmond)"><circle cx="402" cy="236" r="86" fill="url(#asIris)"/><circle cx="402" cy="236" r="66" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="2"/><circle cx="402" cy="236" r="34" fill="#070707"/>`;
  o += `<g class="twk" style="transform-origin:402px 236px;transform-box:view-box"><path d="M402 204L410 226L433 226L414 240L421 263L402 249L383 263L390 240L371 226L394 226Z" fill="#fff" filter="url(#asBlur)" opacity=".7"/><path d="M402 204L410 226L433 226L414 240L421 263L402 249L383 263L390 240L371 226L394 226Z" fill="#fff"/></g>`;
  o += `<ellipse cx="356" cy="196" rx="16" ry="11" fill="#fff"/><circle cx="446" cy="282" r="6" fill="#fff"/><path d="M236 170H566V200H236Z" fill="#000" opacity=".18"/></g>`;
  o += `<path d="M214 254Q296 146 410 138Q514 134 584 226Q520 166 410 156Q300 160 214 254Z" fill="#0a0a0a"/>`;
  o += `<path d="M566 216L606 192L576 226ZM580 230L616 224L584 240ZM232 238L208 230L230 248Z" fill="#0a0a0a"/>`;
  o += `<path d="M276 270Q402 320 536 264" fill="none" stroke="#2a2a2a" stroke-width="3" stroke-linecap="round"/></g>`;
  o += `<path d="M300 92Q392 58 498 96" fill="none" stroke="#1a1a1a" stroke-width="7" stroke-linecap="round"/>`;
  o += range(10).map((i) => { const x0 = -30 + i * 92 + (take ? 30 : 0), w = 60 + rnd(i) * 40, h = 90 + rnd(i + 4) * 90, tip = x0 + w * (.3 + rnd(i + 8) * .5); return `<path d="M${n(x0)} -10Q${n(x0 + w * .15)} ${n(h * .6)} ${n(tip)} ${n(h)}Q${n(x0 + w * .7)} ${n(h * .5)} ${n(x0 + w)} -10Z" fill="#0a0a0a"/><path d="M${n(x0 + w * .45)} 0Q${n(x0 + w * .5)} ${n(h * .35)} ${n(tip)} ${n(h * .7)}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>`; }).join("");
  o += range(3).map((i) => `<path d="M${560 + i * 18} 340l-14 22" stroke="#8a8a8a" stroke-width="3" stroke-linecap="round"/>`).join("");
  o += `<g fill="#0a0a0a">${[[640, 150, 10], [690, 210, 6], [150, 330, 8]].map(([x, y, s], i) => star4(x, y, s, i).replace('fill="#fff"', 'fill="#0a0a0a"')).join("")}</g>`;
  return svg(o);
}

function roof({ take = 0 } = {}) {
  const sx = take ? 300 : 540;
  let o = `${DEFS}<rect width="800" height="450" fill="url(#asSky)"/><circle cx="${sx}" cy="300" r="120" fill="url(#asGlow)" opacity=".6"/><circle cx="${sx}" cy="300" r="64" fill="#efefef"/>`;
  o += range(5).map((i) => `<rect x="${n(rnd(i) * 500)}" y="${n(230 + i * 16)}" width="${n(220 + rnd(i + 1) * 260)}" height="3" rx="1.5" fill="#6a6a6a" opacity=".7"/>`).join("");
  let x = 0, i = 0;
  while (x < 800) { const w = 30 + rnd(i + 9) * 50, h = 30 + rnd(i * 3) * 70; o += `<rect x="${n(x)}" y="${n(340 - h)}" width="${n(w)}" height="${n(h + 20)}" fill="#3a3a3a"/>`; x += w + 2; i++; }
  x = 0; i = 0;
  while (x < 800) {
    const w = 40 + rnd(i + 30) * 60, h = 50 + rnd(i * 5 + 1) * 90;
    o += `<rect x="${n(x)}" y="${n(350 - h)}" width="${n(w)}" height="${n(h + 20)}" fill="#111"/>`;
    for (let k = 0; k < 6; k++) if (rnd(i * 10 + k) > .55) o += `<rect x="${n(x + 6 + rnd(k + i) * (w - 14))}" y="${n(350 - h + 10 + k * 12)}" width="4" height="5" fill="#bdbdbd" opacity=".7"/>`;
    x += w + 3; i++;
  }
  o += `<rect y="360" width="800" height="90" fill="#050505"/>`;
  o += `<g transform="translate(${take ? 600 : 230} 412) scale(.95)">${figure("rest")}</g>`;
  o += `<path d="M0 352H800M0 384H800" stroke="#000" stroke-width="5"/><path d="M0 352H800" stroke="#fff" stroke-opacity=".25"/>`;
  o += range(17).map((k) => `<rect x="${k * 50}" y="352" width="4" height="70" fill="#000"/>`).join("");
  o += `<rect y="420" width="800" height="30" fill="#000"/>`;
  o += range(26).map((k) => `<ellipse class="pet" style="animation-duration:${n(6 + rnd(k) * 6)}s;animation-delay:-${n(rnd(k + 7) * 12)}s" cx="${n(100 + rnd(k * 3) * 760)}" cy="${n(-60 + rnd(k * 5) * 200)}" rx="4.5" ry="2.6" fill="#f2f2f2" opacity="${n(.55 + rnd(k) * .4)}"/>`).join("");
  return svg(o);
}

const svg = (body) => `<svg class="as" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

window.anime = (kind, opts) => ({ stage, eye, roof })[kind](opts);
