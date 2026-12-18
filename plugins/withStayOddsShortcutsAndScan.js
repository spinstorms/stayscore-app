/**
 * Build 1.3.4 native settings for three features:
 *  A. Look around (modules/stayodds-lookaround): nothing to set. Apple Look Around is part of MapKit (no key, no
 *     permission); Android opens Google Street View with a plain link.
 *  B. Home Screen quick actions (press and hold the icon): iOS UIApplicationShortcutItems in Info.plist (handled by
 *     modules/stayodds-quick-actions), Android static shortcuts (res/xml/stayodds_shortcuts.xml + meta-data on
 *     MainActivity), each opening a stayodds:// link that expo-router follows.
 *  C. Scan a printed confirmation (modules/stayodds-booking-import): iOS NSCameraUsageDescription for VisionKit's
 *     scanner. Android needs no permission: Google's document scanner runs inside Play services; its Gradle
 *     dependency is in the module's own build.gradle.
 * Safe to run twice.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withInfoPlist, withStringsXml } = require('@expo/config-plugins');

const CAMERA_TEXT =
  "StayOdds uses the camera to read a printed booking confirmation or the flight timer on the plane's screen, so your trip and landing time stay right. The picture is read on your phone and never uploaded.";

// type suffix -> JS route in lib/quickActions.ts; Android link path
const ACTIONS = [
  { id: 'trip', title: 'My trip', subtitle: 'Your plans and flights', sf: 'suitcase.fill', link: 'stayodds://my-trips', icon: 'trip' },
  { id: 'around', title: 'Around me', subtitle: 'Top-scoring hotels near you', sf: 'location.fill', link: 'stayodds://map?near=1', icon: 'around' },
  { id: 'search', title: 'Search hotels', subtitle: undefined, sf: 'magnifyingglass', link: 'stayodds://explore', icon: 'search' },
  { id: 'scout', title: 'Rate Scout', subtitle: 'The best price on your dates', sf: 'tag.fill', link: 'stayodds://?qa=rate-scout', icon: 'scout' },
];

// Material icon paths (24 x 24), white on a StayOdds orange circle
const GLYPHS = {
  trip: 'M20,6h-4V4c0,-1.11 -0.89,-2 -2,-2h-4c-1.11,0 -2,0.89 -2,2v2H4c-1.11,0 -1.99,0.89 -1.99,2L2,19c0,1.11 0.89,2 2,2h16c1.11,0 2,-0.89 2,-2V8c0,-1.11 -0.89,-2 -2,-2zM14,6h-4V4h4v2z',
  around: 'M21,3L3,10.53v0.98l6.84,2.65L12.48,21h0.98L21,3z',
  search:
    'M15.5,14h-0.79l-0.28,-0.27C15.41,12.59 16,11.11 16,9.5 16,5.91 13.09,3 9.5,3S3,5.91 3,9.5 5.91,16 9.5,16c1.61,0 3.09,-0.59 4.23,-1.57l0.27,0.28v0.79l5,4.99L20.49,19l-4.99,-5zM9.5,14C7.01,14 5,11.99 5,9.5S7.01,5 9.5,5 14,7.01 14,9.5 11.99,14 9.5,14z',
  scout:
    'M21.41,11.58l-9,-9C12.05,2.22 11.55,2 11,2H4c-1.1,0 -2,0.9 -2,2v7c0,0.55 0.22,1.05 0.59,1.42l9,9c0.36,0.36 0.86,0.58 1.41,0.58 0.55,0 1.05,-0.22 1.41,-0.59l7,-7c0.37,-0.36 0.59,-0.86 0.59,-1.41 0,-0.55 -0.23,-1.06 -0.59,-1.42zM5.5,7C4.67,7 4,6.33 4,5.5S4.67,4 5.5,4 7,4.67 7,5.5 6.33,7 5.5,7z',
};

function withIosShortcutsAndCamera(config) {
  return withInfoPlist(config, (mod) => {
    const plist = mod.modResults;
    if (!plist.NSCameraUsageDescription) plist.NSCameraUsageDescription = CAMERA_TEXT;
    plist.UIApplicationShortcutItems = ACTIONS.map((a) => {
      const item = {
        UIApplicationShortcutItemType: `com.stayodds.app.qa.${a.id}`,
        UIApplicationShortcutItemTitle: a.title,
        UIApplicationShortcutItemIconSymbolName: a.sf,
      };
      if (a.subtitle) item.UIApplicationShortcutItemSubtitle = a.subtitle;
      return item;
    });
    return mod;
  });
}

function withAndroidShortcutStrings(config) {
  return withStringsXml(config, (mod) => {
    const strings = (mod.modResults.resources.string = mod.modResults.resources.string || []);
    const set = (name, value) => {
      const existing = strings.find((s) => s?.$?.name === name);
      if (existing) existing._ = value;
      else strings.push({ $: { name, translatable: 'false' }, _: value });
    };
    for (const a of ACTIONS) {
      set(`stayodds_shortcut_${a.id}_short`, a.title);
      set(`stayodds_shortcut_${a.id}_long`, a.subtitle ? `${a.title}: ${a.subtitle}` : a.title);
    }
    return mod;
  });
}

function withAndroidShortcutFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const pkg = config.android?.package || 'com.stayodds.app';
      const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const xmlDir = path.join(res, 'xml');
      const drawDir = path.join(res, 'drawable');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.mkdirSync(drawDir, { recursive: true });

      for (const a of ACTIONS) {
        const icon = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="48dp"
    android:height="48dp"
    android:viewportWidth="48"
    android:viewportHeight="48">
  <path android:fillColor="#E8501A" android:pathData="M24,0a24,24 0,1 1,0 48a24,24 0,1 1,0 -48z" />
  <group android:translateX="12" android:translateY="12">
    <path android:fillColor="#FFFFFF" android:pathData="${GLYPHS[a.icon]}" />
  </group>
</vector>
`;
        fs.writeFileSync(path.join(drawDir, `ic_stayodds_shortcut_${a.id}.xml`), icon);
      }

      const items = ACTIONS.map(
        (a) => `  <shortcut
      android:shortcutId="${a.id}"
      android:enabled="true"
      android:icon="@drawable/ic_stayodds_shortcut_${a.id}"
      android:shortcutShortLabel="@string/stayodds_shortcut_${a.id}_short"
      android:shortcutLongLabel="@string/stayodds_shortcut_${a.id}_long">
    <intent
        android:action="android.intent.action.VIEW"
        android:data="${a.link.replace(/&/g, '&amp;')}"
        android:targetPackage="${pkg}"
        android:targetClass="${pkg}.MainActivity" />
  </shortcut>`
      ).join('\n');
      fs.writeFileSync(
        path.join(xmlDir, 'stayodds_shortcuts.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- Home Screen shortcuts (press and hold the StayOdds icon). Written by plugins/withStayOddsShortcutsAndScan.js -->
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${items}
</shortcuts>
`
      );
      return mod;
    },
  ]);
}

function withAndroidShortcutManifest(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    const main = (app?.activity || []).find((a) => a?.$?.['android:name'] === '.MainActivity');
    if (!main) {
      console.warn('[withStayOddsShortcutsAndScan] MainActivity not found, shortcuts not added');
      return mod;
    }
    main['meta-data'] = (main['meta-data'] || []).filter((m) => m?.$?.['android:name'] !== 'android.app.shortcuts');
    main['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/stayodds_shortcuts' } });
    return mod;
  });
}

module.exports = function withStayOddsShortcutsAndScan(config) {
  config = withIosShortcutsAndCamera(config);
  config = withAndroidShortcutStrings(config);
  config = withAndroidShortcutFiles(config);
  config = withAndroidShortcutManifest(config);
  return config;
};
