const fs = require('fs');
const path = require('path');
const {
  IOSConfig,
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withXcodeProject,
} = require('@expo/config-plugins');

const APP_GROUP_ID = 'group.com.stayodds.app';
const WIDGET_BUNDLE_ID = 'com.stayodds.app.widgets';
const WATCH_BUNDLE_ID = 'com.stayodds.app.watchkitapp';
const WATCH_WIDGETS_BUNDLE_ID = 'com.stayodds.app.watchkitapp.widgets';
const SHARE_BUNDLE_ID = 'com.stayodds.app.share';
// N150 (Oliver 16 Dec): StayOdds in the Messages app drawer, a group-chat hotel vote (targets/messages)
const MESSAGES_BUNDLE_ID = 'com.stayodds.app.messages';
// App Clip (app 1.3.5): opens from stayodds.com hotel links, QR codes and NFC tags. Registered by Oliver with the
// parent com.stayodds.app; its entitlements are in targets/clip/StayOddsClip.entitlements and app.json appExtensions.
const CLIP_BUNDLE_ID = 'com.stayodds.app.Clip';
// Watch face complications need their own App Store provisioning profile on EAS before they can be built.
// Turn on once the profile for com.stayodds.app.watchkitapp.widgets is uploaded (and re-add it to app.json appExtensions).
const INCLUDE_WATCH_COMPLICATIONS = true;

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function withStayOddsIosEntitlements(config) {
  return withEntitlementsPlist(config, (mod) => {
    const groups = new Set(mod.modResults['com.apple.security.application-groups'] || []);
    groups.add(APP_GROUP_ID);
    mod.modResults['com.apple.security.application-groups'] = Array.from(groups);
    return mod;
  });
}

const WIDGET_ARTWORK_FILES = [
  // the bare key mark (no app-icon square) for the Live Activity Lock Screen card: Apple HIG logo rule
  { src: ['assets', 'images', 'stayodds-key.png'], dest: 'stayodds-key.png' },
  { src: ['assets', 'images', 'stayodds-logo-white.png'], dest: 'stayodds-logo-white.png' },
  { src: ['assets', 'images', 'stayodds-logo.png'], dest: 'stayodds-logo.png' },
  { src: ['targets', 'artwork', 'widget_maldives.jpg'], dest: 'widget_maldives.jpg' },
  { src: ['targets', 'artwork', 'widget_bora_bora.jpg'], dest: 'widget_bora_bora.jpg' },
  { src: ['targets', 'artwork', 'widget_bali.jpg'], dest: 'widget_bali.jpg' },
  { src: ['targets', 'artwork', 'widget_seychelles.jpg'], dest: 'widget_seychelles.jpg' },
];

// Brand logos for the widgets (same files the app shows), named logo_<slug>.png to match lib/widgetSync.ts
const BRAND_LOGO_DIR = path.join(__dirname, '..', 'assets', 'brand-logos');
const BRAND_LOGO_FILES = fs.existsSync(BRAND_LOGO_DIR)
  ? fs
      .readdirSync(BRAND_LOGO_DIR)
      .filter((f) => f.toLowerCase().endsWith('.png'))
      .map((f) => ({
        src: ['assets', 'brand-logos', f],
        dest: `logo_${f.replace(/\.png$/i, '').replace(/-/g, '_')}.png`,
      }))
  : [];
WIDGET_ARTWORK_FILES.push(...BRAND_LOGO_FILES);

// N66 (next build): each hotel's own logo (independents and one-off hotels, the same checked files the app and
// stayodds.com show), named logo_h_<id with - as _>.png, for the widgets, CarPlay, Live Activities, Watch and Android.
// lib/widgetSync.ts widgetLogoKey() sends these keys only when the bridge says hotelLogosV1, so older builds keep
// the brand logo.
const HOTEL_LOGO_DIR = path.join(__dirname, '..', 'assets', 'hotel-logos');
const HOTEL_LOGO_FILES = fs.existsSync(HOTEL_LOGO_DIR)
  ? fs
      .readdirSync(HOTEL_LOGO_DIR)
      .filter((f) => /^[a-z0-9-]+\.png$/.test(f))
      .map((f) => ({
        // the sharp 720x240 copy (assets/hotel-logos-hd, from the site's hires_hotel_logos.py) when there is one
        src: fs.existsSync(path.join(__dirname, '..', 'assets', 'hotel-logos-hd', f))
          ? ['assets', 'hotel-logos-hd', f]
          : ['assets', 'hotel-logos', f],
        dest: `logo_h_${f.replace(/\.png$/i, '').replace(/-/g, '_')}.png`,
      }))
  : [];
WIDGET_ARTWORK_FILES.push(...HOTEL_LOGO_FILES);

// Airline logos (airline_<iata>.png) and aircraft maker logos (aircraft_boeing.png …), sized for widgets.
// The same files go into the iOS widgets (home screen, Lock Screen, StandBy, CarPlay, Live Activity),
// the Watch app, the Watch complications and Android res/drawable, so a flight shows its logos everywhere.
const FLIGHT_LOGO_DIR = path.join(__dirname, '..', 'assets', 'flight-logos');
const FLIGHT_LOGO_FILES = fs.existsSync(FLIGHT_LOGO_DIR)
  ? fs
      .readdirSync(FLIGHT_LOGO_DIR)
      .filter((f) => /^(airline|aircraft)_[a-z0-9_]+\.png$/.test(f))
      .map((f) => ({ src: ['assets', 'flight-logos', f], dest: f }))
  : [];
