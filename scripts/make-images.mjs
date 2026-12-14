// Renders the favicon set, app icons and the social share image into public/.
// Run with: npm run images
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const out = (name) => new URL(`../public/${name}`, import.meta.url);
const GOLD = '#f2c14e';
const SITE_HOST = readFileSync(new URL('../site.config.ts', import.meta.url), 'utf8').match(/SITE_URL = '(?:https?:\/\/)?([^']+)'/)[1];
const BG = '#0e0e10';

/** The Cull mark: a gold frame with a glowing dot. `pad` = share of the canvas left empty around it. */
function iconSvg(size, { rounded = true, pad = 0.2 } = {}) {
  const s = size;
  const w = s * (1 - pad * 2);
  const h = w * 0.78;
  const x = (s - w) / 2;
  const y = (s - h) / 2;
  const sw = w * 0.11;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${GOLD}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${GOLD}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bg" cx="0.5" cy="0" r="1">
      <stop offset="0" stop-color="#1a1813"/>
      <stop offset="0.7" stop-color="${BG}"/>
    </radialGradient>
  </defs>
  <rect width="${s}" height="${s}" rx="${rounded ? s * 0.22 : 0}" fill="url(#bg)"/>
  <rect x="${x + sw / 2}" y="${y + sw / 2}" width="${w - sw}" height="${h - sw}" rx="${w * 0.12}" fill="none" stroke="${GOLD}" stroke-width="${sw}"/>
  <circle cx="${s / 2}" cy="${s / 2}" r="${w * 0.36}" fill="url(#glow)"/>
  <circle cx="${s / 2}" cy="${s / 2}" r="${w * 0.14}" fill="${GOLD}"/>
</svg>`;
}

function png(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true } }).render().asPng();
}

/** A minimal .ico that wraps PNG images (supported by every current browser and Windows). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

// ---- icons ----
writeFileSync(out('favicon.svg'), iconSvg(64, { pad: 0.17 }));
writeFileSync(
  out('favicon.ico'),
  ico([16, 32, 48].map((size) => ({ size, data: png(iconSvg(size, { pad: 0.12 }), size) }))),
);
writeFileSync(out('favicon-32.png'), png(iconSvg(32, { pad: 0.12 }), 32));
writeFileSync(out('apple-touch-icon.png'), png(iconSvg(180, { rounded: false, pad: 0.2 }), 180));
writeFileSync(out('icon-192.png'), png(iconSvg(192), 192));
writeFileSync(out('icon-512.png'), png(iconSvg(512), 512));
writeFileSync(out('icon-maskable-512.png'), png(iconSvg(512, { rounded: false, pad: 0.27 }), 512));

// ---- social image, 1200 x 630 ----
const FONT = "'Segoe UI Variable Display', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="bgglow" cx="0.25" cy="-0.1" r="1.1">
      <stop offset="0" stop-color="#2a2312"/>
      <stop offset="0.55" stop-color="#0b0b0d"/>
      <stop offset="1" stop-color="#09090b"/>
    </radialGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b1f3b"/><stop offset="0.45" stop-color="#7a3f5c"/>
      <stop offset="0.72" stop-color="#e58a4e"/><stop offset="1" stop-color="#f6c66b"/>
    </linearGradient>
    <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e2a35e"/><stop offset="1" stop-color="#1a1d33"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff3c9"/><stop offset="0.4" stop-color="#ffd27a"/>
      <stop offset="1" stop-color="#ffd27a" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="frame"><rect x="640" y="120" width="500" height="390" rx="22"/></clipPath>
    <radialGradient id="dotglow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${GOLD}" stop-opacity="0.6"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgglow)"/>

  <!-- logo -->
  <rect x="72" y="78" width="58" height="46" rx="10" fill="none" stroke="${GOLD}" stroke-width="6"/>
  <circle cx="101" cy="101" r="24" fill="url(#dotglow)"/>
  <circle cx="101" cy="101" r="8" fill="${GOLD}"/>
  <text x="148" y="117" font-family="${FONT}" font-size="46" font-weight="700" fill="#ededf0" letter-spacing="-1.5">Cull</text>

  <!-- headline -->
  <text font-family="${FONT}" font-weight="700" fill="#ededf0" font-size="64" letter-spacing="-2.5">
    <tspan x="72" y="250">Free photo</tspan>
    <tspan x="72" y="322">culling in your</tspan>
    <tspan x="72" y="394" fill="${GOLD}">browser.</tspan>
  </text>
  <text font-family="${FONT}" font-size="25" fill="#b0b0b8">
    <tspan x="72" y="458">Keep the good ones with a controller</tspan>
    <tspan x="72" y="492">or keyboard. Nothing is uploaded.</tspan>
  </text>

  <!-- button pill -->
  <rect x="72" y="532" width="232" height="52" rx="26" fill="${GOLD}"/>
  <text x="188" y="566" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="700" fill="#1a1405">Start culling</text>
  <text x="326" y="566" font-family="${FONT}" font-size="21" fill="#8b8b95">${SITE_HOST}</text>

  <!-- photo frame -->
  <rect x="636" y="116" width="508" height="398" rx="25" fill="#000" opacity="0.6"/>
  <g clip-path="url(#frame)">
    <rect x="640" y="120" width="500" height="390" fill="url(#sky)"/>
    <circle cx="955" cy="335" r="95" fill="url(#sun)"/>
    <path d="M640 360 L700 300 L740 330 L800 260 L860 340 L900 310 L950 350 L1010 290 L1070 340 L1140 300 V400 H640Z" fill="#3a2440" opacity="0.85"/>
    <path d="M640 380 L720 330 L780 360 L840 320 L900 370 L960 350 L1020 385 L1090 340 L1140 370 V410 H640Z" fill="#241a33"/>
    <rect x="640" y="400" width="500" height="110" fill="url(#lake)"/>
    <rect x="640" y="400" width="500" height="110" fill="#0a0b14" opacity="0.35"/>
    <rect x="1030" y="140" width="92" height="34" rx="17" fill="${GOLD}"/>
    <text x="1076" y="163" text-anchor="middle" font-family="${FONT}" font-size="17" font-weight="700" fill="#1a1405">★ Kept</text>
  </g>
  <rect x="640" y="120" width="500" height="390" rx="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>

  <!-- controller legend -->
  <g font-family="${FONT}" font-size="19" fill="#b0b0b8">
    <rect x="700" y="536" width="380" height="50" rx="25" fill="#16161a" stroke="rgba(255,255,255,0.1)"/>
    <circle cx="734" cy="561" r="14" fill="#1c1c21" stroke="rgba(255,255,255,0.2)"/>
    <text x="734" y="567" text-anchor="middle" font-size="15" font-weight="700" fill="#5dbb46">A</text>
    <text x="756" y="568">Keep</text>
    <circle cx="836" cy="561" r="14" fill="#1c1c21" stroke="rgba(255,255,255,0.2)"/>
    <text x="836" y="567" text-anchor="middle" font-size="15" font-weight="700" fill="#e5484d">B</text>
    <text x="858" y="568">Unkeep</text>
    <circle cx="962" cy="561" r="14" fill="#1c1c21" stroke="rgba(255,255,255,0.2)"/>
    <text x="962" y="567" text-anchor="middle" font-size="15" font-weight="700" fill="#f2b705">Y</text>
    <text x="984" y="568">Zoom</text>
  </g>
</svg>`;
writeFileSync(out('og-image.png'), png(og, 1200));
console.log('Icons and og-image.png written to public/');
