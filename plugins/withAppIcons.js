// The icons people can swap between in Settings (Oliver 25 Dec 2026, as in PostRelay). Pictures: assets/app-icons, made by
// scripts/make-app-icons.py. iPhone: extra app icon sets in the app's own asset catalog. Android: one launcher entry
// (activity-alias) per icon, one switched on at a time (modules/stayodds-app-icon).
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const ICONS = ['midnight', 'passport', 'coralplane', 'original', 'sunset', 'morning', 'bluesky', 'black', 'night', 'runway', 'sunsetflight', 'nightflight', 'dayflight', 'fuji', 'maldives', 'bali', 'bangkok', 'borabora', 'iceland', 'london', 'newyork'];
const pictures = (root) => path.join(root, 'assets', 'app-icons');

function withIphone(config) {
  config = withDangerousMod(config, ['ios', (mod) => {
    const cat = path.join(mod.modRequest.platformProjectRoot, mod.modRequest.projectName, 'Images.xcassets');
    for (const id of ICONS) {
      const set = path.join(cat, `AppIcon-${id}.appiconset`);
      fs.mkdirSync(set, { recursive: true });
      fs.copyFileSync(path.join(pictures(mod.modRequest.projectRoot), `${id}.png`), path.join(set, `${id}.png`));
      const images = [{ filename: `${id}.png`, idiom: 'universal', platform: 'ios', size: '1024x1024' }];
      // an icon with its own dark mode picture (<id>-dark.png)
      const dark = path.join(pictures(mod.modRequest.projectRoot), `${id}-dark.png`);
      if (fs.existsSync(dark)) {
        fs.copyFileSync(dark, path.join(set, `${id}-dark.png`));
        images.push({ appearances: [{ appearance: 'luminosity', value: 'dark' }], filename: `${id}-dark.png`, idiom: 'universal', platform: 'ios', size: '1024x1024' });
      }
      fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images, info: { author: 'expo', version: 1 } }, null, 2));
    }
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    const all = mod.modResults.pbxXCBuildConfigurationSection();
    let n = 0;
    for (const k of Object.keys(all)) {
      const s = all[k]?.buildSettings;
      // the phone app only: its widgets, watch app and Clip keep their one icon
      if (!s || String(s.PRODUCT_BUNDLE_IDENTIFIER || '').replace(/"/g, '') !== mod.ios.bundleIdentifier) continue;
      s.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${ICONS.map((id) => `AppIcon-${id}`).join(' ')}"`;
      n += 1;
    }
    if (!n) throw new Error('withAppIcons: the app target was not found');
    return mod;
  });
}

function withAndroid(config) {
  config = withDangerousMod(config, ['android', (mod) => {
    const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
    const put = (dir) => (fs.mkdirSync(path.join(res, dir), { recursive: true }), path.join(res, dir));
    for (const id of ICONS) {
      for (const layer of ['bg', 'fg']) fs.copyFileSync(path.join(pictures(mod.modRequest.projectRoot), `${id}-${layer}.png`), path.join(put('mipmap-xxxhdpi'), `icon_${id}_${layer}.png`));
      fs.writeFileSync(path.join(put('mipmap-anydpi-v26'), `icon_${id}.xml`), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@mipmap/icon_${id}_bg" />
  <foreground android:drawable="@mipmap/icon_${id}_fg" />
  <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`);
    }
    return mod;
  }]);
  return withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    const isLauncher = (f) => f.category?.some((c) => c.$['android:name'] === 'android.intent.category.LAUNCHER');
    main['intent-filter'] = (main['intent-filter'] ?? []).filter((f) => !isLauncher(f));
    // press-and-hold shortcuts only show on the entry that carries them
    const shortcuts = (main['meta-data'] ?? []).filter((m) => m.$['android:name'] === 'android.app.shortcuts');
    const entry = (id, icon, on) => ({
      $: {
        'android:name': `com.stayodds.app.Icon_${id}`, 'android:targetActivity': '.MainActivity', 'android:enabled': String(on), 'android:exported': 'true',
        'android:label': '@string/app_name', 'android:icon': icon, 'android:roundIcon': icon,
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }],
      ...(shortcuts.length ? { 'meta-data': JSON.parse(JSON.stringify(shortcuts)) } : {}),
    });
    app['activity-alias'] = [
      ...(app['activity-alias'] ?? []).filter((a) => !a.$['android:name'].includes('.Icon_')),
      entry('classic', '@mipmap/ic_launcher', true),
      ...ICONS.map((id) => entry(id, `@mipmap/icon_${id}`, false)),
    ];
    return mod;
  });
}

module.exports = (config) => withAndroid(withIphone(config));