WIDGET_ARTWORK_FILES.push(...FLIGHT_LOGO_FILES);

// Destination photos (75 countries and regions, Wikimedia Commons, credited in the app), region_<key>.jpg 640 px:
// every widget, Live Activity, the Watch app and its complications, and Android widgets show the destination's own
// picture when there is no hotel photo, never a stand-in from somewhere else.
const REGION_PHOTO_DIR = path.join(__dirname, '..', 'assets', 'region-photos-native');
const REGION_PHOTO_FILES = fs.existsSync(REGION_PHOTO_DIR)
  ? fs
      .readdirSync(REGION_PHOTO_DIR)
      .filter((f) => /^region_[a-z0-9_]+\.jpg$/.test(f))
      .map((f) => ({ src: ['assets', 'region-photos-native', f], dest: f }))
  : [];
WIDGET_ARTWORK_FILES.push(...REGION_PHOTO_FILES);

// N150: the iMessage app's resources: brand logos (logo_<slug>.png) and the brand-name -> logo map it matches hotel
// names against (the catalogue it searches has no brand field)
const MESSAGES_ARTWORK_FILES = [
  ...BRAND_LOGO_FILES,
  ...(fs.existsSync(path.join(BRAND_LOGO_DIR, 'map.json')) ? [{ src: ['assets', 'brand-logos', 'map.json'], dest: 'brand-map.json' }] : []),
];

const WATCH_ARTWORK_FILES = [
  { src: ['assets', 'images', 'stayodds-logo-white.png'], dest: 'stayodds-logo-white.png' },
  { src: ['targets', 'artwork', 'widget_maldives.jpg'], dest: 'widget_maldives.jpg' },
  { src: ['targets', 'artwork', 'widget_bali.jpg'], dest: 'widget_bali.jpg' },
  { src: ['targets', 'artwork', 'widget_bora_bora.jpg'], dest: 'widget_bora_bora.jpg' },
  { src: ['targets', 'artwork', 'widget_seychelles.jpg'], dest: 'widget_seychelles.jpg' },
  ...FLIGHT_LOGO_FILES,
  ...REGION_PHOTO_FILES,
  ...BRAND_LOGO_FILES,
  ...HOTEL_LOGO_FILES,
];

// Watch complications: destination photos (plus the four older ones for Bali and Bora Bora, which have no region_
// photo yet), airline and aircraft logos, and hotel brand logos for the Hotel score face
const WATCH_COMPLICATION_FILES = [
  ...WATCH_ARTWORK_FILES.filter((f) => f.dest.startsWith('widget_')),
  ...FLIGHT_LOGO_FILES,
  ...REGION_PHOTO_FILES,
  ...BRAND_LOGO_FILES,
  ...HOTEL_LOGO_FILES,
];

