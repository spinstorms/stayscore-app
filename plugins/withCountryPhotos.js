// The landmark photo of every country (assets/country-photos-native) built into the phone app itself, on iPhone and
// Android (Oliver 25 Dec: pictures belong in the app from the store, not in an over-the-air update). They are native
// resources, so they don't count towards Expo's 1,000 picture limit for updates. The phone app only: the widgets and
// watches have their own small set. lib/countryPhotos.ts reads them.
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const photos = (root) => {
  const dir = path.join(root, 'assets', 'country-photos-native');
  return fs.readdirSync(dir).filter((f) => /^country_[a-z]{2}\.jpg$/.test(f)).map((f) => path.join(dir, f));
};

module.exports = function withCountryPhotos(config) {
  config = withDangerousMod(config, ['android', (mod) => {
    const dest = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'assets', 'country-photos');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    for (const f of photos(mod.modRequest.projectRoot)) fs.copyFileSync(f, path.join(dest, path.basename(f)));
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    const root = mod.modRequest.platformProjectRoot;
    const name = mod.modRequest.projectName;
    const dest = path.join(root, name, 'CountryPhotos');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    const target = IOSConfig.Target.findFirstNativeTarget(mod.modResults)[0];
    IOSConfig.XcodeUtils.ensureGroupRecursively(mod.modResults, `${name}/CountryPhotos`);
    for (const f of photos(mod.modRequest.projectRoot)) {
      const base = path.basename(f);
      fs.copyFileSync(f, path.join(dest, base));
      const rel = `${name}/CountryPhotos/${base}`;
      if (mod.modResults.hasFile(rel) || mod.modResults.hasFile(base)) continue;
      IOSConfig.XcodeUtils.addResourceFileToGroup({ filepath: rel, groupName: `${name}/CountryPhotos`, project: mod.modResults, isBuildFile: true, targetUuid: target });
    }
    return mod;
  });
};
