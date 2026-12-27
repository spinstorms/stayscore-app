// 1,000 hotel photos built into the phone app itself (Oliver, 27 Dec 2026): each hotel's own photo shows at once and with no
// internet. Native resources, so they don't count towards Expo's 1,000 picture limit for updates. One folder on each
// side, not 1,000 lines in the Xcode project. scripts/hotel-photos-native.py makes them, lib/hotelPhotos.ts reads them.
const fs = require('fs');
const path = require('path');
const PbxFile = require('xcode/lib/pbxFile');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const copy = (root, dest) => {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'assets', 'hotel-photos-native'), dest, { recursive: true, filter: (f) => !path.basename(f).startsWith('.') });
};

module.exports = function withHotelPhotos(config) {
  config = withDangerousMod(config, ['android', (mod) => {
    copy(mod.modRequest.projectRoot, path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'assets', 'hotel-photos'));
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const name = mod.modRequest.projectName;
    copy(mod.modRequest.projectRoot, path.join(mod.modRequest.platformProjectRoot, name, 'HotelPhotos'));
    const rel = `${name}/HotelPhotos`;
    const there = Object.values(project.pbxFileReferenceSection()).some((r) => r && typeof r === 'object' && String(r.path).replace(/"/g, '') === rel);
    if (there) return mod;
    const file = new PbxFile(rel, { lastKnownFileType: 'folder' });
    file.uuid = project.generateUuid();
    file.fileRef = project.generateUuid();
    file.group = 'Resources';
    file.target = IOSConfig.Target.findFirstNativeTarget(project)[0];
    project.addToPbxFileReferenceSection(file);
    project.addToPbxBuildFileSection(file);
    project.addToPbxResourcesBuildPhase(file);
    project.addToPbxGroup(file, project.getFirstProject().firstProject.mainGroup);
    return mod;
  });
};