function withStayOddsIosFiles(config) {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      const projectRoot = mod.modRequest.projectRoot;
      const iosRoot = mod.modRequest.platformProjectRoot;

      // 0. Siri / Shortcuts phrases must live in the app target itself (iOS only reads App Intents from there)
      const intentsSrc = path.join(projectRoot, 'targets', 'app', 'StayOddsAppIntents.swift');
      if (fs.existsSync(intentsSrc)) {
        const appDir = path.join(iosRoot, mod.modRequest.projectName || 'StayOdds');
        fs.mkdirSync(appDir, { recursive: true });
        fs.copyFileSync(intentsSrc, path.join(appDir, 'StayOddsAppIntents.swift'));
      }

      // 0b. N163 iOS 27.3 app skills: Skills.skillsbundle (one SKILL.md per skill) goes in the app target's Copy Bundle
      // Resources, where Xcode compiles it into the App Intents metadata. Copied fresh so a removed skill goes too.
      const skillsSrc = path.join(projectRoot, 'targets', 'app', 'Skills.skillsbundle');
      if (fs.existsSync(skillsSrc)) {
        const appDir = path.join(iosRoot, mod.modRequest.projectName || 'StayOdds');
        const skillsDest = path.join(appDir, 'Skills.skillsbundle');
        fs.rmSync(skillsDest, { recursive: true, force: true });
        copyDirRecursive(skillsSrc, skillsDest);
      }

      // 1. Copy iOS WidgetKit extension sources + logos + resort artwork
      const widgetsSrc = path.join(projectRoot, 'targets', 'widgets');
      const widgetsDest = path.join(iosRoot, 'StayOddsWidgets');
      copyDirRecursive(widgetsSrc, widgetsDest);
      for (const f of WIDGET_ARTWORK_FILES) {
        const from = path.join(projectRoot, ...f.src);
        if (fs.existsSync(from)) {
          fs.copyFileSync(from, path.join(widgetsDest, f.dest));
        }
      }

      // 2. Copy watchOS companion app sources + shared StayOddsSnapshot.swift + artwork
      const watchSrc = path.join(projectRoot, 'targets', 'watch');
      const watchDest = path.join(iosRoot, 'StayOddsWatch');
      copyDirRecursive(watchSrc, watchDest);
      const sharedSnap = path.join(widgetsSrc, 'StayOddsSnapshot.swift');
      if (fs.existsSync(sharedSnap)) {
        fs.copyFileSync(sharedSnap, path.join(watchDest, 'StayOddsSnapshot.swift'));
      }
      for (const f of WATCH_ARTWORK_FILES) {
        const from = path.join(projectRoot, ...f.src);
        if (fs.existsSync(from)) {
          fs.copyFileSync(from, path.join(watchDest, f.dest));
        }
      }

      // 2b. Watch face complications (watchOS WidgetKit extension embedded in the Watch app)
      const watchWidgetsSrc = path.join(projectRoot, 'targets', 'watch-widgets');
      const watchWidgetsDest = path.join(iosRoot, 'StayOddsWatchWidgets');
      copyDirRecursive(watchWidgetsSrc, watchWidgetsDest);
      if (fs.existsSync(sharedSnap)) {
        fs.copyFileSync(sharedSnap, path.join(watchWidgetsDest, 'StayOddsSnapshot.swift'));
      }
      for (const f of WATCH_COMPLICATION_FILES) {
        fs.copyFileSync(path.join(projectRoot, ...f.src), path.join(watchWidgetsDest, f.dest));
      }

      // 2c. Share extension (Share › StayOdds)
      copyDirRecursive(path.join(projectRoot, 'targets', 'share'), path.join(iosRoot, 'StayOddsShare'));

      // 2c+. N150 iMessage app (hotel vote): sources, the shared StayOddsSnapshot.swift (shortlist, trips, cached
      // photos), its asset catalog (iMessage App Icon, StayOdds key) and the brand logos with their name map. Each
      // hotel's own logo is read from the widgets extension next to it in the app, so it isn't bundled twice.
      const messagesDest = path.join(iosRoot, 'StayOddsMessages');
      copyDirRecursive(path.join(projectRoot, 'targets', 'messages'), messagesDest);
      if (fs.existsSync(sharedSnap)) {
        fs.copyFileSync(sharedSnap, path.join(messagesDest, 'StayOddsSnapshot.swift'));
      }
      for (const f of MESSAGES_ARTWORK_FILES) {
        const from = path.join(projectRoot, ...f.src);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(messagesDest, f.dest));
      }

      // 2d. App Clip (plain SwiftUI, no React Native): sources + an asset catalog with the app icon and the StayOdds mark
      const clipDest = path.join(iosRoot, 'StayOddsClip');
      copyDirRecursive(path.join(projectRoot, 'targets', 'clip'), clipDest);
      const clipAssets = path.join(clipDest, 'Assets.xcassets');
      const assetInfo = { info: { author: 'xcode', version: 1 } };
      fs.mkdirSync(path.join(clipAssets, 'AppIcon.appiconset'), { recursive: true });
      fs.writeFileSync(path.join(clipAssets, 'Contents.json'), JSON.stringify(assetInfo, null, 2));
      const clipIcon = path.join(projectRoot, 'assets', 'images', 'icon-main.png');
      if (fs.existsSync(clipIcon)) {
        fs.copyFileSync(clipIcon, path.join(clipAssets, 'AppIcon.appiconset', 'AppIcon-1024.png'));
      }
      fs.writeFileSync(
        path.join(clipAssets, 'AppIcon.appiconset', 'Contents.json'),
        JSON.stringify(
          { images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], ...assetInfo },
          null,
          2
        )
      );
      // the dotted world for the shared flight's route (the same picture as the app)
      const clipDots = path.join(projectRoot, 'assets', 'flights', 'dot-map.png');
      const clipDotsDir = path.join(clipAssets, 'dot-map.imageset');
      fs.mkdirSync(clipDotsDir, { recursive: true });
      if (fs.existsSync(clipDots)) fs.copyFileSync(clipDots, path.join(clipDotsDir, 'dot-map.png'));
      fs.writeFileSync(path.join(clipDotsDir, 'Contents.json'), JSON.stringify({ images: [{ idiom: 'universal', filename: 'dot-map.png' }], ...assetInfo }, null, 2));
      const clipMarkDir = path.join(clipAssets, 'stayodds-logo-white.imageset');
      fs.mkdirSync(clipMarkDir, { recursive: true });
      const clipMark = path.join(projectRoot, 'assets', 'images', 'stayodds-logo-white.png');
      if (fs.existsSync(clipMark)) {
        fs.copyFileSync(clipMark, path.join(clipMarkDir, 'stayodds-logo-white.png'));
      }
      fs.writeFileSync(
        path.join(clipMarkDir, 'Contents.json'),
        JSON.stringify({ images: [{ filename: 'stayodds-logo-white.png', idiom: 'universal' }], ...assetInfo }, null, 2)
      );

      // 3. Create minimal watchOS Assets.xcassets with 1024x1024 AppIcon so TestFlight validation passes
      const watchIconDir = path.join(watchDest, 'Assets.xcassets', 'AppIcon.appiconset');
      fs.mkdirSync(watchIconDir, { recursive: true });
      fs.writeFileSync(
        path.join(watchDest, 'Assets.xcassets', 'Contents.json'),
        JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2)
      );
      const mainIcon = path.join(projectRoot, 'assets', 'images', 'icon-main-watch.png'); // plane further in: the watch shows a circle
      if (fs.existsSync(mainIcon)) {
        fs.copyFileSync(mainIcon, path.join(watchIconDir, 'AppIcon-1024.png'));
      }
      fs.writeFileSync(
        path.join(watchIconDir, 'Contents.json'),
        JSON.stringify(
          {
            images: [
              {
                filename: 'AppIcon-1024.png',
                idiom: 'universal',
                platform: 'watchos',
                size: '1024x1024',
              },
            ],
            info: { author: 'xcode', version: 1 },
          },
          null,
          2
        )
      );
      return mod;
    },
  ]);
}

