/**
 * TestFlight crashes 1.2.0 (29), 1.3.0 (39) on 8 and 9 Dec: expo-image aborts in ImageView.applyContentPosition
 * when a photo finishes loading into a view that is 0 wide/tall or not laid out yet: the position it works out is
 * not a number and Core Animation throws (CALayer position contains NaN). Our SafeImage wrapper avoids most of
 * these from JavaScript, but a view can collapse at the very moment a cached photo arrives, before JS hears about it.
 * This patches expo-image itself before the iOS build: skip positioning until the sizes are real numbers (the next
 * layout pass positions it). expo-image is built from source (package.json expo.autolinking.ios.buildFromSource),
 * so the patched file is what ships. Safe to run twice; warns if the code moved.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const FROM = `  private func applyContentPosition(contentSize: CGSize, containerSize: CGSize) {
    let offset = contentPosition.offset(contentSize: contentSize, containerSize: containerSize)`;
const TO = `  private func applyContentPosition(contentSize: CGSize, containerSize: CGSize) {
    // StayOdds: no NaN positions (crash 1.3.0 (39))
    guard contentSize.width.isFinite, contentSize.height.isFinite, containerSize.width.isFinite, containerSize.height.isFinite,
          contentSize.width > 0, contentSize.height > 0, containerSize.width > 0, containerSize.height > 0 else { return }
    let offset = contentPosition.offset(contentSize: contentSize, containerSize: containerSize)
    guard offset.x.isFinite, offset.y.isFinite else { return }`;

module.exports = function withExpoImageSafeLayout(config) {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      let dir;
      try {
        dir = path.dirname(require.resolve('expo-image/package.json', { paths: [mod.modRequest.projectRoot] }));
      } catch {
        console.warn('[withExpoImageSafeLayout] expo-image not found');
        return mod;
      }
      const file = path.join(dir, 'ios', 'ImageView.swift');
      if (!fs.existsSync(file)) {
        console.warn('[withExpoImageSafeLayout] ImageView.swift not found');
        return mod;
      }
      let src = fs.readFileSync(file, 'utf8');
      if (src.includes('StayOdds: no NaN positions')) return mod;
      if (!src.includes(FROM)) {
        console.warn('[withExpoImageSafeLayout] applyContentPosition changed upstream, NOT patched (check the crash fix)');
        return mod;
      }
      fs.writeFileSync(file, src.replace(FROM, TO));
      console.log('[withExpoImageSafeLayout] ImageView.applyContentPosition guarded against NaN / zero sizes');
      return mod;
    },
  ]);
};
