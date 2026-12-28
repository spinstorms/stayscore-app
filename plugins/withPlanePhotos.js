// The photos of planes in their airlines' colours, built into the phone app itself (N252): the flight card has them the
// first time, with no internet. Native resources, so they don't count towards Expo's 1,000 picture limit for updates. One
// folder on each side, like withHotelPhotos. The files are the website's own (assets/planes), lib/planePhotos.ts reads them.
const fs = require('fs');
const path = require('path');
const PbxFile = require('xcode/lib/pbxFile');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const copy = (root, folder, dest) => {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(root, folder), dest, { recursive: true, filter: (f) => !path.basename(f).startsWith('.') });
};

module.exports = function withPlanePhotos(config, { folder = 'assets/plane-photos-native' } = {}) {
  config = withDangerousMod(config, ['android', (mod) => {
    copy(mod.modRequest.projectRoot, folder, path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'assets', 'plane-photos'));
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const name = mod.modRequest.projectName;
    copy(mod.modRequest.projectRoot, folder, path.join(mod.modRequest.platformProjectRoot, name, 'PlanePhotos'));
    const rel = `${name}/PlanePhotos`;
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
