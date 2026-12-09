(() => {
const range = (k) => Array.from({ length: k }, (_, i) => i);
const F = 'font-family="Geist,Helvetica Neue,Arial,sans-serif"';
const INK = "#0a0908", PAPER = "#f4f2ee", CARD = "#fbfaf7", LINE = "#d9d5cc", MID = "#e6e3dd", SOFT = "#c9c4ba", ACC = "#d1fe17";

document.head.insertAdjacentHTML("beforeend", `<style>
.ds{display:block;width:100%;height:100%}
.ds *{transform-box:fill-box}
.ds .w1{animation:ds-in 4s cubic-bezier(.23,1,.32,1) infinite}
.ds .w2{animation:ds-in 4s cubic-bezier(.23,1,.32,1) .25s infinite}
.ds .bar{transform-origin:0 50%;animation:ds-bar 3s cubic-bezier(.77,0,.175,1) infinite}
.ds .pulse{animation:ds-pulse 2.4s ease-in-out infinite}
.ds .caret{animation:ds-caret 1s steps(1) infinite}
.ds .shim{animation:ds-shim 1.6s ease-in-out infinite}
@keyframes ds-in{0%{opacity:0;transform:translateY(14px)}18%,82%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-8px)}}
@keyframes ds-bar{0%{transform:scaleX(0)}45%,80%{transform:scaleX(1)}100%{transform:scaleX(0)}}
@keyframes ds-pulse{50%{opacity:.45}}
@keyframes ds-caret{50%{opacity:0}}
@keyframes ds-shim{50%{opacity:.55}}
@media (prefers-reduced-motion:reduce){.ds *{animation:none!important}}
</style>`);

function app(x, y, w, h, k = 1) {
  const s = w / 560;
  return `<g transform="translate(${x} ${y}) scale(${s})">
<rect width="560" height="330" rx="8" fill="${CARD}" stroke="${LINE}" stroke-width="${1.5 / s}"/>
<rect x="0" y="36" width="560" height="1.5" fill="${LINE}"/>
${range(3).map((i) => `<circle cx="${18 + i * 14}" cy="18" r="4.5" fill="${MID}"/>`).join("")}
<text x="70" y="23" ${F} font-weight="600" font-size="13" fill="${INK}">Fieldcut</text>
<rect x="140" y="11" width="52" height="16" rx="3" fill="${MID}"/><text x="166" y="23" text-anchor="middle" ${F} font-size="9.5" fill="${INK}">Create</text>
<text x="214" y="23" ${F} font-size="9.5" fill="#8f8a82">Edit</text><text x="248" y="23" ${F} font-size="9.5" fill="#8f8a82">Library</text>
${range(3).map((i) => `<rect class="shim" style="animation-delay:-${i * .4}s" x="${40 + i * 164}" y="66" width="152" height="86" rx="4" fill="${MID}"/>`).join("")}
${range(3).map((i) => `<rect x="${40 + i * 164}" y="160" width="${70 + i * 12}" height="6" rx="3" fill="${MID}"/>`).join("")}
<rect x="100" y="238" width="360" height="62" rx="7" fill="${CARD}" stroke="${SOFT}" stroke-width="1.5"/>
<text x="116" y="262" ${F} font-size="11.5" fill="${INK}">Make a 30-second launch video for Fieldcut</text>
<rect class="caret" x="354" y="252" width="1.2" height="13" fill="${INK}"/>
${["Kling v3", "30s", "16:9"].map((t, i) => `<rect x="${116 + i * 50}" y="274" width="44" height="16" rx="3" fill="${MID}"/><text x="${138 + i * 50}" y="285.5" text-anchor="middle" ${F} font-size="8.5" fill="#6f6a62">${t}</text>`).join("")}
<rect class="gen" x="384" y="272" width="64" height="20" rx="4" fill="${ACC}"/><text x="416" y="285.5" text-anchor="middle" ${F} font-weight="600" font-size="9" fill="${INK}">Generate</text>
</g>`;
}

function walk() {
  let o = `<rect width="800" height="450" fill="${PAPER}"/>`;
  o += `<g class="push" style="transform-origin:540px 352px;transform-box:view-box">${app(120, 60, 560, 330)}`;
  o += `<g class="cur" style="transform:translate(140px,-60px)"><circle class="ring" cx="536" cy="352" r="16" fill="none" stroke="${INK}" stroke-width="2" style="opacity:0;transform-origin:536px 352px;transform-box:view-box"/><path d="M536 352l0 19 5-5 4 9 3-1.5-4-9 7 0z" fill="${INK}" stroke="${CARD}" stroke-width="1.5" stroke-linejoin="round"/></g></g>`;
  o += `<g class="cap" style="opacity:0"><rect x="250" y="392" width="300" height="34" rx="4" fill="${INK}"/><text x="400" y="414" text-anchor="middle" ${F} font-weight="500" font-size="15" fill="${CARD}">Describe the video once.</text></g>`;
  o += `<g class="endcard" style="opacity:0"><rect width="800" height="450" fill="${INK}"/><text class="ew" x="400" y="226" text-anchor="middle" ${F} font-weight="600" font-size="58" letter-spacing="-2" fill="${CARD}">Fieldcut</text><rect x="352" y="252" width="96" height="4" fill="${ACC}"/><text x="400" y="290" text-anchor="middle" ${F} font-size="15" fill="#9b968e">Your agent does the rest.</text></g>`;
  return svg(o);
}

function type() {
  return svg(`<rect width="800" height="450" fill="${INK}"/><text class="w1" x="80" y="210" ${F} font-weight="600" font-size="78" letter-spacing="-3" fill="${CARD}">Describe it</text><text class="w2" x="80" y="300" ${F} font-weight="600" font-size="78" letter-spacing="-3" fill="#6f6a62">once.</text><rect class="bar" x="80" y="330" width="230" height="6" fill="${ACC}"/>`);
}

function device() {
  let o = `<rect width="800" height="450" fill="${MID}"/>`;
  o += `<rect x="150" y="80" width="420" height="262" rx="10" fill="${INK}"/>${app(162, 92, 396, 233)}<path d="M110 342H610L590 362H130Z" fill="${INK}"/>`;
  o += `<rect x="600" y="150" width="110" height="220" rx="16" fill="${INK}"/><rect x="608" y="160" width="94" height="200" rx="10" fill="${CARD}"/>`;
  o += range(4).map((i) => `<rect class="shim" style="animation-delay:-${i * .3}s" x="616" y="${172 + i * 36}" width="78" height="28" rx="3" fill="${MID}"/>`).join("") + `<rect x="616" y="322" width="78" height="22" rx="4" fill="${ACC}"/>`;
  return svg(o);
}

function grid() {
  let o = `<rect width="800" height="450" fill="${PAPER}"/>`;
  const cells = [[60, 60, 330, 150], [410, 60, 330, 150], [60, 230, 210, 160], [290, 230, 210, 160], [520, 230, 220, 160]];
  o += cells.map(([x, y, w, h], i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${i === 1 ? INK : CARD}" stroke="${LINE}" stroke-width="1.5"/><rect x="${x + 20}" y="${y + h - 40}" width="${w * .45}" height="9" rx="4.5" fill="${i === 1 ? "#4a4642" : MID}"/><rect x="${x + 20}" y="${y + h - 24}" width="${w * .3}" height="7" rx="3.5" fill="${i === 1 ? "#2d2b28" : MID}"/>`).join("");
  o += `<circle class="pulse" cx="100" cy="100" r="16" fill="${ACC}"/><rect x="450" y="96" width="120" height="10" rx="5" fill="${CARD}"/><rect x="450" y="114" width="80" height="8" rx="4" fill="#6f6a62"/>`;
  o += range(5).map((i) => `<rect class="pulse" style="animation-delay:-${i * .3}s" x="${310 + i * 34}" y="${250 + (4 - i) * 14}" width="22" height="${50 + i * 14}" rx="3" fill="${i === 4 ? INK : SOFT}"/>`).join("");
  return svg(o);
}

function logo() {
  return svg(`<rect width="800" height="450" fill="${CARD}"/><text x="400" y="240" text-anchor="middle" ${F} font-weight="600" font-size="64" letter-spacing="-2.5" fill="${INK}">Fieldcut</text><rect class="bar" x="340" y="268" width="120" height="5" fill="${ACC}"/>`);
}

const svg = (body) => `<svg class="ds" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
window.shot = (kind) => ({ walk, type, device, grid, logo })[kind]();
})();
