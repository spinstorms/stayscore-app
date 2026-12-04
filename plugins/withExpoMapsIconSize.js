/**
 * expo-maps 58 draws every Apple Maps annotation icon in a fixed 50 x 50 pt box, which squashes our wide logo plates
 * (brand logo + StayOdds %). This patches its two SwiftUI map views, before the iOS build, to draw each icon at its own
 * size. The pod is built from source, so the patched files are what ships. Safe to run twice; logs if the code moved.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const FROM = '.frame(width: 50, height: 50)';
// N39: Apple's map logo and Legal link must stay visible (Apple Maps terms + HIG). Our glass sheets cover the bottom
// of the map, so we push the map's own safe area up by however tall the sheet is (the app writes it to UserDefaults).
const STYLE_FROM = '.mapStyle(properties.mapType.toMapStyle(properties))';
const STYLE_TO =
  STYLE_FROM +
  '\n      .safeAreaPadding(.bottom, CGFloat(UserDefaults.standard.double(forKey: "stayodds_map_bottom_inset"))) // StayOdds: legal inset';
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
        let src = fs.readFileSync(file, 'utf8');
        if (!src.includes('StayOdds: own size')) {
          if (src.includes(FROM)) {
            src = src.split(FROM).join(TO);
            console.log(`[withExpoMapsIconSize] ${f}: annotation icons drawn at their own size`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: icon frame not found, left as is`);
        }
        if (!src.includes('StayOdds: legal inset')) {
          if (src.includes(STYLE_FROM)) {
            src = src.replace(STYLE_FROM, STYLE_TO);
            console.log(`[withExpoMapsIconSize] ${f}: Apple logo + Legal kept above our sheets`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: mapStyle not found, legal inset not added`);
        }
        fs.writeFileSync(file, src);
      }
      return mod;
    },
  ]);
};
