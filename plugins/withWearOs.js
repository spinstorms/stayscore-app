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
      return mod;
    },
  ]);
  return config;
};
