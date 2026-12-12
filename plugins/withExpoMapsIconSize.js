/**
 * expo-maps 58 draws every Apple Maps annotation icon in a fixed 50 x 50 pt box, which squashes our wide logo plates
 * (brand logo + StayOdds %). This patches its two SwiftUI map views, before the iOS build, to draw each icon at its own
 * size. The pod is built from source, so the patched files are what ships. Safe to run twice; logs if the code moved.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const FROM = '.frame(width: 50, height: 50)';
// N39: Apple's map logo and Legal link must stay visible (Apple Maps terms + HIG). Our glass sheets cover the bottom
// of the map, so we push the map's own safe area up by however tall the sheet is (the app writes it to UserDefaults).
const STYLE_FROM = '.mapStyle(properties.mapType.toMapStyle(properties))';
const STYLE_TO =
  STYLE_FROM +
  '\n      .safeAreaPadding(.bottom, CGFloat(UserDefaults.standard.double(forKey: "stayodds_map_bottom_inset"))) // StayOdds: legal inset';
// N132: on iPad landscape and the open Duo a full-height side panel covers the map's left: the map's own safe area
// starts right of it (the app writes its width), so MapKit centres the globe and fly-tos in the open part and keeps
// Apple's logo and Legal clear of the panel. 0 (the default) when there is no side panel.
const LEGAL_LINE =
  '.safeAreaPadding(.bottom, CGFloat(UserDefaults.standard.double(forKey: "stayodds_map_bottom_inset"))) // StayOdds: legal inset';
const LEADING_TO =
  LEGAL_LINE +
  '\n      .safeAreaPadding(.leading, CGFloat(UserDefaults.standard.double(forKey: "stayodds_map_leading_inset"))) // StayOdds: leading inset';
// N131: after a tab switch the native map could come back as a fresh MapKit view on its default view (the Americas).
// The map now remembers where its camera last came to rest and, when it appears again with no camera of its own (only
// MapKit's automatic or a user-positioned one), puts that camera back. (A plain @StateObject for the state was tried
// on 12 Dec and broke every ref camera move: the module calls setCameraPosition on a copy of the view that SwiftUI
// never installs, so each call made a new throwaway state.)
const PITCH_FROM = 'state.lastKnownPitch = context.camera.pitch';
const PITCH_TO = PITCH_FROM + '\n        state.stayoddsLastCamera = context.camera // StayOdds: last camera';
const APPEAR_FROM = `          state.hasInitializedCamera = true
        }`;
const APPEAR_TO = `          state.hasInitializedCamera = true
        } else if let cam = state.stayoddsLastCamera, state.mapCameraPosition.camera == nil, state.mapCameraPosition.region == nil, state.mapCameraPosition.rect == nil {
          state.mapCameraPosition = .camera(cam) // StayOdds: camera kept
        }`;
const STATE_FROM = `  var lastKnownPitch: Double = 0
}`;
const STATE_TO = `  var lastKnownPitch: Double = 0
  var stayoddsLastCamera: MapCamera? // StayOdds: last camera
}`;
const TO =
  '.frame(width: icon.ref.size.width * icon.ref.scale / UIScreen.main.scale, height: icon.ref.size.height * icon.ref.scale / UIScreen.main.scale) // StayOdds: own size';

module.exports = function withExpoMapsIconSize(config) {
  return withDangerousMod(config, [
    'ios',
    async (mod) => {
      let dir;
      try {
        dir = path.dirname(require.resolve('expo-maps/package.json', { paths: [mod.modRequest.projectRoot] }));
      } catch {
        console.warn('[withExpoMapsIconSize] expo-maps not found');
        return mod;
      }
      for (const f of ['AppleMapsViewiOS18.swift', 'AppleMapsViewiOS17.swift']) {
        const file = path.join(dir, 'ios', f);
        if (!fs.existsSync(file)) continue;
        let src = fs.readFileSync(file, 'utf8');
        if (!src.includes('StayOdds: own size')) {
          if (src.includes(FROM)) {
            src = src.split(FROM).join(TO);
            console.log(`[withExpoMapsIconSize] ${f}: annotation icons drawn at their own size`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: icon frame not found, left as is`);
        }
        if (!src.includes('StayOdds: legal inset')) {
          if (src.includes(STYLE_FROM)) {
            src = src.replace(STYLE_FROM, STYLE_TO);
            console.log(`[withExpoMapsIconSize] ${f}: Apple logo + Legal kept above our sheets`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: mapStyle not found, legal inset not added`);
        }
        if (!src.includes('StayOdds: leading inset')) {
          if (src.includes(LEGAL_LINE)) {
            src = src.replace(LEGAL_LINE, LEADING_TO);
            console.log(`[withExpoMapsIconSize] ${f}: map centred right of the side panel (leading inset)`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: legal inset not found, leading inset not added`);
        }
        if (f === 'AppleMapsViewiOS18.swift' && !src.includes('StayOdds: camera kept')) {
          if (src.includes(PITCH_FROM) && src.includes(APPEAR_FROM)) {
            src = src.replace(PITCH_FROM, PITCH_TO).replace(APPEAR_FROM, APPEAR_TO);
            console.log(`[withExpoMapsIconSize] ${f}: camera kept when the map appears again`);
          } else console.warn(`[withExpoMapsIconSize] ${f}: camera hooks not found, camera not kept`);
        }
        fs.writeFileSync(file, src);
      }
      // the state class the camera is remembered in (N131)
      const stateFile = path.join(dir, 'ios', 'AppleMapsViewState.swift');
      if (fs.existsSync(stateFile)) {
        let st = fs.readFileSync(stateFile, 'utf8');
        if (!st.includes('StayOdds: last camera')) {
          if (st.includes(STATE_FROM)) {
            fs.writeFileSync(stateFile, st.replace(STATE_FROM, STATE_TO));
            console.log('[withExpoMapsIconSize] AppleMapsViewState.swift: last camera remembered');
          } else console.warn('[withExpoMapsIconSize] AppleMapsViewState.swift: state not found, camera not remembered');
        }
      }
      return mod;
    },
  ]);
};