function configureTargetBuildSettings(xcodeProject, targetName, settings) {
  const configs = xcodeProject.pbxXCBuildConfigurationSection();
  const nativeTargets = xcodeProject.pbxNativeTargetSection();
  let configListUuid = null;
  for (const key of Object.keys(nativeTargets)) {
    const t = nativeTargets[key];
    if (t && typeof t === 'object' && (t.name === targetName || t.name === `"${targetName}"`)) {
      configListUuid = t.buildConfigurationList;
      break;
    }
  }
  if (!configListUuid) return;
  const configLists = xcodeProject.pbxXCConfigurationList();
  const list = configLists[configListUuid];
  if (!list || !Array.isArray(list.buildConfigurations)) return;

  for (const ref of list.buildConfigurations) {
    const cfg = configs[ref.value];
    if (!cfg || !cfg.buildSettings) continue;
    Object.assign(cfg.buildSettings, settings);
  }
}

function withStayOddsXcodeTargets(config) {
  return withXcodeProject(config, (mod) => {
    const xcodeProject = mod.modResults;
    const mainTarget = xcodeProject.getFirstTarget();
    const marketingVersion = `"${config.version || '1.1.0'}"`;

    // Ensure PBXTargetDependency & PBXContainerItemProxy sections exist so addTargetDependency writes them
    xcodeProject.hash.project.objects.PBXTargetDependency =
      xcodeProject.hash.project.objects.PBXTargetDependency || {};
    xcodeProject.hash.project.objects.PBXContainerItemProxy =
      xcodeProject.hash.project.objects.PBXContainerItemProxy || {};

    // 0. Siri / Shortcuts App Intents compiled into the main app target
    const appName = mod.modRequest.projectName || 'StayOdds';
    const intentsPath = `${appName}/StayOddsAppIntents.swift`;
    if (!xcodeProject.hasFile(intentsPath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: intentsPath,
        groupName: appName,
        project: xcodeProject,
      });
    }

    // 0b. N163 app skills bundle in the main app's Copy Bundle Resources (a bundle in no build phase ships no skills,
    // and Xcode says nothing). The file type tells Xcode to run its skills compiler on it.
    const skillsPath = `${appName}/Skills.skillsbundle`;
    if (fs.existsSync(path.join(mod.modRequest.projectRoot, 'targets', 'app', 'Skills.skillsbundle')) && !xcodeProject.hasFile(skillsPath)) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: skillsPath,
        groupName: appName,
        isBuildFile: true,
        project: xcodeProject,
        targetUuid: mainTarget.uuid,
      });
    }
    const refs = xcodeProject.pbxFileReferenceSection();
    for (const key of Object.keys(refs)) {
      const ref = refs[key];
      if (ref && typeof ref === 'object' && String(ref.path || '').replace(/"/g, '') === skillsPath) {
        ref.lastKnownFileType = 'wrapper.skillsbundle';
        delete ref.explicitFileType;
        delete ref.fileEncoding;
      }
    }

    // 1. Add StayOddsWidgets (app_extension) target if not present
    if (!xcodeProject.pbxTargetByName('StayOddsWidgets')) {
      const widgetTarget = xcodeProject.addTarget(
        'StayOddsWidgets',
        'app_extension',
        'StayOddsWidgets',
        WIDGET_BUNDLE_ID
      );
      const widgetGroup = xcodeProject.addPbxGroup(
        [],
        'StayOddsWidgets',
        'StayOddsWidgets'
      );
      const mainGroupId = xcodeProject.getFirstProject().firstProject.mainGroup;
      xcodeProject.addToPbxGroup(widgetGroup.uuid, mainGroupId);

      xcodeProject.addBuildPhase(
        [
          'StayOddsWidgets/StayOddsSnapshot.swift',
          'StayOddsWidgets/StayOddsLiveActivityAttributes.swift',
          'StayOddsWidgets/StayOddsLiveActivity.swift',
          'StayOddsWidgets/StayOddsWidgets.swift',
        ],
        'PBXSourcesBuildPhase',
        'Sources',
        widgetTarget.uuid
      );
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', widgetTarget.uuid);
      xcodeProject.addBuildPhase(
        WIDGET_ARTWORK_FILES.map((f) => `StayOddsWidgets/${f.dest}`),
        'PBXResourcesBuildPhase',
        'Resources',
        widgetTarget.uuid
      );

      configureTargetBuildSettings(xcodeProject, 'StayOddsWidgets', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${WIDGET_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsWidgets/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsWidgets/StayOddsWidgets.entitlements"',
        IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        GENERATE_INFOPLIST_FILE: 'NO',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
      });
    }

    // 2. Add StayOddsWatch (single-target watchOS 10+ SwiftUI app) if not present
    if (!xcodeProject.pbxTargetByName('StayOddsWatch')) {
      const watchTarget = xcodeProject.addTarget(
        'StayOddsWatch',
        'watch2_app',
        'StayOddsWatch',
        WATCH_BUNDLE_ID
      );
      // Watch face complications: a watchOS WidgetKit extension. Added while the Watch target still has the watchapp2
      // product type, so the xcode library embeds it in the Watch app (PlugIns) and makes the Watch app depend on it.
      const watchWidgetsTarget = INCLUDE_WATCH_COMPLICATIONS && xcodeProject.addTarget(
        'StayOddsWatchWidgets',
        'watch2_extension',
        'StayOddsWatchWidgets',
        WATCH_WIDGETS_BUNDLE_ID
      );

      // Upgrade productType to modern single-target watchOS app (WKApplication = true, no legacy WatchKit Extension)
      const nativeTargets = xcodeProject.pbxNativeTargetSection();
      if (nativeTargets[watchTarget.uuid]) {
        nativeTargets[watchTarget.uuid].productType = '"com.apple.product-type.application"';
      }
      if (watchWidgetsTarget && nativeTargets[watchWidgetsTarget.uuid]) {
        nativeTargets[watchWidgetsTarget.uuid].productType = '"com.apple.product-type.app-extension"';
      }
      if (watchWidgetsTarget) {
      const watchWidgetsGroup = xcodeProject.addPbxGroup([], 'StayOddsWatchWidgets', 'StayOddsWatchWidgets');
      xcodeProject.addToPbxGroup(watchWidgetsGroup.uuid, xcodeProject.getFirstProject().firstProject.mainGroup);
      xcodeProject.addBuildPhase(
        ['StayOddsWatchWidgets/StayOddsSnapshot.swift', 'StayOddsWatchWidgets/StayOddsWatchWidgets.swift'],
        'PBXSourcesBuildPhase',
        'Sources',
        watchWidgetsTarget.uuid
      );
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', watchWidgetsTarget.uuid);
      xcodeProject.addBuildPhase(
        WATCH_COMPLICATION_FILES.map((f) => `StayOddsWatchWidgets/${f.dest}`),
        'PBXResourcesBuildPhase',
        'Resources',
        watchWidgetsTarget.uuid
      );
      configureTargetBuildSettings(xcodeProject, 'StayOddsWatchWidgets', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${WATCH_WIDGETS_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsWatchWidgets/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsWatchWidgets/StayOddsWatchWidgets.entitlements"',
        SDKROOT: 'watchos',
        SUPPORTED_PLATFORMS: '"watchos watchsimulator"',
        WATCHOS_DEPLOYMENT_TARGET: '10.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"4"',
        SKIP_INSTALL: 'YES',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        GENERATE_INFOPLIST_FILE: 'NO',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
        LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      });
      }

      const watchGroup = xcodeProject.addPbxGroup(
        [],
        'StayOddsWatch',
        'StayOddsWatch'
      );
      const mainGroupId = xcodeProject.getFirstProject().firstProject.mainGroup;
      xcodeProject.addToPbxGroup(watchGroup.uuid, mainGroupId);

      xcodeProject.addBuildPhase(
        [
          'StayOddsWatch/StayOddsSnapshot.swift',
          'StayOddsWatch/StayOddsWatchApp.swift',
        ],
        'PBXSourcesBuildPhase',
        'Sources',
        watchTarget.uuid
      );
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', watchTarget.uuid);
      xcodeProject.addBuildPhase(
        [
          ...WATCH_ARTWORK_FILES.map((f) => `StayOddsWatch/${f.dest}`),
          'StayOddsWatch/Assets.xcassets',
        ],
        'PBXResourcesBuildPhase',
        'Resources',
        watchTarget.uuid
      );

      configureTargetBuildSettings(xcodeProject, 'StayOddsWatch', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${WATCH_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsWatch/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsWatch/StayOddsWatch.entitlements"',
        ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon',
        SDKROOT: 'watchos',
        SUPPORTED_PLATFORMS: '"watchos watchsimulator"',
        WATCHOS_DEPLOYMENT_TARGET: '10.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"4"',
        SKIP_INSTALL: 'YES',
        GENERATE_INFOPLIST_FILE: 'NO',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
      });
    }

    // 3. Share extension: Share › StayOdds from Safari, Maps, Instagram (saves the link for the app to look up)
    if (!xcodeProject.pbxTargetByName('StayOddsShare')) {
      const shareTarget = xcodeProject.addTarget('StayOddsShare', 'app_extension', 'StayOddsShare', SHARE_BUNDLE_ID);
      const shareGroup = xcodeProject.addPbxGroup([], 'StayOddsShare', 'StayOddsShare');
      xcodeProject.addToPbxGroup(shareGroup.uuid, xcodeProject.getFirstProject().firstProject.mainGroup);
      xcodeProject.addBuildPhase(['StayOddsShare/ShareViewController.swift'], 'PBXSourcesBuildPhase', 'Sources', shareTarget.uuid);
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', shareTarget.uuid);
      xcodeProject.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', shareTarget.uuid);
      configureTargetBuildSettings(xcodeProject, 'StayOddsShare', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${SHARE_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsShare/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsShare/StayOddsShare.entitlements"',
        IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        GENERATE_INFOPLIST_FILE: 'NO',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
      });
    }

    // 3b. N150 iMessage app: a Messages extension (hotel vote), embedded in the app's PlugIns like the share extension
    if (!xcodeProject.pbxTargetByName('StayOddsMessages')) {
      const messagesTarget = xcodeProject.addTarget('StayOddsMessages', 'app_extension', 'StayOddsMessages', MESSAGES_BUNDLE_ID);
      // the xcode library only knows the plain app-extension type; Messages needs its own (as Xcode's iMessage template)
      const nativeTargets = xcodeProject.pbxNativeTargetSection();
      if (nativeTargets[messagesTarget.uuid]) {
        nativeTargets[messagesTarget.uuid].productType = '"com.apple.product-type.app-extension.messages"';
      }
      const messagesGroup = xcodeProject.addPbxGroup([], 'StayOddsMessages', 'StayOddsMessages');
      xcodeProject.addToPbxGroup(messagesGroup.uuid, xcodeProject.getFirstProject().firstProject.mainGroup);
      xcodeProject.addBuildPhase(
        [
          'StayOddsMessages/StayOddsSnapshot.swift',
          'StayOddsMessages/HotelVote.swift',
          'StayOddsMessages/HotelVoteViews.swift',
          'StayOddsMessages/MessagesViewController.swift',
        ],
        'PBXSourcesBuildPhase',
        'Sources',
        messagesTarget.uuid
      );
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', messagesTarget.uuid);
      xcodeProject.addBuildPhase(
        ['StayOddsMessages/Assets.xcassets', ...MESSAGES_ARTWORK_FILES.map((f) => `StayOddsMessages/${f.dest}`)],
        'PBXResourcesBuildPhase',
        'Resources',
        messagesTarget.uuid
      );
      configureTargetBuildSettings(xcodeProject, 'StayOddsMessages', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${MESSAGES_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsMessages/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsMessages/StayOddsMessages.entitlements"',
        ASSETCATALOG_COMPILER_APPICON_NAME: '"iMessage App Icon"',
        IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        GENERATE_INFOPLIST_FILE: 'NO',
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
      });
    }

    // 4. App Clip: an on-demand-install-capable app embedded in the main app at StayOdds.app/AppClips/
    if (!xcodeProject.pbxTargetByName('StayOddsClip')) {
      // 'application' adds the target and makes the main app depend on it; no embed phase is made for that type
      const clipTarget = xcodeProject.addTarget('StayOddsClip', 'application', 'StayOddsClip', CLIP_BUNDLE_ID);
      const nativeTargets = xcodeProject.pbxNativeTargetSection();
      if (nativeTargets[clipTarget.uuid]) {
        nativeTargets[clipTarget.uuid].productType = '"com.apple.product-type.application.on-demand-install-capable"';
      }
      const clipGroup = xcodeProject.addPbxGroup([], 'StayOddsClip', 'StayOddsClip');
      xcodeProject.addToPbxGroup(clipGroup.uuid, xcodeProject.getFirstProject().firstProject.mainGroup);
      xcodeProject.addBuildPhase(['StayOddsClip/StayOddsClipApp.swift', 'StayOddsClip/SharedFlightClip.swift'], 'PBXSourcesBuildPhase', 'Sources', clipTarget.uuid);
      xcodeProject.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', clipTarget.uuid);
      xcodeProject.addBuildPhase(['StayOddsClip/Assets.xcassets'], 'PBXResourcesBuildPhase', 'Resources', clipTarget.uuid);
      // Embed App Clips: products directory (16) + $(CONTENTS_FOLDER_PATH)/AppClips, the same way the Watch app is
      // embedded ('watch2_app' only picks dstSubfolderSpec 16 here)
      xcodeProject.addBuildPhase(
        ['StayOddsClip.app'],
        'PBXCopyFilesBuildPhase',
        'Embed App Clips',
        mainTarget.uuid,
        'watch2_app',
        '"$(CONTENTS_FOLDER_PATH)/AppClips"'
      );
      configureTargetBuildSettings(xcodeProject, 'StayOddsClip', {
        PRODUCT_BUNDLE_IDENTIFIER: `"${CLIP_BUNDLE_ID}"`,
        INFOPLIST_FILE: '"StayOddsClip/Info.plist"',
        CODE_SIGN_ENTITLEMENTS: '"StayOddsClip/StayOddsClip.entitlements"',
        ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon',
        SDKROOT: 'iphoneos',
        IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        GENERATE_INFOPLIST_FILE: 'NO',
        SKIP_INSTALL: 'YES',
        LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks"',
        MARKETING_VERSION: marketingVersion,
        CURRENT_PROJECT_VERSION: '1',
      });
    }

    return mod;
  });
}

function withStayOddsAndroidWidgetFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const projectRoot = mod.modRequest.projectRoot;
      const androidRoot = mod.modRequest.platformProjectRoot;
      const srcRoot = path.join(projectRoot, 'targets', 'android-widgets');

      // Copy Kotlin AppWidgetProvider file
      const ktDestDir = path.join(
        androidRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'stayodds',
        'app',
        'widgets'
      );
      fs.mkdirSync(ktDestDir, { recursive: true });
      // every .kt file: the providers (StayOddsAndroidWidgets.kt) and, N149 (Oliver 14 Dec), the widget chooser
      // (StayOddsWidgetConfigActivity.kt)
      if (fs.existsSync(srcRoot)) {
        for (const f of fs.readdirSync(srcRoot)) {
          if (f.endsWith('.kt')) fs.copyFileSync(path.join(srcRoot, f), path.join(ktDestDir, f));
        }
      }

      // Copy res/layout, res/drawable, res/xml
      const resDest = path.join(androidRoot, 'app', 'src', 'main', 'res');
      copyDirRecursive(path.join(srcRoot, 'res'), resDest);

      // Copy StayOdds white logo + resort artwork into res/drawable/
      const drawableDest = path.join(resDest, 'drawable');
      fs.mkdirSync(drawableDest, { recursive: true });
      const androidArt = [
        { src: ['assets', 'images', 'stayodds-logo-white.png'], dest: 'stayodds_logo_white.png' },
        { src: ['targets', 'artwork', 'widget_maldives.jpg'], dest: 'widget_maldives.jpg' },
        { src: ['targets', 'artwork', 'widget_bora_bora.jpg'], dest: 'widget_bora_bora.jpg' },
        { src: ['targets', 'artwork', 'widget_bali.jpg'], dest: 'widget_bali.jpg' },
        { src: ['targets', 'artwork', 'widget_seychelles.jpg'], dest: 'widget_seychelles.jpg' },
      ];
      for (const f of androidArt) {
        const from = path.join(projectRoot, ...f.src);
        if (fs.existsSync(from)) {
          fs.copyFileSync(from, path.join(drawableDest, f.dest));
        }
      }
      // Hotel brand logos for the widgets, the same files and names as iOS (logo_<slug>.png); Android resource
      // names allow only a-z, 0-9 and _, which logo_<slug with - as _> already is
      const logoDir = path.join(projectRoot, 'assets', 'brand-logos');
      if (fs.existsSync(logoDir)) {
        for (const f of fs.readdirSync(logoDir)) {
          if (!/^[a-z0-9-]+\.png$/.test(f)) continue;
          const dest = `logo_${f.replace(/\.png$/, '').replace(/-/g, '_')}.png`;
          fs.copyFileSync(path.join(logoDir, f), path.join(drawableDest, dest));
        }
      }
      // N66: each hotel's own logo, same names as iOS (logo_h_<id>.png). In drawable-nodpi so Android never scales
      // the sharp 720x240 files up by the screen density (res/drawable counts as mdpi: x3.5 on a Pixel would decode
      // each at ~2500 px and use ~8 MB). The views have a fixed dp height, so the logo looks the same size.
      const nodpiDest = path.join(resDest, 'drawable-nodpi');
      fs.mkdirSync(nodpiDest, { recursive: true });
      for (const f of HOTEL_LOGO_FILES) {
        const from = path.join(projectRoot, ...f.src);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(nodpiDest, f.dest));
      }
      // Airline + aircraft maker logos, same names as iOS (airline_<iata>.png, aircraft_<maker>.png)
      const flightLogoDir = path.join(projectRoot, 'assets', 'flight-logos');
      if (fs.existsSync(flightLogoDir)) {
        for (const f of fs.readdirSync(flightLogoDir)) {
          if (!/^(airline|aircraft)_[a-z0-9_]+\.png$/.test(f)) continue;
          fs.copyFileSync(path.join(flightLogoDir, f), path.join(drawableDest, f));
        }
      }
      // Destination photos, same names as iOS (region_<key>.jpg)
      const regionDir = path.join(projectRoot, 'assets', 'region-photos-native');
      if (fs.existsSync(regionDir)) {
        for (const f of fs.readdirSync(regionDir)) {
          if (!/^region_[a-z0-9_]+\.jpg$/.test(f)) continue;
          fs.copyFileSync(path.join(regionDir, f), path.join(drawableDest, f));
        }
      }
      return mod;
    },
  ]);
}

