/**
 * expo-maps 58 draws every Apple Maps annotation icon in a fixed 50 x 50 pt box, which squashes our wide logo plates
 * (brand logo + StayOdds %). This patches its two SwiftUI map views, before the iOS build, to draw each icon at its own
 * size. The pod is built from source, so the patched files are what ships. Safe to run twice; logs if the code moved.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const FROM = '.frame(width: 50, height: 50)';
const TO =
  '.frame(width: icon.ref.size.width * icon.ref.scale / UIScreen.main.scale, height: icon.ref.size.height * icon.ref.scale / UIScreen.main.scale) // StayOdds: own size';

module.exports = function withExpoMapsIconSize(config) {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      let dir;
      try {
        dir = path.dirname(require.resolve('expo-maps/package.json', { paths: [mod.modRequest.projectRoot] }));
      } catch {
        console.warn('[withExpoMapsIconSize] expo-maps not found');
        return mod;
      }
      for (const f of ['AppleMapsViewiOS18.swift', 'AppleMapsViewiOS17.swift']) {
        const file = path.join(dir, 'ios', f);
        if (!fs.existsSync(file)) continue;
        const src = fs.readFileSync(file, 'utf8');
        if (src.includes('StayOdds: own size')) continue;
        if (!src.includes(FROM)) {
          console.warn(`[withExpoMapsIconSize] ${f}: icon frame not found, left as is`);
          continue;
        }
        fs.writeFileSync(file, src.split(FROM).join(TO));
        console.log(`[withExpoMapsIconSize] ${f}: annotation icons drawn at their own size`);
      }
      return mod;
    },
  ]);
};
