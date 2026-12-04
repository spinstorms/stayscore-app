#!/usr/bin/env python3
"""
Before ANY native build (EAS, `eas build --local` or Xcode): check that every item on the next-build to-do list
actually has its code in the repo. Run from the app repo root:

    python3 scripts/verify-next-build.py

Each item lists the files and patterns its code must contain. An item fails (✗) until all of them are found.
The build must not start while anything is ✗, unless Oliver says to leave that item out.
Keep this list in step with the tracker doc's next-build table and CLAUDE_HANDOVER.md: add a row here whenever
an item is added there.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LA = 'targets/widgets/StayOddsLiveActivity.swift'
ATTR = 'targets/widgets/StayOddsLiveActivityAttributes.swift'
ATTR2 = 'modules/stayodds-widget-bridge/ios/StayOddsLiveActivityAttributes.swift'
BRIDGE = 'modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift'
WATCH = 'targets/watch/StayOddsWatchApp.swift'
WATCHW = 'targets/watch-widgets/StayOddsWatchWidgets.swift'
ANDROIDW = 'targets/android-widgets/StayOddsAndroidWidgets.kt'

# id, title, [(file or glob, regex)]
ITEMS = [
    ('N1', 'Watch trip cards use each trip\'s own hotel photo', [(WATCH, r'SharedArtwork\.cachedPhoto'), (WATCH, r'didReceive file'), (BRIDGE, r'sendPhotos')]),
    ('N2', 'Watch flight timer starts the iPhone Live Activity', [(WATCH, r'startFlightOnPhone'), (BRIDGE, r'handleWatchAction'), ('app/+native-intent.tsx', r'live-flight'), ('lib/liveFlight.ts', r'startNextFlightLive')]),
    ('N3', 'Smart Stack complications show the hotel/trip photo, brighter (dark only if no photo)', [(WATCHW, r'containerBackground\(for: \.widget\) \{ ComplicationBackdrop'), (WATCHW, r'\.opacity\(0\.9\)')]),
    ('N4', 'Handoff for trips (Watch -> iPhone)', [(WATCH, r'com\.stayodds\.app\.trip'), ('modules/stayodds-widget-bridge/ios/StayOddsSpotlightAppDelegate.swift', r'com\.stayodds\.app\.'), ('app.json', r'com\.stayodds\.app\.trip')]),
    ('N5', 'Android Drive widget opens Google Maps navigation', [(ANDROIDW, r'dir_action=navigate')]),
    ('N6', 'Photo Watch complications', [(WATCHW, r'Image\(uiImage'), (WATCHW, r'ComplicationBackdrop\(photoKey')]),
    ('N7', 'Image library update + crash reports (EAS Observe)', [('package.json', r'"expo-observe"'), ('package.json', r'"expo-image": "~58\.0\.(1[0-9]|[2-9][0-9])"'), ('app.json', r'"expo-observe"'), ('app/_layout.tsx', r'withObserve')]),
    ('N8', 'Dynamic Island compact: plane icon + short timer', [(LA, r'icon only, so narrow islands')]),
    ('N9', 'Live Activity: flight path, plane, destination photo', [(LA, r'struct FlightPath'), (LA, r'PhotoBackdrop'), (ATTR, r'departAt'), (BRIDGE, r'departAtMs')]),
    ('N10', 'Live Activity stages: boarding, landed, nights', [(LA, r'BoardingLockScreen'), (LA, r'LandedLockScreen'), (LA, r'NightsLockScreen'), (BRIDGE, r'"updateLiveActivity"'), ('lib/widgetSync.ts', r'refreshLiveActivity')]),
    ('N10b', 'Live Activity: plain hotel check-in card', [(LA, r'CheckInLockScreen'), (ATTR, r'arrival'), (BRIDGE, r'str\("arrival"\)')]),
    ('N10c', 'Start the nights card on check-in day + Gate field (JS, after the build)', [('lib/widgetSync.ts', r"phase: 'stay'|mode: 'stay'"), ('components/LegEditorSheet.tsx', r'[Gg]ate')]),
    ('N11', 'Watch flight path (plane on a curve), linked to the iPhone', [(WATCH, r'struct WatchFlightPath'), ('targets/widgets/StayOddsSnapshot.swift', r'arrivalEpochMs')]),
    ('N12', 'Android progress-style live flight notification', [('modules/**/*.kt', r'ProgressStyle')]),
    ('N14', 'Version bumped past 1.2.0 (new runtime, so the new native code gets its own updates)', [('app.json', r'"version": "1\.(?!2\.0")\d+\.\d+"')]),
    ('N5b', 'Android Drive widget registered', [('plugins/withStayOddsExtensions.js', r'DriveHotelWidgetProvider'), ('targets/android-widgets/res/xml/widget_drive_hotel_info.xml', None)]),
    ('N16', 'Android widgets show the hotel brand logo (white plate), like iPhone', [('targets/android-widgets/StayOddsAndroidWidgets.kt', r'fun applyBrandLogo'), ('targets/android-widgets/res/layout/stayodds_widget_card.xml', r'widget_brand_logo'), ('plugins/withStayOddsExtensions.js', r"brand-logos'\)")]),
    ('N17', 'Android widgets: bigger text on bigger widgets + hotel rows (score, name, logo) that fill the widget', [('targets/android-widgets/StayOddsAndroidWidgets.kt', r'fun fillHotelRows'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'fun applyCardScale'), ('targets/android-widgets/res/layout/stayodds_widget_row.xml', r'row_logo'), ('targets/android-widgets/res/layout/stayodds_widget_card.xml', r'widget_rows')]),
    ('N18', 'Price-drop alert notifications (notifyNow on iOS + Android; the app already shows drops on Home by OTA)', [('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'AsyncFunction\("notifyNow"\)'), ('modules/stayodds-widget-bridge/ios/StayOddsNearby.swift', r'func notifyNow'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/PriceAlerts.kt', r'fun notifyNow'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'AsyncFunction\("notifyNow"\)'), ('lib/priceWatch.ts', r'notifyNow')]),
    ('N19', 'First launch waits up to 3 s for the newest design (updates.fallbackToCacheTimeout 3000)', [('app.json', r'"fallbackToCacheTimeout": 3000')]),
    ('N20', 'Flight Live Activity uses the destination country photo when there is no hotel photo', [('lib/liveFlight.ts', r'regionalKeyNear'), ('lib/widgetSync.ts', r'export async function cacheWidgetPhoto'), ('lib/regionalPhotoCredits.json', r'"thumb"')]),
    ('N21', 'Aircraft type with Boeing/Airbus/Embraer logo (flight editor, cards; Live Activity flight code)', [('lib/aircraft.ts', r'export function aircraftMaker'), ('components/AircraftBadge.tsx', r'boeing\.png'), ('components/LegEditorSheet.tsx', r'aircraftName'), ('lib/liveFlight.ts', r'aircraftShort')]),
    ('N22', 'Airline + aircraft logos everywhere: iOS widgets (StandBy, CarPlay), Live Activity, Watch app + complications, Android widget + live notification', [('assets/flight-logos/airline_tg.png', None), ('assets/flight-logos/aircraft_boeing.png', None), ('plugins/withStayOddsExtensions.js', r'FLIGHT_LOGO_FILES'), ('targets/widgets/StayOddsSnapshot.swift', r'struct FlightLogoStrip'), ('targets/widgets/StayOddsLiveActivityAttributes.swift', r'airlineLogoKey'), ('modules/stayodds-widget-bridge/ios/StayOddsLiveActivityAttributes.swift', r'airlineLogoKey'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'str\("airlineLogoKey"\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'm\.a\.airlineLogoKey'), ('targets/widgets/StayOddsWidgets.swift', r'leg\.airlineLogoKey'), ('targets/watch/StayOddsWatchApp.swift', r'airlineLogoKey'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'airlineLogoKey'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'applyFlightLogos'), ('targets/android-widgets/res/layout/stayodds_widget_card.xml', r'widget_airline_logo'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'airlineLogoKey'), ('lib/widgetSync.ts', r'flightLogoKeys')]),
    ('N23', 'Airline logos in the app (323 airlines, Wikidata/Commons) on flight boards and leg cards; Club Med brand logo', [('lib/airlineLogoAssets.ts', r'AIRLINE_LOGO_ASSETS'), ('components/AirlineBadge.tsx', r'AIRLINE_LOGO_ASSETS'), ('components/FlightPassCard.tsx', r'AIRLINE_LOGO_ASSETS'), ('assets/brand-logos/club-med.png', None)]),
    ('N24', 'Trip planner maps: white plate with the hotel brand logo + StayOdds % for every stop (logoPins), not only the foldable/iPad Home maps', [('components/TripRouteMap.native.tsx', r'logoPins = false'), ('components/TripRouteMap.native.tsx', r'logoPin: \{'), ('components/TripsBuilderScreen.tsx', r'logoPins=\{!tripGlance\}')]),
    ('N25', 'Several pinned hotel widgets: each new Hotel Score widget takes a different pinned hotel (iOS currentConfigurations; Android per-widget hotel)', [('targets/widgets/StayOddsWidgets.swift', r'currentConfigurations'), ('targets/widgets/StayOddsSnapshot.swift', r'pinnedIds'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'stayodds_pinned_hotel_'), ('lib/widgetSync.ts', r'pinnedIds')]),
    ('N26', 'C+ Live Activity: full destination photo, departures board on dark glass with amber split-flaps, StayOdds key + wordmark, airline/aircraft/hotel logo plates; island photo ring + flaps', [('targets/widgets/StayOddsLiveActivity.swift', r'struct FlightPhotoLockScreen'), ('targets/widgets/StayOddsLiveActivity.swift', r'struct FlapText'), ('targets/widgets/StayOddsLiveActivity.swift', r'PhotoRing\(m: m, size: 58'), ('targets/widgets/StayOddsLiveActivityAttributes.swift', r'hotelLogoKey'), ('modules/stayodds-widget-bridge/ios/StayOddsLiveActivityAttributes.swift', r'hotelLogoKey'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'str\("hotelLogoKey"\)'), ('lib/liveFlight.ts', r'hotelBrief')]),
    ('N27', 'C+ widgets: amber split-flap times/days (scores stay bold type), dark glass panels, StayOdds key + wordmark, photo Next Flight widget (small + new medium), photo kept in CarPlay', [('targets/widgets/StayOddsWidgets.swift', r'struct WFlap'), ('targets/widgets/StayOddsWidgets.swift', r'struct PhotoWhenBackgroundRemoved'), ('targets/widgets/StayOddsWidgets.swift', r'showsWidgetContainerBackground'), ('targets/widgets/StayOddsWidgets.swift', r'func cplusPanel'), ('targets/widgets/StayOddsWidgets.swift', r'\.systemSmall, \.systemMedium, \.accessoryCircular')]),
    ('N28', 'C+ extras: Shortlist medium as 3 photo tiles (logo + bold %), Watch flight card on the destination picture, Android trip widget times in amber monospace', [('targets/widgets/StayOddsWidgets.swift', r'private var tilesBody'), ('targets/watch/StayOddsWatchApp.swift', r'regionKey: store\.snapshot\.upcomingTrip\?\.regionKey'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'0xFFFFC45C')]),
    ('N29', 'Destination photos bundled everywhere: 75 region_<key>.jpg in the iOS widgets, Live Activity, Watch app, Watch complications and Android drawables; used when there is no hotel photo', [('assets/region-photos-native/region_thailand.jpg', None), ('assets/region-photos-native/region_region_europe.jpg', None), ('plugins/withStayOddsExtensions.js', r'REGION_PHOTO_FILES'), ('targets/widgets/StayOddsSnapshot.swift', r'func regionPhoto'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'SharedArtwork\.regionPhoto\(regionKey\)'), ('targets/watch/StayOddsWatchApp.swift', r'SharedArtwork\.regionPhoto\(trip\.regionKey\)'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'fun regionArtFor'), ('lib/widgetSync.ts', r'regionalKeyForPlace')]),
    ('N30', 'Big map logo plates on iPhone: expo-maps patched to draw annotation icons at their own size (was a fixed 50 pt square that squashed them); bridge reports mapIconsFullSize', [('plugins/withExpoMapsIconSize.js', r'StayOdds: own size'), ('app.json', r'withExpoMapsIconSize'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'mapIconsFullSize'), ('components/LogoPinIcons.tsx', r'FULL_SIZE')]),
    ('N31', 'Hotel photos from the app itself: widgets, CarPlay, Live Activity and Watch take the hotel photos bundled in the app (copied as files, no download) on iOS and Android; Watch face rectangular complications show the photo on full-colour faces', [('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'cachesLocalImages'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'url\.isFileURL'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'cachesLocalImages'), ('lib/widgetSync.ts', r'bundledPhotoFile'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'struct FacePhoto')]),
    ('N32', 'Hotel Score widget arrows work on every widget: each widget steps through the shortlist on its own (keyed by its chosen hotel), even when a hotel was picked in Edit Widget; bigger 30 pt arrow buttons', [('targets/widgets/StayOddsWidgets.swift', r'enum PinnedCycle'), ('targets/widgets/StayOddsWidgets.swift', r'CycleShortlistIntent\(step: 1, widgetKey: entry\.widgetKey')]),
    ('N33', 'Big map logo plates for real: expo-maps built from source so the N30 patch is compiled in (build 32 used the prebuilt XCFramework and the plates were squashed); bridge says mapIconsFullSizeV2', [('package.json', r'"buildFromSource": \[[^\]]*"expo-maps"'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'mapIconsFullSizeV2'), ('plugins/withExpoMapsIconSize.js', r'StayOdds: own size')]),
    ('N34', 'Dynamic Island redo: airline logo (else hotel logo) inside the progress ring, two-line time (clock time big, live countdown small, fixed width so no "1:29:..."), photo ring uses a small copy so it is never blank, hotel brand logo in the expanded island', [('targets/widgets/StayOddsLiveActivity.swift', r'showLogo: true'), ('targets/widgets/StayOddsLiveActivity.swift', r'preparingThumbnail'), ('targets/widgets/StayOddsLiveActivity.swift', r'shrunk to 600 px'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'liveActivityFitsPhotos'), ('targets/widgets/StayOddsLiveActivity.swift', r'two lines \(Oliver 4 Dec\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'destination hotel.s brand logo on a white plate')]),
    ('N13', 'Store screenshots v3 + header ready to upload', [('promo-artwork/final-v3/app-store-header-3840x1646.png', None), ('promo-artwork/final-v3/iphone-6.9/1.png', None)]),
]


def files(pattern: str):
    if any(ch in pattern for ch in '*?['):
        return sorted(ROOT.glob(pattern))
    p = ROOT / pattern
    return [p] if p.exists() else []


def check(pattern: str, regex):
    found = files(pattern)
    if not found:
        return False, f'missing file {pattern}'
    if regex is None:
        return True, ''
    rx = re.compile(regex)
    for f in found:
        try:
            if rx.search(f.read_text(errors='ignore')):
                return True, ''
        except IsADirectoryError:
            continue
    return False, f'{pattern}: no /{regex}/'


def main() -> int:
    bad = 0
    # the two copies of the Live Activity attributes must be identical or the build breaks
    a, b = ROOT / ATTR, ROOT / ATTR2
    if a.exists() and b.exists() and a.read_text() != b.read_text():
        print('✗ Live Activity attribute files differ (targets/widgets vs modules/...): copy one over the other')
        bad += 1
    for code, title, checks in ITEMS:
        misses = [why for ok, why in (check(p, r) for p, r in checks) if not ok]
        print(f"{'✓' if not misses else '✗'} {code:5} {title}")
        for m in misses:
            print(f'        {m}')
        bad += bool(misses)
    print()
    print('ALL READY for the build' if not bad else f'{bad} item(s) NOT ready: write them (or get Oliver to drop them) before building')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