function withStayOddsAndroidWidgetManifest(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    // Android 13+ asks before showing the optional trip countdown notification
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    if (!manifest['uses-permission'].some((p) => p?.$?.['android:name'] === 'android.permission.POST_NOTIFICATIONS')) {
      manifest['uses-permission'].push({ $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' } });
    }
    // Location is optional: phones and tablets without GPS can still install StayOdds (they just skip "near you")
    manifest['uses-feature'] = manifest['uses-feature'] || [];
    for (const name of ['android.hardware.location', 'android.hardware.location.gps', 'android.hardware.location.network']) {
      const existing = manifest['uses-feature'].find((f) => f?.$?.['android:name'] === name);
      if (existing) existing.$['android:required'] = 'false';
      else manifest['uses-feature'].push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    const app = manifest.application?.[0];
    if (!app) return mod;

    // Share a booking email, PDF or screenshot to StayOdds (Gmail, Files, Photos) → Trip Planner import
    const mainActivity = (app.activity || []).find((a) => a?.$?.['android:name'] === '.MainActivity');
    if (mainActivity) {
      mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];
      const hasShare = mainActivity['intent-filter'].some((f) =>
        (f.action || []).some((a) => a?.$?.['android:name'] === 'android.intent.action.SEND')
      );
      if (!hasShare) {
        mainActivity['intent-filter'].push({
          action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
          category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          data: [
            { $: { 'android:mimeType': 'text/plain' } },
            { $: { 'android:mimeType': 'application/pdf' } },
            { $: { 'android:mimeType': 'image/*' } },
          ],
        });
      }
    }

    app.receiver = app.receiver || [];

    const receivers = [
      {
        name: '.widgets.TripCountdownWidgetProvider',
        label: 'StayOdds Trip Countdown',
        resource: '@xml/widget_trip_countdown_info',
        extraActions: ['com.stayodds.app.widgets.TRIP_PREV', 'com.stayodds.app.widgets.TRIP_NEXT'],
      },
      {
        name: '.widgets.PinnedHotelWidgetProvider',
        label: 'StayOdds Pinned Hotel',
        resource: '@xml/widget_pinned_hotel_info',
        extraActions: [
          'com.stayodds.app.widgets.PINNED_PREV',
          'com.stayodds.app.widgets.PINNED_NEXT',
        ],
      },
      {
        name: '.widgets.ShortlistWatchlistWidgetProvider',
        label: 'StayOdds Shortlist Watchlist',
        resource: '@xml/widget_shortlist_watchlist_info',
        extraActions: [],
      },
      {
        name: '.widgets.LatestFilmedWidgetProvider',
        label: 'StayOdds Latest Filmed Stay',
        resource: '@xml/widget_latest_filmed_info',
        extraActions: [],
      },
      {
        name: '.widgets.NearMeWidgetProvider',
        label: 'StayOdds Best Near You',
        resource: '@xml/widget_near_me_info',
        extraActions: [],
      },
      {
        name: '.widgets.DriveHotelWidgetProvider',
        label: 'StayOdds Drive to your hotel',
        resource: '@xml/widget_drive_hotel_info',
        extraActions: [],
      },
      { name: '.widgets.FlightBoardWidgetProvider', label: 'StayOdds Flight board', resource: '@xml/widget_flight_board_info', extraActions: [] },
      { name: '.widgets.TripWeatherWidgetProvider', label: 'StayOdds Trip weather', resource: '@xml/widget_trip_weather_info', extraActions: [] },
      { name: '.widgets.TopPickWidgetProvider', label: 'StayOdds Top pick', resource: '@xml/widget_top_pick_info', extraActions: [] },
      { name: '.widgets.NextLegWidgetProvider', label: 'StayOdds Next flight or transfer', resource: '@xml/widget_next_leg_info', extraActions: [] },
      { name: '.widgets.HeadToHeadWidgetProvider', label: 'StayOdds Head-to-head', resource: '@xml/widget_head_to_head_info', extraActions: [] },
      { name: '.widgets.CompareMapWidgetProvider', label: 'StayOdds Comparison map', resource: '@xml/widget_compare_map_info', extraActions: [] },
      { name: '.widgets.PassportWidgetProvider', label: 'StayOdds Passport', resource: '@xml/widget_passport_info', extraActions: [] },
      { name: '.widgets.WindowSeatWidgetProvider', label: 'StayOdds Window seat', resource: '@xml/widget_window_seat_info', extraActions: [] },
      { name: '.widgets.PriceWatchWidgetProvider', label: 'StayOdds Price watch', resource: '@xml/widget_price_watch_info', extraActions: [] },
      { name: '.widgets.PackingWidgetProvider', label: 'StayOdds Packing', resource: '@xml/widget_packing_info', extraActions: [] },
      { name: '.widgets.MyWidgetProvider', label: 'StayOdds My Widget', resource: '@xml/widget_my_widget_info', extraActions: [] },
    ];

    for (const r of receivers) {
      const exists = app.receiver.some((x) => x?.$?.['android:name'] === r.name);
      if (!exists) {
        app.receiver.push({
          $: {
            'android:name': r.name,
            'android:label': r.label,
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [
                { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
                ...r.extraActions.map((act) => ({ $: { 'android:name': act } })),
              ],
            },
          ],
          'meta-data': [
            {
              $: {
                'android:name': 'android.appwidget.provider',
                'android:resource': r.resource,
              },
            },
          ],
        });
      }
    }

    // N149 (Oliver 14 Dec): long-press a widget, tap the pencil, choose what it shows. The launcher opens this with
    // APPWIDGET_CONFIGURE (android:configure in the widget XMLs); it must be exported for the launcher to start it.
    app.activity = app.activity || [];
    const configName = '.widgets.StayOddsWidgetConfigActivity';
    if (!app.activity.some((a) => a?.$?.['android:name'] === configName)) {
      app.activity.push({
        $: {
          'android:name': configName,
          'android:exported': 'true',
          'android:label': 'StayOdds widget',
          'android:theme': '@style/StayOddsWidgetConfigTheme',
          'android:excludeFromRecents': 'true',
          'android:taskAffinity': '',
        },
        'intent-filter': [
          { action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_CONFIGURE' } }] },
        ],
      });
    }
    return mod;
  });
}

module.exports = function withStayOddsExtensions(config) {
  config = withStayOddsIosEntitlements(config);
  config = withStayOddsIosFiles(config);
  config = withStayOddsXcodeTargets(config);
  config = withStayOddsAndroidWidgetFiles(config);
  config = withStayOddsAndroidWidgetManifest(config);
  return config;
};
