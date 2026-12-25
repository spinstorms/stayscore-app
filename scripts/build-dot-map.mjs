// The dotted world behind the longest-flight card (assets/flights/dot-map.png): one dot every 1.5 degrees of land,
// from lib/countryShapes.ts (Natural Earth, public domain). Run: node --experimental-strip-types scripts/build-dot-map.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const { COUNTRY_SHAPES } = await import('../lib/countryShapes.ts');
const { makeCountryAt } = await import('../lib/countryAt.ts');
const at = makeCountryAt(COUNTRY_SHAPES);
const W = 2880, H = 1440, STEP = 1.5, P = W / (360 / STEP), R = P * 0.33;
const px = Buffer.alloc((W * 2 + 1) * H); // grey + alpha
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * (W * 2 + 1) + 1 + x * 2] = 255;
let n = 0;
for (let j = 0; j < H / P; j++) for (let i = 0; i < W / P; i++) {
  const lat = 90 - (j + 0.5) * STEP, lng = -180 + (i + 0.5) * STEP;
  if (lat < -60 || !at(lat, lng)) continue;
  n++;
  const cx = (i + 0.5) * P, cy = (j + 0.5) * P;
  for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) {
    const a = Math.max(0, Math.min(1, R + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)));
    if (a > 0 && x >= 0 && y >= 0 && x < W && y < H) px[y * (W * 2 + 1) + 2 + x * 2] = Math.round(a * 255);
  }
}
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
const h = Buffer.alloc(13); h.writeUInt32BE(W); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 4;
writeFileSync(new URL('../assets/flights/dot-map.png', import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(px, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log(n, 'dots');
