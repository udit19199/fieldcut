(() => {
const range = (k) => Array.from({ length: k }, (_, i) => i);
const F = 'font-family="Geist,Helvetica Neue,Arial,sans-serif"';
const BG = "#131211", CARD = "#1b1a18", RAISE = "#232220", LINE = "#2f2d2a", TEXT = "#f5f3ef", MUTED = "#9b968e", FAINT = "#5f5a53", ACC = "#d1fe17";

document.head.insertAdjacentHTML("beforeend", `<style>
.es{display:block;width:100%;height:100%}
.es *{transform-box:fill-box}
.es .wa{animation:es-word 3.6s cubic-bezier(.23,1,.32,1) infinite}
.es .wb{animation:es-word 3.6s cubic-bezier(.23,1,.32,1) .18s infinite}
.es .bar{transform-origin:0 50%;animation:es-bar 3.6s cubic-bezier(.77,0,.175,1) infinite}
.es .spin{transform-origin:center;animation:es-spin 14s linear infinite}
.es .spin2{transform-origin:center;animation:es-spin 9s linear infinite reverse}
.es .breathe{transform-origin:center;animation:es-breathe 3.2s cubic-bezier(.77,0,.175,1) infinite alternate}
.es .hi{animation:es-hi 4.8s steps(1) infinite}
.es .caret{animation:es-caret 1s steps(1) infinite}
.es .shim{animation:es-shim 1.8s ease-in-out infinite}
.es .sweep{animation:es-sweep 3.2s cubic-bezier(.77,0,.175,1) infinite}
@keyframes es-word{0%{opacity:0;transform:translateY(16px)}16%,80%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-10px)}}
@keyframes es-bar{0%,10%{transform:scaleX(0)}45%,80%{transform:scaleX(1)}100%{transform:scaleX(0)}}
@keyframes es-spin{to{transform:rotate(360deg)}}
@keyframes es-breathe{from{transform:scale(.86)}to{transform:scale(1.08)}}
@keyframes es-hi{0%,16%{opacity:1}17%,100%{opacity:0}}
@keyframes es-caret{50%{opacity:0}}
@keyframes es-shim{50%{opacity:.5}}
@keyframes es-sweep{0%{transform:translateX(-260px)}60%,100%{transform:translateX(260px)}}
@media (prefers-reduced-motion:reduce){.es *{animation:none!important}}
</style>`);

function app() {
  return `<rect x="100" y="50" width="600" height="350" rx="8" fill="${CARD}" stroke="${LINE}" stroke-width="1.5"/>
<rect x="100" y="88" width="600" height="1.5" fill="${LINE}"/>
<text x="122" y="75" ${F} font-weight="600" font-size="13" fill="${TEXT}">Fieldcut</text>
<rect x="190" y="62" width="52" height="18" rx="3" fill="${RAISE}"/><text x="216" y="75" text-anchor="middle" ${F} font-size="10" fill="${TEXT}">Create</text>
<text x="262" y="75" ${F} font-size="10" fill="${FAINT}">Edit</text><text x="294" y="75" ${F} font-size="10" fill="${FAINT}">Library</text>
${range(3).map((i) => `<rect class="shim" style="animation-delay:-${i * .5}s" x="${136 + i * 180}" y="112" width="168" height="94" rx="4" fill="${RAISE}"/><rect x="${136 + i * 180}" y="214" width="${76 + i * 14}" height="6" rx="3" fill="${RAISE}"/>`).join("")}
<rect x="200" y="290" width="400" height="74" rx="7" fill="${RAISE}" stroke="${LINE}" stroke-width="1.5"/>
<text x="218" y="317" ${F} font-size="12.5" fill="${TEXT}">Make a launch video for Fieldcut</text>
<rect class="caret" x="413" y="306" width="1.3" height="14" fill="${TEXT}"/>
${["Kling v3", "16:9"].map((t, i) => `<rect x="${218 + i * 56}" y="334" width="50" height="18" rx="3" fill="${LINE}"/><text x="${243 + i * 56}" y="346.5" text-anchor="middle" ${F} font-size="9" fill="${MUTED}">${t}</text>`).join("")}
<rect class="gen" x="508" y="331" width="76" height="23" rx="4" fill="${ACC}" style="transform-origin:center"/><text x="546" y="346.5" text-anchor="middle" ${F} font-weight="600" font-size="10" fill="#0a0908">Generate</text>`;
}

function walk() {
  let o = `<rect width="800" height="450" fill="${BG}"/><g class="push" style="transform-origin:546px 342px;transform-box:view-box">${app()}`;
  o += `<g class="cur" style="opacity:0"><circle class="ring" cx="546" cy="342" r="18" fill="none" stroke="${TEXT}" stroke-width="2" style="opacity:0;transform-origin:546px 342px;transform-box:view-box"/><path d="M546 342l0 20 5.5-5.5 4.5 9.5 3.2-1.6-4.4-9.4 7.6 0z" fill="${TEXT}" stroke="#0a0908" stroke-width="1.5" stroke-linejoin="round"/></g></g>`;
  o += `<g class="cap" style="opacity:0"><rect x="262" y="398" width="276" height="32" rx="4" fill="#0a0908" stroke="${LINE}"/><text x="400" y="419" text-anchor="middle" ${F} font-weight="500" font-size="14" fill="${TEXT}">One line in. A video out.</text></g>`;
  o += `<g class="endcard" style="opacity:0"><rect width="800" height="450" fill="#0a0908"/><text class="ew" x="400" y="228" text-anchor="middle" ${F} font-weight="600" font-size="60" letter-spacing="-2" fill="${TEXT}">Fieldcut</text><rect x="354" y="254" width="92" height="4" fill="${ACC}"/></g>`;
  return svg(o);
}

function type() {
  return svg(`<rect width="800" height="450" fill="${BG}"/><text class="wa" x="90" y="214" ${F} font-weight="600" font-size="84" letter-spacing="-3.5" fill="${TEXT}">Videos,</text><text class="wb" x="90" y="300" ${F} font-weight="600" font-size="84" letter-spacing="-3.5" fill="${FAINT}">on request.</text><rect class="bar" x="92" y="330" width="240" height="6" fill="${ACC}"/>`);
}

function shapes() {
  return svg(`<rect width="800" height="450" fill="${BG}"/>
<g class="spin" style="transform-origin:400px 225px;transform-box:view-box"><circle cx="400" cy="225" r="150" fill="none" stroke="${LINE}" stroke-width="1.5"/><circle cx="550" cy="225" r="9" fill="${ACC}"/></g>
<g class="spin2" style="transform-origin:400px 225px;transform-box:view-box"><circle cx="400" cy="225" r="100" fill="none" stroke="${LINE}" stroke-width="1.5" stroke-dasharray="4 8"/><circle cx="400" cy="125" r="5" fill="${TEXT}"/></g>
<circle class="breathe" cx="400" cy="225" r="46" fill="${TEXT}" style="transform-origin:400px 225px;transform-box:view-box"/>
<text x="40" y="420" ${F} font-weight="600" font-size="15" fill="${TEXT}">Fieldcut</text>`);
}

function montage() {
  const words = ["Ask", "Pick", "Change", "Ship", "Agents", "Library"];
  return svg(`<rect width="800" height="450" fill="${BG}"/>${words.map((w, i) => { const x = 70 + (i % 3) * 226, y = 70 + Math.floor(i / 3) * 160; return `<rect x="${x}" y="${y}" width="210" height="146" rx="6" fill="${CARD}" stroke="${LINE}" stroke-width="1.5"/><rect class="hi" style="animation-delay:${i * .8}s;opacity:0" x="${x}" y="${y}" width="210" height="146" rx="6" fill="${ACC}"/><text x="${x + 20}" y="${y + 124}" ${F} font-weight="600" font-size="26" letter-spacing="-1" fill="${TEXT}">${w}</text><text class="hi" style="animation-delay:${i * .8}s;opacity:0" x="${x + 20}" y="${y + 124}" ${F} font-weight="600" font-size="26" letter-spacing="-1" fill="#0a0908">${w}</text>`; }).join("")}`);
}

function logo() {
  return svg(`<rect width="800" height="450" fill="#0a0908"/><text x="400" y="238" text-anchor="middle" ${F} font-weight="600" font-size="72" letter-spacing="-3" fill="${TEXT}">Fieldcut</text><g style="clip-path:inset(0)"><rect class="sweep" x="270" y="160" width="60" height="110" fill="#0a0908" opacity=".55" transform="skewX(-18)"/></g><rect x="350" y="268" width="100" height="4" fill="${ACC}"/>`);
}

const svg = (body) => `<svg class="es" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
window.shot = (kind) => ({ walk, type, shapes, montage, logo })[kind]();
})();
