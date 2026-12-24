/**
 * StayOdds for Wear OS (Oliver 17 Dec 2026): adds the watch app in targets/wear as the `:wear` Gradle module of the
 * generated Android project. The phone app itself is unchanged by this plugin; it sends its snapshot to the watch from
 * modules/stayodds-widget-bridge (Wearable Data Layer). The watch app is built with `./gradlew :wear:bundleRelease`
 * (scripts/build-wear.sh) and goes to Play's Wear OS track; the phone's own build ignores it.
 * Safe to run twice.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withSettingsGradle, withProjectBuildGradle } = require('@expo/config-plugins');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (e.name === 'build') continue;
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

module.exports = function withWearOs(config) {
  config = withSettingsGradle(config, (mod) => {
    if (!mod.modResults.contents.includes("include ':wear'")) mod.modResults.contents += "\ninclude ':wear'\n";
    return mod;
  });
  config = withProjectBuildGradle(config, (mod) => {
    const c = mod.modResults.contents;
    if (!c.includes('compose-compiler-gradle-plugin')) {
      mod.modResults.contents = c.replace(
        /classpath\(kotlinVersion \? "org\.jetbrains\.kotlin:kotlin-gradle-plugin:\$kotlinVersion" : 'org\.jetbrains\.kotlin:kotlin-gradle-plugin'\)/,
        (m) => `${m}\n    // StayOdds for Wear OS: Compose compiler, same version as Kotlin\n    classpath(kotlinVersion ? "org.jetbrains.kotlin:compose-compiler-gradle-plugin:$kotlinVersion" : 'org.jetbrains.kotlin:compose-compiler-gradle-plugin')`
      );
    }
    return mod;
  });
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const root = mod.modRequest.projectRoot;
      copyDir(path.join(root, 'targets', 'wear'), path.join(mod.modRequest.platformProjectRoot, 'wear'));
      // WO-P5: the phone app names itself, so the watch can tell when StayOdds is missing on the phone and offer to install it
      const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'values'), { recursive: true });
      fs.mkdirSync(path.join(res, 'raw'), { recursive: true });
      fs.writeFileSync(path.join(res, 'values', 'wear.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@array/android_wear_capabilities">\n    <string-array name="android_wear_capabilities">\n        <item>stayodds_phone_app</item>\n    </string-array>\n</resources>\n');
      fs.writeFileSync(path.join(res, 'raw', 'wear_keep.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@array/android_wear_capabilities" />\n');
      return mod;
    },
  ]);
  return config;
};
