#!/usr/bin/env node
/**
 * Finds the bundled logos (assets/brand-logos/*.png and the inline hotel logos in lib/hotelLogos.ts) that read faint
 * on the white logo plate, measured rather than judged by eye, and writes lib/faintLogos.ts: for each, a deeper shade
 * of the logo's own colour that BrandPlate and the map plates draw it in.
 *
 * "Faint": the logo's ink (pixels at least 30% opaque, weighted by opacity), laid over white, has a contrast ratio
 * against white under MIN_CONTRAST. Logos drawn in white or cream are left out: those sit on a dark plate instead
 * (LIGHT_LOGOS in components/BrandPlate.tsx). Colourful logos are left out too (one tint would flatten them).
 *
 * Run: node scripts/find-faint-logos.js
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const ROOT = path.join(__dirname, '..');
const MIN_CONTRAST = 2.6;
/** fine-line logos (ink covers under THIN_COVER of the picture) read faint at plate size even in a mid grey: they
 *  count as faint below THIN_CONTRAST (Capella's hairline grey, 3.3:1, looked washed out on the map plates) */
const THIN_COVER = 0.12;
const THIN_CONTRAST = 4.5;
/** the ink is lighter than this (relative luminance): a white/cream logo, which goes on the dark plate */
const LIGHT_INK = 0.8;
/** the shade the tint is darkened to (relative luminance), so it reads like a normal dark logo */
const TARGET_LUM = 0.06;

const lin = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

function measure(buf) {
  const png = PNG.sync.read(buf);
  const d = png.data;
  let w = 0, r = 0, g = 0, b = 0, inkW = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 0.3) continue;
    // over white
    const R = d[i] * a + 255 * (1 - a);
    const G = d[i + 1] * a + 255 * (1 - a);
    const B = d[i + 2] * a + 255 * (1 - a);
    // only the pixels that differ from white count as ink (a logo on its own white box is still measured by its ink)
    const L = lum(R, G, B);
    if (L > 0.97) continue;
    const wt = a * (1 - L);
    r += d[i] * wt;
    g += d[i + 1] * wt;
    b += d[i + 2] * wt;
    w += wt;
    inkW += a;
  }
  if (!w || inkW < 30) return null;
  const ink = [r / w, g / w, b / w];
  // the ink as seen over white, at its typical opacity
  let sumL = 0, sumW = 0, chroma = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 0.3) continue;
    const R = d[i] * a + 255 * (1 - a);
    const G = d[i + 1] * a + 255 * (1 - a);
    const B = d[i + 2] * a + 255 * (1 - a);
    const L = lum(R, G, B);
    if (L > 0.97) continue;
    const wt = a * (1 - L);
    sumL += L * wt;
    sumW += wt;
    // how far each ink pixel's hue sits from the average ink colour (a colourful logo has several colours)
    const n = Math.max(1, d[i] + d[i + 1] + d[i + 2]);
    const m = Math.max(1, ink[0] + ink[1] + ink[2]);
    chroma += wt * (Math.abs(d[i] / n - ink[0] / m) + Math.abs(d[i + 1] / n - ink[1] / m) + Math.abs(d[i + 2] / n - ink[2] / m));
  }
  const inkL = sumL / sumW;
  return { contrast: 1.05 / (inkL + 0.05), inkL, ink, spread: chroma / sumW, cover: inkW / (png.width * png.height) };
}

/** the logo's own colour, darkened to TARGET_LUM, as #RRGGBB */
function deepen([r, g, b]) {
  let k = 1;
  for (let i = 0; i < 40 && lum(r * k, g * k, b * k) > TARGET_LUM; i++) k *= 0.9;
  const h = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

const light = new Set(
  (fs.readFileSync(path.join(ROOT, 'components/BrandPlate.tsx'), 'utf8').match(/LIGHT_LOGOS = new Set\(\[([\s\S]*?)\]\)/)?.[1] || '')
    .match(/'([^']+)'/g)
    ?.map((s) => s.slice(1, -1)) || []
);

function scan(entries) {
  const out = {};
  const skipped = [];
  for (const [id, buf] of entries) {
    let m;
    try {
      m = measure(buf);
    } catch {
      continue;
    }
    const faint = m && (m.contrast < MIN_CONTRAST || (m.cover < THIN_COVER && m.contrast < THIN_CONTRAST));
    if (!faint || light.has(id)) continue;
    if (m.inkL > LIGHT_INK) {
      skipped.push(`${id} (white/cream ink: belongs in LIGHT_LOGOS)`);
      continue;
    }
    if (m.spread > 0.35) {
      skipped.push(`${id} (colourful, contrast ${m.contrast.toFixed(2)})`);
      continue;
    }
    out[id] = { tint: deepen(m.ink), contrast: m.contrast };
  }
  return { out, skipped };
}

const brandDir = path.join(ROOT, 'assets/brand-logos');
const brands = scan(
  fs.readdirSync(brandDir).filter((f) => f.endsWith('.png')).map((f) => [f.replace(/\.png$/, ''), fs.readFileSync(path.join(brandDir, f))])
);
const hotelSrc = fs.readFileSync(path.join(ROOT, 'lib/hotelLogos.ts'), 'utf8');
const hotels = scan(
  [...hotelSrc.matchAll(/'([^']+)':\s*\{\s*uri:\s*'data:image\/png;base64,([^']+)'/g)].map((m) => [m[1], Buffer.from(m[2], 'base64')])
);

const fmt = (o) =>
  Object.keys(o)
    .sort()
    .map((k) => `  '${k}': '${o[k].tint}', // contrast ${o[k].contrast.toFixed(2)}:1`)
    .join('\n');
const ts = `// Generated by scripts/find-faint-logos.js: do not edit by hand.
// Logos whose ink reads faint on the white logo plate (contrast against white under ${MIN_CONTRAST}:1, or under
// ${THIN_CONTRAST}:1 for fine-line logos covering under ${THIN_COVER * 100}% of their picture; measured from the bundled pictures), each with a deeper shade of its own colour to draw it in. White/cream logos are in LIGHT_LOGOS
// (components/BrandPlate.tsx) instead; colourful ones are left as they are.

/** hotel logos (lib/hotelLogos.ts), by property id */
export const FAINT_HOTEL_LOGO_TINT: Record<string, string> = {
${fmt(hotels.out)}
};

/** brand logos (assets/brand-logos), by brand slug */
export const FAINT_BRAND_LOGO_TINT: Record<string, string> = {
${fmt(brands.out)}
};
`;
fs.writeFileSync(path.join(ROOT, 'lib/faintLogos.ts'), ts);
console.log(`brands: ${Object.keys(brands.out).length} faint; hotels: ${Object.keys(hotels.out).length} faint`);
for (const s of [...brands.skipped, ...hotels.skipped]) console.log('skipped', s);
