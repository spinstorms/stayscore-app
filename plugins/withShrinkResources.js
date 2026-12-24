// Google Play recommendation on 1.6.9 (24 Dec 2026): "Resource shrinking isn't enabled". This turns it on for release
// builds. The widgets, notifications and flight cards find their pictures BY NAME at run time (getIdentifier), which
// the shrinker cannot see, so every such family is listed in a keep file; without it the brand, airline and region
// pictures would be stripped and the widgets would show blanks. (Pictures the app itself loads are already kept by
// the raw/keep.xml that the bundle step writes.)
const { withGradleProperties, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KEEP = ['logo_*', 'airline_*', 'region_*', 'stayodds_*', 'widget_*', 'notification_*', 'ic_*', 'splashscreen_*', 'assets_*']
  .flatMap((n) => [`@drawable/${n}`, `@mipmap/${n}`, `@raw/${n}`, `@layout/${n}`, `@xml/${n}`, `@color/${n}`])
  .join(',');

module.exports = function withShrinkResources(config) {
  config = withGradleProperties(config, (c) => {
    const key = 'android.enableShrinkResourcesInReleaseBuilds';
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === key));
    c.modResults.push({ type: 'property', key, value: 'true' });
    return c;
  });
  return withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/raw');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'stayodds_keep.xml'),
        `<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:shrinkMode="safe" tools:keep="${KEEP}" />\n`,
      );
      return c;
    },
  ]);
};
