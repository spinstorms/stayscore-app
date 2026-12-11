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
    ('N8', 'Dynamic Island compact: plane icon + short timer (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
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
    ('N26', 'C+ Live Activity: full destination photo, departures board on dark glass with amber split-flaps (StayOdds key/wordmark later removed, N37), airline/aircraft/hotel logo plates; island photo ring + flaps (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N27', 'C+ widgets: amber split-flap times/days (scores stay bold type), dark glass panels (key/wordmark later removed, N37), photo Next Flight widget (small + new medium), photo kept in CarPlay', [('targets/widgets/StayOddsWidgets.swift', r'struct WFlap'), ('targets/widgets/StayOddsWidgets.swift', r'struct PhotoWhenBackgroundRemoved'), ('targets/widgets/StayOddsWidgets.swift', r'showsWidgetContainerBackground'), ('targets/widgets/StayOddsWidgets.swift', r'func cplusPanel'), ('targets/widgets/StayOddsWidgets.swift', r'\.systemSmall, \.systemMedium, \.accessoryCircular')]),
    ('N28', 'C+ extras: Shortlist medium as 3 photo tiles (logo + bold %), Watch flight card on the destination picture, Android trip widget times in amber monospace', [('targets/widgets/StayOddsWidgets.swift', r'private var tilesBody'), ('targets/watch/StayOddsWatchApp.swift', r'regionKey: store\.snapshot\.upcomingTrip\?\.regionKey'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'0xFFFFC45C')]),
    ('N29', 'Destination photos bundled everywhere: 75 region_<key>.jpg in the iOS widgets, Live Activity, Watch app, Watch complications and Android drawables; used when there is no hotel photo', [('assets/region-photos-native/region_thailand.jpg', None), ('assets/region-photos-native/region_region_europe.jpg', None), ('plugins/withStayOddsExtensions.js', r'REGION_PHOTO_FILES'), ('targets/widgets/StayOddsSnapshot.swift', r'func regionPhoto'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'region_'), ('targets/watch/StayOddsWatchApp.swift', r'SharedArtwork\.regionPhoto\(trip\.regionKey\)'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'fun regionArtFor'), ('lib/widgetSync.ts', r'regionalKeyForPlace')]),
    ('N30', 'Big map logo plates on iPhone: expo-maps patched to draw annotation icons at their own size (was a fixed 50 pt square that squashed them); bridge reports mapIconsFullSize', [('plugins/withExpoMapsIconSize.js', r'StayOdds: own size'), ('app.json', r'withExpoMapsIconSize'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'mapIconsFullSize'), ('components/LogoPinIcons.tsx', r'FULL_SIZE')]),
    ('N31', 'Hotel photos from the app itself: widgets, CarPlay, Live Activity and Watch take the hotel photos bundled in the app (copied as files, no download) on iOS and Android; Watch face rectangular complications show the photo on full-colour faces', [('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'cachesLocalImages'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'url\.isFileURL'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'cachesLocalImages'), ('lib/widgetSync.ts', r'bundledPhotoFile'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'struct FacePhoto')]),
    ('N32', 'Hotel Score widget arrows work on every widget: each widget steps through the shortlist on its own (keyed by its chosen hotel), even when a hotel was picked in Edit Widget; bigger 30 pt arrow buttons', [('targets/widgets/StayOddsWidgets.swift', r'enum PinnedCycle'), ('targets/widgets/StayOddsWidgets.swift', r'CycleShortlistIntent\(step: 1, widgetKey: entry\.widgetKey')]),
    ('N33', 'Big map logo plates for real: expo-maps built from source so the N30 patch is compiled in (build 32 used the prebuilt XCFramework and the plates were squashed); bridge says mapIconsFullSizeV2', [('package.json', r'"buildFromSource": \[[^\]]*"expo-maps"'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'mapIconsFullSizeV2'), ('plugins/withExpoMapsIconSize.js', r'StayOdds: own size')]),
    ('N34', 'Dynamic Island redo: airline logo (else hotel logo) inside the progress ring, two-line time (clock time big, live countdown small, fixed width so no "1:29:..."), photo ring uses a small copy so it is never blank, hotel brand logo in the expanded hotel island (N43 took it off the flight one) (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N35', 'Flighty-style pushed island countdown: Live Activity asks for a push token, the app registers the flight with Supabase (live-activity-push), the island shows big hours over minutes from 5-minute pushes and falls back to its own clock when pushes stop; aps-environment + frequent updates (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N36', 'Approved calm Live Activity (4 Dec 15:10): Lock Screen card with one header (bare airline mark + flight no.; no StayOdds key, Oliver 4 Dec), big route + landing flaps, plane progress bar, one time line; Dynamic Island: destination flag in the ring, gate when boarding, hours/minutes right, logos without plates in the expanded island', [('targets/widgets/StayOddsLiveActivity.swift', r'struct BareLogo'), ('targets/widgets/StayOddsLiveActivity.swift', r'struct PlaneBar'), ('targets/widgets/StayOddsLiveActivity.swift', r'm\.a\.destFlag'), ('targets/widgets/StayOddsLiveActivityAttributes.swift', r'destFlag'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'destFlag: str'), ('lib/regionFlags.ts', r'flagForRegion'), ('plugins/withStayOddsExtensions.js', r'stayodds-key\.png')]),
    ('N37', 'Apple-guideline widget pass (approved 4 Dec 15:20): text 11 pt and up in widgets, Live Activity and Watch; no StayOdds key, logo or wordmark at all in widgets or the Live Activity (Oliver 4 Dec); hotel and airline logos straight on the photo (BareMark); bigger names in the StandBy/CarPlay small widgets (photos kept); calm boarding card with the gate big', [('targets/widgets/StayOddsSnapshot.swift', r'public struct BareMark'), ('targets/widgets/StayOddsWidgets.swift', r'no logo in widgets'), ('targets/widgets/StayOddsLiveActivity.swift', r'the gate is the one big thing')]),
    ('N38', 'Siri / Action button / Spotlight shortcut "Start my trip on the Lock Screen" (Apple HIG: offer an App Shortcut that starts your Live Activity); the in-app on/off switch for the automatic trip countdown shipped by OTA on 4 Dec', [('targets/app/StayOddsAppIntents.swift', r'struct StartTripLiveActivityIntent'), ('targets/app/StayOddsAppIntents.swift', r'intent: StartTripLiveActivityIntent\(\)'), ('components/LiveActivitySwitch.tsx', r'setAutoLiveEnabled')]),
    ('N39', "Apple Maps logo + Legal link stay visible 10 pt above our glass sheets (Apple Maps terms + HIG Maps); expo-maps patched with safeAreaPadding fed by the app", [('plugins/withExpoMapsIconSize.js', r'StayOdds: legal inset'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'Function\("setMapBottomInset"\)'), ('lib/widgetSync.ts', r'export function setMapBottomInset'), ('components/TripsBuilderScreen.tsx', r'setMapBottomInset\('), ('app/(tabs)/(map)/map.tsx', r'setMapBottomInset\(')]),
    ('N40', 'Duo + no-truncation pass (4 Dec): hotel Live Activities (check-in / nights) with the hotel photo softly blurred behind the text, hours-and-minutes countdowns, airline logo on flight cards, narrower compact island; trip countdown widget shows the bare number; widgets never cut names with "..." (ViewThatFits / extra lines, film title falls back to the part before " | ")', [('targets/widgets/StayOddsLiveActivity.swift', r'blur\(radius: 5, opaque: true\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'StatusPill\(text: "\\\(odds\)%"\)'), ('targets/widgets/StayOddsWidgets.swift', r'struct BareCount'), ('targets/widgets/StayOddsWidgets.swift', r'func filmTitle'), ('targets/widgets/StayOddsSnapshot.swift', r'static var placeholderFlight'), ('targets/widgets/StayOddsWidgets.swift', r'sampleRegion: "maldives"')]),
    ('N41', 'Duo Dynamic Island (4 Dec): the punch-hole island is limited in width, so the slot under the ring carries the same information as the standard island (layout updated by N49: clock on top, time left below), "1h" over "29m" from pushes, the night count, the last hour\'s minutes, Landed; island ring photos sized by their short side, so they are sharp, not blurred', [('targets/widgets/StayOddsLiveActivity.swift', r'struct DuoShortTrailing'), ('targets/widgets/StayOddsLiveActivity.swift', r'func liveFill'), ('targets/widgets/StayOddsLiveActivity.swift', r'liveFill\(m\.photo, minPx: 150\)')]),
    ('N42', 'Watch Hotel Score complication (4 Dec): with nothing saved it said "Save a hotel" although two trips were planned; it now falls back to the best-scoring hotel of your next trip ("In 7 days · Iceland"), then the trip top pick, then the best near you, and never shows "Guests — · Critics —"', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'struct HotelPick'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r's\.allTrips\.compactMap')]),
    ('N43', 'Expanded flight island tidied (4 Dec): no airline logo squeezed under the photo ring and no hotel logo beside the hotel line; the flight code says the airline, the compact ring keeps its logo (N45 moved the hotel line) (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N44', 'Watch (4 Dec): the Hotel score complication shows your next trip\'s hotel (the one you\'re in now, else the next check-in: "Check-in in 5 days · Thailand"), swapping every half hour with the best hotel near you, with the hotel\'s brand logo on full-colour faces; the 180 hotel brand logos (and the 4 older photos for Bali and Bora Bora) are bundled in the Watch app and complications next to the 75 destination photos and 326 airline/aircraft logos; brand logo on the Watch stop page', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'static func nextTripStop'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'slot % 2 == 1'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'(?:SharedArtwork|WatchPhotos)\.logo\(top\?\.logoKey\)'), ('plugins/withStayOddsExtensions.js', r'const WATCH_COMPLICATION_FILES'), ('plugins/withStayOddsExtensions.js', r'\.\.\.REGION_PHOTO_FILES,\n  \.\.\.BRAND_LOGO_FILES,\n(  \.\.\.HOTEL_LOGO_FILES,\n)?\];'), ('targets/watch/StayOddsWatchApp.swift', r'SharedArtwork\.logo\(stop\.logoKey\)')]),
    ('N45', 'Expanded flight island (4 Dec): the hotel you land into sits on its own under the landing time, no hotel logo on flight islands (since N84, 9 Dec: as a "Your hotel" tile with its score)', [('targets/widgets/StayOddsLiveActivity.swift', r'IslandTile\("Your hotel"\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'no hotel logo on flight islands')]),
    ('N46', 'Expanded flight island (4 Dec): the "Lands in" / "Departs in" countdown big (24 pt) and the time at home big ("09:00" 22 pt, "at home" small)', [('targets/widgets/StayOddsLiveActivity.swift', r'the countdown and the time at home big'), ('targets/widgets/StayOddsLiveActivity.swift', r'size: m\.hasRoute \? 24 : 15')]),
    ('N47', 'Expanded flight island redesign (4 Dec): two columns of small label over one value: TG917 · DEMO / LHR → BKK, city over the 15:00 flaps, LANDS IN over the countdown, AT HOME over 09:00 (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N48', 'Compact island side by side (4 Dec): 15:00 clock beside the photo ring on the left, the live countdown on one line on the right (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N49', 'Duo narrow island (4 Dec): the countdown big on top as 1h over 29m (cut from the live timer), MIN in the last hour, the destination flag alone below (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N50', 'Duo island, same for the hotel check-in (4 Dec): time to check-in big on top (2h over 29m) with the flag below, like the flight, instead of the check-in clock "01 45"; "0h" (not a blank) when a countdown passes the hour between updates (island part replaced by N85 on 9 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct HMTimer')]),
    ('N51', 'Trip Countdown small widget: "42 DAYS TO GO" never cut to "TO..." (ViewThatFits: big count, smaller count, words under the count) (Oliver 5 Dec)', [('targets/widgets/StayOddsWidgets.swift', r'never get cut to "TO\.\.\."')]),
    ('N52', 'Watch complications stuck on the grey placeholder (Oliver 5 Dec): photos decoded once at 360 px and shared between the 13 timeline entries (WatchPhotos), so the extension stays inside the watchOS memory budget', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'enum WatchPhotos'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'WatchPhotos\.image\(photoKey')]),
    ('N53', 'Sharper brand logos (Oliver 5 Dec: Capella soft in the check-in Live Activity): 68 logos replaced with up to 180 px tall, 600 px wide versions (Wikimedia Commons and Wikipedia logo files + the Capella site SVG), reviewed by eye; widgets, Live Activity, Watch and Android pick them up from assets/brand-logos', [('assets/brand-logos/capella.png', None), ('scripts/logos/sources.json', r'"capella"')]),
    ('N54', 'Watch face photo complications (Oliver 5 Dec): photo rounded (16 pt) and filling the slot, logo and text 10 pt in from the sides so nothing sits under the corners, hotel logo 16 pt (was a 12 pt smudge), detail lines drop their last part instead of ending in "…"', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'RoundedRectangle\(cornerRadius: 16, style: \.continuous\)'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'\.padding\(\.horizontal, 10\)\.padding\(\.vertical, 6\)'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'BareMark\(image: logo, height: 16'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'struct FitLine: View'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'Color\.clear\n\s*\.overlay\(Image\(uiImage: img\)')]),
    ('N55', 'Hotel check-in island on the Duo (Oliver 5 Dec): hotel photo inset 8/10 pt from the expanded island\'s rounded top-left corner, flag in the narrow pill 17 pt and lifted 6 pt off its round end', [('targets/widgets/StayOddsLiveActivity.swift', r'\.padding\(\.leading, 8\)\.padding\(\.top, 10\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'Text\(flag\)\.font\(\.system\(size: 17\)\)\.lineLimit\(1\)\.fixedSize\(\)\.padding\(\.bottom, 6\)')]),
    ('N56', 'Scores in colour, no boxes (Oliver 5 Dec): watchlist, trip card, compare "+N pts ahead" widgets and the check-in Lock Screen card show the number in apricot with no coral capsule over the photo', [('targets/widgets/StayOddsWidgets.swift', r'N56 \(Oliver 5 Dec\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'N56 \(Oliver 5 Dec\): the score in colour')]),
    ('N56b', 'Scores without boxes, rest (Oliver 5 Dec): small/medium hotel widget percentage and the Live Activity photo badge are colour only (apricot on photo, coral on light), name wraps to 2 lines instead of truncating', [('targets/widgets/StayOddsWidgets.swift', r'onPhoto \? Brand\.apricot : Brand\.coral'), ('targets/widgets/StayOddsLiveActivity.swift', r'\.shadow\(color: \.black\.opacity\(0\.7\), radius: 2\)\s*\.padding\(6\)')]),
    ('N57', 'Watch complications stay under WidgetKit archival image limit (build 37 grey placeholders): photos fitted to 36k px, logos to 9k px', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'photoArea: Double = 36_000'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'logoArea: Double = 9_000'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'WatchPhotos\.logo\(top\?\.logoKey\)')]),
    ('N60', 'Hotel widget: one reason line instead of a score breakdown (Oliver 5 Dec): your stay, else award, else critics score, else nothing; no rings, no dashes, no repeated guest score', [('targets/widgets/StayOddsWidgets.swift', r'private func reason\(_ h: WidgetHotelSnapshot\)'), ('targets/widgets/StayOddsWidgets.swift', r'"You stayed · \\\(ours\)"')]),
    ('N61', 'Hotel widget text spaced out (Oliver 5 Dec): 8 pt above the reason line, 3 pt between name and place', [('targets/widgets/StayOddsWidgets.swift', r'N61: breathing room under the name')]),
    ('N62', 'Hotel widget score level with the name (Oliver 5 Dec): 34 pt score centred on the name + place block', [('targets/widgets/StayOddsWidgets.swift', r'N62 \(Oliver 5 Dec\)'), ('targets/widgets/StayOddsWidgets.swift', r'HStack\(alignment: \.center, spacing: 10\)')]),
    ('N63', 'Android widgets match tonight\'s iPhone changes (Oliver 5 Dec): score in apricot with no coral pill (card + rows), names wrap/auto-size instead of "…", pinned hotel shows one reason line instead of Guests/Critics', [('targets/android-widgets/res/layout/stayodds_widget_row.xml', r'android:textColor="#FF8C5A"'), ('targets/android-widgets/res/layout/stayodds_widget_card.xml', r'N56 \(Oliver 5 Dec\): the score in colour'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'"★ You stayed · \$ourStay"')]),
    ('N65', 'Watch Hotel score complication: choose any hotel (pinned, trip, saved, near you) in the face editor, like the phone widget (Oliver 5 Dec)', [(WATCHW, r'struct WatchSelectHotelIntent: WidgetConfigurationIntent'), (WATCHW, r'AppIntentConfiguration\(kind: kind, intent: WatchSelectHotelIntent'), (WATCHW, r'func recommendations\(\)')]),
    ('N64', 'Best odds near you widget (Oliver 5 Dec): the directions button has its own place at the end of each row instead of sitting on top of the hotel name', [('targets/widgets/StayOddsWidgets.swift', r'N64 \(Oliver 5 Dec\): the directions button sat on top of the name')]),
    ('N66', "Each hotel's own logo (258 checked independents) in the widgets, CarPlay, Live Activity, Watch, complications and Android widgets (Oliver 6 Dec)", [('plugins/withStayOddsExtensions.js', r'HOTEL_LOGO_FILES'), ('plugins/withStayOddsExtensions.js', r'logo_h_'), ('plugins/withStayOddsExtensions.js', r"'hotel-logos-hd', f"), (BRIDGE, r'Function\("hotelLogosV1"\)'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'Function\("hotelLogosV1"\)'), ('lib/widgetSync.ts', r'logo_h_\$\{hotelId')]),
    ('N67', "In-app rating prompt uses AppStore.requestReview(in:) on iOS 16+ (no deprecated SKStoreReviewController); JS rules ship by OTA (Oliver 7 Dec)", [('modules/stayodds-widget-bridge/ios/StayOddsNearby.swift', r'AppStore\.requestReview\(in: scene\)'), ('lib/storeReview.ts', r'APP_STORE_ID')]),
    ('N68', "On-device Apple Intelligence (Foundation Models, iOS 26+): aiStatus/aiGenerate in the bridge, FoundationModels weak-linked (Oliver 9 Dec)", [('modules/stayodds-widget-bridge/ios/StayOddsOnDeviceAI.swift', r'LanguageModelSession\(instructions:'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'AsyncFunction\("aiGenerate"\)'), ('modules/stayodds-widget-bridge/StayOddsWidgetBridge.podspec', r"'FoundationModels'"), ('lib/onDeviceAI.ts', r'aiGenerate')]),
    ('N69', "On-device Gemini Nano (ML Kit GenAI Prompt API 1.0.0) on Android: aiStatus/aiGenerate, minSdk override so Android 7 still installs (Oliver 9 Dec)", [('modules/stayodds-widget-bridge/android/build.gradle', r"com\.google\.mlkit:genai-prompt:1\.0\.0"), ('modules/stayodds-widget-bridge/android/src/main/AndroidManifest.xml', r'overrideLibrary="com\.google\.mlkit\.genai\.prompt, com\.google\.mlkit\.genai\.common"'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsOnDeviceAI.kt', r'Generation\.getClient\(\)'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'AsyncFunction\("aiGenerate"\)')]),
    ('N70', "Siri / Shortcuts \"Ask StayOdds\" App Intent (10th App Shortcut, Apple's maximum) opens Ask StayOdds with the spoken request (Oliver 9 Dec)", [('targets/app/StayOddsAppIntents.swift', r'struct AskStayOddsIntent: AppIntent'), ('targets/app/StayOddsAppIntents.swift', r'intent: AskStayOddsIntent\(\)'), ('app/(tabs)/(explore)/explore.tsx', r"params\.ask === '1'")]),
    ('N75', 'iPhone crash fix: expo-image never sets a NaN image position (TestFlight 1.3.0 (39) crash on the pricing screen, 9 Dec); expo-image built from source so the patch is used', [('plugins/withExpoImageSafeLayout.js', r'StayOdds: no NaN positions'), ('app.json', r'withExpoImageSafeLayout'), ('package.json', r'"expo-image"')]),
    ('N59', 'Hotel widget location wraps to 2 lines, never "Englefield Green, U…" (Oliver 5 Dec)', [('targets/widgets/StayOddsWidgets.swift', r'N59: two lines, never')]),
    ('N76', 'Android widgets: logo plates drawn whole with all corners rounded (Capella was cut off), no stray "·" before labels, no "…" label on 2x2, check-in on its own line, no half-clipped row, Near you rows skip the title hotel (Oliver, Pixel Fold 9 Dec)', [(ANDROIDW, r'internal fun logoPlate'), (ANDROIDW, r'"BEST NEAR YOU"'), (ANDROIDW, r'filter \{ it\.optString\("name"\) != topName \}')]),
    ('N77', 'Android on-device AI reports the real ML Kit status and error (type, error code, cause) instead of "device"/"failed", shown by the Home AI test card (Oliver, Pixel 11 Pro Fold 9 Dec)', [('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsOnDeviceAI.kt', r'private fun describe\(e: Throwable\)')]),
    ('N78', 'iPhone Hotel Score widget shows the hotel\'s own or brand logo top left, also when it steps through several hotels (the arrows used to take its place) (Oliver 9 Dec)', [('targets/widgets/StayOddsWidgets.swift', r'N78 \(Oliver 9 Dec: no hotel logos on his widget\)')]),
    ('N79', 'Watch: flight countdowns say "In 212 days" (not "5089:54:35" or "7mths 2days"), Near you and Shortlist rows show hotel logos, hotel page has a photo; iPhone flight widgets say "In 7 months" (Oliver 9 Dec)', [('targets/watch/StayOddsWatchApp.swift', r'N79 \(Oliver 9 Dec: Watch said "Departs in 5089:54:35"\)'), ('targets/watch/StayOddsWatchApp.swift', r'enum WatchThumb'), ('targets/widgets/StayOddsWidgets.swift', r'private struct LegWhen')]),
    ('N90', 'Large Trip Countdown no longer goes black on the day of a flight (live countdown under 24 h without fixedSize; Oliver 10 Dec, flying BA800)', [('targets/widgets/StayOddsWidgets.swift', r'N90: never \.fixedSize\(\) on the live relative text')]),
    ('N91', 'Android live flight notification: the plane on the progress bar points along the bar towards landing, not up (Oliver 10 Dec)', [('targets/android-widgets/res/drawable/stayodds_plane.xml', r'android:rotation="90"')]),
    ('N92', 'Android live flight notification follows the iPhone card: Departs 07:25 / to city / terminal, gate, seat before take-off; route and Lands in the air; Welcome to city after landing; airport-code badges at both ends; status-bar chip; refreshed every few minutes so the plane moves (Oliver 10 Dec)', [('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/LiveFlightTicker.kt', r'object LiveFlightTicker'), ('modules/stayodds-widget-bridge/android/src/main/AndroidManifest.xml', r'StayOddsLiveFlightReceiver'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'setShortCriticalText')]),
    ('N93', 'Live Activity: a stored boarding/before stage expires at departure, so the card shows In the air at the next push or refresh without opening the app (Oliver 11 Dec, BA800 stayed on boarding)', [('targets/widgets/StayOddsLiveActivity.swift', r'N93: a stored "boarding"')]),
    ('N94', 'Live Activity in the air: "left" shows the real departure (07:43 after a delay), the bar is a timer progress view that moves between updates, and "At home" only shows when home has a different clock (Oliver 11 Dec, BA800)', [('targets/widgets/StayOddsLiveActivity.swift', r'N94: when it really left'), ('targets/widgets/StayOddsLiveActivity.swift', r'N94: in the air the bar')]),
    ('N95', 'Watch Next leg complication follows the flight: in the air a moving progress bar/ring and lands-in timer, then your hotel and its score after landing; legs stay next until 3 h after landing (Oliver 11 Dec)', [('targets/watch-widgets/StayOddsWatchWidgets.swift', r'N95: in the air'), ('targets/widgets/StayOddsSnapshot.swift', r'N95: a leg stays')]),
    ('N96', 'Apple Watch Smart Stack: the Live Activity offers the small family (iOS 18) with its own layout (route, status, lands-in timer that fits, moving bar, hotel after landing) instead of the squashed island views (Oliver 11 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'struct WatchSmallLiveView'), ('targets/widgets/StayOddsWidgets.swift', r'StayOddsTripLiveActivityWithWatch\(\)')]),
    ('N97', 'Background location for the travel day: geofences round the arrival airport (leaving it moves the Lock Screen card to landed + "On the way to" the hotel, notification with directions) and the hotel (arriving ends the flight card, welcome notification), with the app closed; iOS region monitoring + Android geofencing, Always asked once after an explanation; last location kept for widgets offline (Oliver 11 Dec)', [('modules/stayodds-widget-bridge/ios/StayOddsNearby.swift', r'N97 travel-day fences'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'AsyncFunction\("setTripFences"\)'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/TripFences.kt', r'object TripFences'), ('modules/stayodds-widget-bridge/android/src/main/AndroidManifest.xml', r'StayOddsTripFenceReceiver')]),
    ('N98', 'Price-drop alerts with the app closed: the app hands its price alerts (and the price you paid, from + What I paid) to the phone, which checks each stay about every 12 hours in the background (iOS background refresh, Android WorkManager) and notifies when it is 5% and at least 10 lower; drops it announced are not announced again in the app (Oliver 11 Dec)', [('modules/stayodds-widget-bridge/ios/StayOddsPriceCheck.swift', r'enum StayOddsPriceCheck'), ('modules/stayodds-widget-bridge/expo-module.config.json', r'StayOddsPriceCheckAppDelegate'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'Function\("setPriceWatches"\)'), ('modules/stayodds-widget-bridge/StayOddsWidgetBridge.podspec', r"'BackgroundTasks'"), ('app.json', r'com\.stayodds\.app\.pricecheck'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/PriceCheck.kt', r'class PriceCheckWorker'), ('modules/stayodds-widget-bridge/android/build.gradle', r'androidx\.work:work-runtime-ktx'), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt', r'Function\("setPriceWatches"\)')]),
    ('N99', 'iPhone Home Screen flight widget follows the flight: In the air with a lands-in timer and a bar that moves by itself, then Landed with the arrival line for 3 h; redraws at take-off and landing. Also fixes two compile errors in the N96 Watch code (private LiveModel; no if/else in the widget list, so the Live Activity is iOS 18+ and the bridge skips iOS 17) (Oliver 11 Dec)', [('targets/widgets/StayOddsWidgets.swift', r'struct InAirLegView'), ('targets/widgets/StayOddsWidgets.swift', r'ProgressView\(timerInterval: dep\.\.\.arr'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct WatchSmallLiveView'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct LiveFamilySwitch'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'guard #available\(iOS 18\.0, \*\) else \{ return false \}')]),
    ('N100', 'One flight colour everywhere: green on time, amber 15+ min late, red 45+ or cancelled, also in the air (no blue). Live Activity line, plane and bags, the Home Screen in-air widget bar and the Watch flight bar match the app (Oliver 11 Dec)', [('targets/widgets/StayOddsLiveActivity.swift', r'if delay >= 45 \{ return LiveBrand\.bad \}'), ('targets/widgets/StayOddsLiveActivity.swift', r'tint\(m\.statusColor\)'), ('targets/widgets/StayOddsWidgets.swift', r'private let onTime = Color\(red: 0\.204'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'tint\(Color\(red: 0\.204, green: 0\.780, blue: 0\.435\)\)')]),
    ('N101', 'On-device translation (Apple Translation iOS 18+, ML Kit Android, free): taxi card translates the hotel name when the map has no local name; Local phrases pill and sheet on the Around you board', [('modules/stayodds-translate/ios/StayOddsTranslator.swift', r'\.translationTask\(configuration\)'), ('modules/stayodds-translate/ios/StayOddsTranslateModule.swift', r'Name\("StayOddsTranslate"\)'), ('modules/stayodds-translate/android/build.gradle', r'com\.google\.mlkit:translate:'), ('lib/translate.ts', r"requireOptionalNativeModule\('StayOddsTranslate'\)"), ('components/TaxiCard.tsx', r'translateMany\('), ('components/TentFlightView.native.tsx', r'<PhrasesPill')]),
    ('N102', 'Wake-up alarm on the bedside clock (AlarmKit iOS 26+, Clock app on Android)', [('modules/stayodds-alarm/ios/StayOddsAlarms.swift', r'AlarmManager\.shared'), ('modules/stayodds-alarm/android/src/main/java/com/stayodds/alarm/StayOddsAlarmModule.kt', r'AlarmClock\.ACTION_SET_ALARM'), ('plugins/withStayOddsWakeAlarm.js', r'NSAlarmKitUsageDescription'), ('app.json', r'withStayOddsWakeAlarm'), ('components/BedsideClock.tsx', r'Set a wake-up alarm')]),
    ('N103', 'Travel Focus filter: StayOdds widgets show only the current trip', [('targets/app/StayOddsAppIntents.swift', r'struct StayOddsTravelFocusFilter: SetFocusFilterIntent'), ('targets/widgets/StayOddsSnapshot.swift', r'func onlyCurrentTrip\(\)')]),
    ('N104', 'Visual Intelligence (iOS 26): point the camera or screenshot a hotel to see it in StayOdds', [('targets/app/StayOddsAppIntents.swift', r'struct StayOddsHotelVisualQuery: IntentValueQuery'), ('targets/app/StayOddsAppIntents.swift', r'struct OpenStayOddsHotelIntent: OpenIntent')]),
    ('N105', 'Look around: see the hotel entrance before you arrive (Apple Look Around iOS 16+; Google Street View on Android)', [('modules/stayodds-lookaround/ios/LookAroundService.swift', r'MKLookAroundSceneRequest'), ('lib/lookAround.ts', r"requireOptionalNativeModule\('StayOddsLookAround'\)"), ('components/HotelDetailContent.tsx', r'<LookAroundCard')]),
    ('N106', 'Home Screen quick actions (press and hold the icon): My trip, Around me, Search hotels, Rate Scout', [('modules/stayodds-quick-actions/ios/StayOddsQuickActionsAppDelegate.swift', r'performActionFor shortcutItem'), ('plugins/withStayOddsShortcutsAndScan.js', r'UIApplicationShortcutItems'), ('plugins/withStayOddsShortcutsAndScan.js', r'android\.app\.shortcuts'), ('app.json', r'withStayOddsShortcutsAndScan'), ('app/_layout.tsx', r'useQuickActions\(\)')]),
    ('N107', 'Scan a printed booking confirmation with the camera (VisionKit iOS 16+, Google document scanner on Android)', [('modules/stayodds-booking-import/ios/ConfirmationScanner.swift', r'DataScannerViewController\('), ('modules/stayodds-booking-import/android/build.gradle', r'play-services-mlkit-document-scanner'), ('plugins/withStayOddsShortcutsAndScan.js', r'NSCameraUsageDescription'), ('components/BookingImportModal.tsx', r'Scan a printed confirmation')]),
    ('N108', 'Plan together (SharePlay, iOS 15+): on a FaceTime call everyone sees the same trip live, hotels opened on one phone open on all, add hotels, a heart each. iPhone only', [('modules/stayodds-shareplay/ios/SharePlayCore.swift', r'struct PlanTripTogether: GroupActivity'), ('plugins/withSharePlay.js', r'com\.apple\.developer\.group-session'), ('app.json', r'withSharePlay'), ('lib/sharePlay.ts', r"requireOptionalNativeModule\('StayOddsSharePlay'\)"), ('components/TripsBuilderScreen.tsx', r'<SharePlayTripBar')]),
    ('N109', 'Flight board widget (iPhone small/medium + Android): next or current flight with airline logo, codes and times, countdown, arc with the plane, status and the hotel logo with its StayOdds %', [('targets/widgets/StayOddsWidgets.swift', r'struct FlightBoardWidget: Widget'), ('targets/widgets/StayOddsSnapshot.swift', r'public struct WidgetFlightBoard'), ('lib/widgetSync.ts', r'snapshot\.flightBoard = await flightBoardFor'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'class FlightBoardWidgetProvider'), ('plugins/withStayOddsExtensions.js', r'FlightBoardWidgetProvider')]),
    ('N110', 'Airport map after landing: Airport map pill zooms to the arrival terminal; Google indoor floor plans, Apple 3D buildings', [('components/TentFlightView.native.tsx', r'function AirportMapPill'), ('lib/airportTerminals.ts', r'export function terminalPoint')]),
    ('N111', 'Apple Watch taxi card and bedside clock, with a Taxi card complication', [('targets/watch/StayOddsWatchApp.swift', r'struct TaxiCardPage: View'), ('targets/watch/StayOddsWatchApp.swift', r'struct BedsideClockPage: View'), ('targets/watch-widgets/StayOddsWatchWidgets.swift', r'TaxiCardComplication\(\)'), ('lib/widgetSync.ts', r'buildWatchExtras\(')]),
    ('N112', 'Apple Wallet stay passes, signed by the wallet-pass Edge Function (key never in the app). iPhone only', [('modules/stayodds-wallet/ios/WalletPassPresenter.swift', r'PKAddPassesViewController\(pass: pass\)'), ('lib/walletPass.ts', r"requireOptionalNativeModule\('StayOddsWallet'\)"), ('components/TripsBuilderScreen.tsx', r'<WalletPassButton'), ('supabase/functions/wallet-pass/index.ts', r'createSigner\(forge')]),
    ('N113', 'App Clip: a stayodds.com hotel link, QR code or NFC tag opens a small native hotel card; the full app opens hotel links too', [('targets/clip/StayOddsClipApp.swift', r'SKOverlay\.AppClipConfiguration'), ('plugins/withStayOddsExtensions.js', r'application\.on-demand-install-capable'), ('app.json', r'"appclips:stayodds\.com"'), ('app.json', r'"targetName": "StayOddsClip"'), ('app/+native-intent.tsx', r'stayodds\\/')]),
    ('N114', 'Restart crash fix: react-native-worklets patched so an over-the-air restart no longer crashes', [('patches/react-native-worklets+0.13.0.patch', r'markRuntimeDead'), ('package.json', r'"postinstall": "patch-package"')]),
    ('N115', 'Directions inside the app: Apple Maps routes (drive/walk line, time, steps; transit time) on a map sheet with the hotel logo, OSRM on Android and older builds, small Start in Maps', [('modules/stayodds-directions/ios/DirectionsService.swift', r'calculateETA'), ('modules/stayodds-directions/ios/StayOddsDirectionsModule.swift', r'Name\("StayOddsDirections"\)'), ('lib/directionsRoute.ts', r"requireOptionalNativeModule\('StayOddsDirections'\)"), ('app/_layout.tsx', r'<DirectionsHost />')]),
    ('N116', 'Native extras installed: brightness, speech, calendar, notifications, store review, audio, network', [('package.json', r'"expo-brightness"'), ('package.json', r'"expo-speech"'), ('package.json', r'"expo-calendar"'), ('package.json', r'"expo-notifications"'), ('package.json', r'"expo-store-review"'), ('package.json', r'"expo-audio"'), ('package.json', r'"expo-network"'), ('app.json', r'"expo-calendar"'), ('app.json', r'"expo-notifications"'), ('app.json', r'"expo-audio"')]),
    ('N117', 'Taxi card at full brightness, bedside clock dimmed and kept awake', [('lib/screenBrightness.ts', r'export function useScreenBrightness'), ('components/TaxiCard.tsx', r'useScreenBrightness\(true, 1\)'), ('components/BedsideClock.tsx', r'useScreenBrightness\(true, 0\.08\)')]),
    ('N118', 'Read aloud: taxi card address and phrases in the local language', [('lib/speech.ts', r"optionalPackage<SpeechPkg>\('ExpoSpeech'"), ('components/TaxiCard.tsx', r'<SpeakButton'), ('components/PhrasesSheet.tsx', r'<SpeakButton')]),
    ('N119', 'Add to Calendar: stays and flights from the trip menu', [('lib/tripCalendar.ts', r'export async function addTripToCalendar'), ('components/TripsBuilderScreen.tsx', r'addTripToCalendar\(')]),
    ('N120', 'Notifications: banners and taps routed, asked once at the first dated trip, check-in day reminder', [('lib/localNotifications.ts', r'setNotificationHandler'), ('app/_layout.tsx', r'installNotificationRouting\(\)'), ('components/TripsBuilderScreen.tsx', r'askTripAlertsOnce')]),
    ('N121', 'Rating prompt after a happy moment (trip recap)', [('lib/nearby.ts', r'ExpoStoreReview'), ('components/TripRecap.tsx', r"noteGoodMoment\('trip-recap'\)")]),
    ('N122', 'Alarm chime on the bedside clock', [('lib/sounds.ts', r'chime-soft\.wav'), ('components/BedsideClock.tsx', r'playChime\(\)')]),
    ('N123', 'Offline helper for later features', [('lib/network.ts', r"optionalPackage<NetPkg>\('ExpoNetwork'")]),
    ('N124', 'Trip fences never write a null to UserDefaults (1.3.6 launch crash guard)', [('modules/stayodds-widget-bridge/ios/StayOddsNearby.swift', r'NSNumber'), ('lib/tripFences.ts', r'clean')]),
    ('N125', 'Widgets QA (12 Dec): large Watchlist rows fill the widget on dark bands with brand logos on white plates (Baros and Capella were almost invisible), Watchlist photo is the second hotel so it no longer repeats the Hotel Score photo, Latest Filmed Review "NEW FILM" on a coral pill (orange on a white building)', [('targets/widgets/StayOddsWidgets.swift', r'private struct LogoPlate'), ('targets/widgets/StayOddsWidgets.swift', r'N125: the photo behind the list'), ('targets/widgets/StayOddsWidgets.swift', r'LogoPlate\(logoKey: h\.logoKey, height: 17\)'), ('targets/widgets/StayOddsWidgets.swift', r'\.background\(Capsule\(\)\.fill\(Brand\.coral\)\)')]),
    ('N126', 'Launch screen status bar light on the dark navy splash (QA 12 Dec, iPhone 17: dark clock and battery on #0B1720). TO WRITE before the build: app.json expo.ios.infoPlist "UIStatusBarStyle": "UIStatusBarStyleLightContent" (the app sets its own style per screen once it runs)', [('app.json', r'"UIStatusBarStyle": "UIStatusBarStyleLightContent"')]),
    ('N80', 'Android Gemini Nano: keep rules so the shrunk release build leaves ML Kit GenAI whole, and the error code is read directly (R8 renamed the method the old code looked up) (Oliver 9 Dec, Pixel 11 Pro Fold)', [('modules/stayodds-widget-bridge/android/consumer-rules.pro', r'-keep class com\.google\.mlkit\.genai\.\*\*'), ('modules/stayodds-widget-bridge/android/build.gradle', r"consumerProguardFiles 'consumer-rules.pro'"), ('modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsOnDeviceAI.kt', r'as\? GenAiException')]),
    ('N81', 'Android trip widget: hotel rows fit under the real text size and the airline logo row, so the "Lands ..." line is no longer cut in half (Oliver 9 Dec, Pixel Fold)', [('targets/android-widgets/StayOddsAndroidWidgets.kt', r'N81 \(Oliver 9 Dec, Pixel Fold\)'), ('targets/android-widgets/StayOddsAndroidWidgets.kt', r'val logoRowDp = if \(nextLeg != null\) 40 else 0')]),
    ('N82', 'ML Kit actually starts in release builds: keep its ComponentRegistrar constructors (R8 removed them, so Gemini Nano threw NullPointerException on every phone and booking-import text recognition broke)', [('modules/stayodds-widget-bridge/android/consumer-rules.pro', r'-keep class \* implements com\.google\.firebase\.components\.ComponentRegistrar \{ public <init>\(\); \}')]),
    ('N83', 'Watch shows the departure time ("Departs 21:35 LHR · T5") above the landing time on the Travel list and the flight card (Oliver 9 Dec: it only showed when he lands)', [('targets/widgets/StayOddsSnapshot.swift', r'public var departingLine: String\?'), ('targets/watch/StayOddsWatchApp.swift', r'if let departing = fl\.departingLine'), ('targets/watch/StayOddsWatchApp.swift', r'if let departing = flight\.departingLine')]),
    ('N84', 'Live Activity journey design (Oliver 9 Dec): one layout from airport to hotel with a status-coloured edge (green on time, amber/red late, blue in the air), the big fact per stage (departs, gate, new time, route, baggage belt), tiles for terminal/gate/seat; hotel card with blurred photo, logo and photo tile; island ring and clock in the status colour, stage fact and tiles when held open; live gate/delay/belt from the flight API; morning check-in card', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct FlightJourneyLockScreen'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct HotelJourneyLockScreen'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct IslandTiles'), ('targets/widgets/StayOddsLiveActivityAttributes.swift', r'public var delayMinutes: Int\?'), ('modules/stayodds-widget-bridge/ios/StayOddsLiveActivityAttributes.swift', r'public var delayMinutes: Int\?'), ('modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift', r'st\.delayMinutes')]),
    ('N85', 'Dynamic Island, one design on every phone (Oliver 9 Dec, true-size mock-up promo-artwork/live-activity-mockups/island-true.png): destination flag in a status-coloured ring, one value in that colour (2h 10m, Gate B32, Late 45m, 1h 28m, Belt 7, check-in 2h 29m), side by side on the iPhone and stacked on the Duo; airline logos only in the held-open island (capped 100 pt) and on the Lock Screen', [('targets/widgets/StayOddsLiveActivity.swift', r'private struct FlagRing'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct IslandValue'), ('targets/widgets/StayOddsLiveActivity.swift', r'IslandValue\(m: m, vertical: true\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'private struct IslandPlate')]),
    ('N86', 'Held-open Dynamic Island = the Lock Screen card (Oliver 10 Dec, mock-ups promo-artwork/live-activity-mockups/one-design-no-bar-*.png): same big fact and three tiles for every flight stage and the hotel, logo and status beside the camera; no coloured edge on either', [('targets/widgets/StayOddsLiveActivity.swift', r'FlightJourneyLockScreen\(m: m, island: true\)'), ('targets/widgets/StayOddsLiveActivity.swift', r'HotelJourneyLockScreen\(m: m, island: true\)')]),
    ('N87', 'Share cards can be saved to Photos on iPhone: Photos permission line + Apple share sheet with Save Image (was Save to Files only)', [('app.json', r'"NSPhotoLibraryAddUsageDescription"'), (BRIDGE, r'Function\("canSaveImageToPhotos"\)'), ('lib/shareImage.ts', r'canSaveImageToPhotos'), ('components/ShareCardModal.tsx', r'shareImageFile'), ('components/TripShareCardModal.tsx', r'shareImageFile')]),
    ('N88', 'Island flag ring fills like a clock from take-off to landing (was always a full circle since N85)', [(LA, r'struct FlagRingStroke'), (LA, r'overlay \{ FlagRingStroke')]),
    ('N89', 'Island ring: airline logo on white when the destination has no flag (was a plane icon); flags for every country ship by OTA', [(LA, r'N89 \(Oliver 10 Dec\): no flag'), ('lib/regionFlags.ts', r'export function flagForCountry')]),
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


# ---------------------------------------------------------------------------------------------------------------
# PLATFORM LIMITS (Oliver, 4 Dec): every build is also checked against Apple's and Google's own rules, so nothing
# ships blank, cut off or failing. Each rule names its source. Add a rule whenever we learn a new limit.
# ---------------------------------------------------------------------------------------------------------------
LA = ROOT / 'targets/widgets/StayOddsLiveActivity.swift'
WIDGETS = [ROOT / 'targets/widgets/StayOddsWidgets.swift', ROOT / 'targets/widgets/StayOddsSnapshot.swift']


def img_px(path: Path):
    """width, height of a PNG or JPEG without extra libraries"""
    b = path.read_bytes()
    if b[:8] == b'\x89PNG\r\n\x1a\n':
        return int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big')
    i = 2
    while i < len(b):
        if b[i] != 0xFF:
            i += 1
            continue
        m = b[i + 1]
        if m in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(b[i + 7:i + 9], 'big'), int.from_bytes(b[i + 5:i + 7], 'big')
        i += 2 + int.from_bytes(b[i + 2:i + 4], 'big')
    return 0, 0


def platform_rules():
    out = []
    la = LA.read_text() if LA.exists() else ''
    body = re.sub(r'func liveFit.*?\n}\n|func liveLogo.*?\n', '', la, flags=re.S)
    # Apple ActivityKit: "image assets ... smaller or equal to the size of the presentation", else blank or no start
    raw = re.findall(r'SharedArtwork\.(?:logo|picture|bundled|cachedPhoto|regionPhoto)\(', body)
    raw = [r for r in raw if r]
    unfitted = [m.start() for m in re.finditer(r'SharedArtwork\.(logo|picture|bundled|cachedPhoto|regionPhoto)\(', body)
                if not re.search(r'liveFit\($', body[max(0, m.start() - 9):m.start()])]
    out.append(('Apple: Live Activity images no bigger than their presentation (all images go through liveFit)', not unfitted,
                f'{len(unfitted)} image(s) in StayOddsLiveActivity.swift not wrapped in liveFit()/liveLogo()'))
    # Apple HIG: compact and minimal must fit a 28 pt circle in landscape / Duo / two activities
    out.append(('Apple: compact island has a limited-width (28 pt) version', 'LimitedWidth {' in la and 'isDynamicIslandLimitedInWidth' in la,
                'compactTrailing is not wrapped in LimitedWidth'))
    # Apple: Lock Screen card is truncated above 160 pt; standard margin 14 pt
    heights = [int(h) for h in re.findall(r'\.frame\([^)]*height: (\d{3})', la)]
    out.append(('Apple: Lock Screen card no taller than 160 pt', all(h <= 160 for h in heights), f'fixed heights over 160 pt: {heights}'))
    # Apple: static + dynamic Live Activity data must stay under 4 KB: no big strings in the attributes
    attrs = (ROOT / ATTR).read_text() if (ROOT / ATTR).exists() else ''
    out.append(('Apple: Live Activity data under 4 KB (no arrays or data blobs in the attributes)', not re.search(r'var \w+: (?:\[|Data)', attrs),
                'attributes hold an array or Data'))
    # Bundled art sent to the extension: logos small enough for the compact island (157 px) once fitted; no photo
    # over 1200 px (widget memory: WidgetKit extensions are killed above ~30 MB)
    big = []
    for d, limit in (('assets/flight-logos', 400), ('assets/brand-logos', 600), ('assets/hotel-logos', 720), ('assets/hotel-logos-hd', 720), ('assets/region-photos-native', 1200)):
        for f in sorted((ROOT / d).glob('*')) if (ROOT / d).exists() else []:
            if f.suffix.lower() in ('.png', '.jpg', '.jpeg'):
                w, h = img_px(f)
                if max(w, h) > limit:
                    big.append(f'{f.name} {w}x{h} > {limit}px')
    out.append(('Widget extension art within size limits (logos ≤ 400-720 px, photos ≤ 1200 px)', not big, '; '.join(big[:6])))
    # Google: Android widgets RemoteViews bitmaps must stay under the binder limit (~1 MB): photos are scaled in code
    kt = (ROOT / 'targets/android-widgets/StayOddsAndroidWidgets.kt')
    ktxt = kt.read_text() if kt.exists() else ''
    ext = (ROOT / 'plugins/withStayOddsExtensions.js').read_text()
    out.append(('Google: hotel logos in drawable-nodpi (never scaled up by screen density)', "path.join(nodpiDest, f.dest)" in ext,
                'HOTEL_LOGO_FILES are copied into res/drawable (mdpi), so Android scales them up x3-4'))
    out.append(('Google: Android widget bitmaps scaled down before setImageViewBitmap (1 MB binder limit)',
                ('setImageViewBitmap' not in ktxt) or bool(re.search(r'createScaledBitmap|inSampleSize', ktxt)),
                'setImageViewBitmap used without createScaledBitmap / inSampleSize'))
    # Google widget quality guidelines (developer.android.com/docs/quality-guidelines/widget-quality)
    ares = ROOT / 'targets/android-widgets/res'
    infos = sorted((ares / 'xml').glob('widget_*_info.xml')) if ares.exists() else []
    nodesc = [f.name for f in infos if 'android:description' not in f.read_text()]
    out.append(('Google WD-4.4: every Android widget has a picker description', not nodesc, ', '.join(nodesc)))
    bg = (ares / 'drawable/stayodds_widget_bg.xml').read_text() if (ares / 'drawable/stayodds_widget_bg.xml').exists() else ''
    v31 = (ares / 'values-v31/stayodds_widget_dimens.xml')
    out.append(('Google WS-2: Android widgets use the system corner radius', '@dimen/stayodds_widget_radius' in bg and v31.exists() and 'system_app_widget_background_radius' in v31.read_text(), 'widget background radius is hard-coded'))
    lay = '\n'.join(f.read_text() for f in (ares / 'layout').glob('*.xml')) if ares.exists() else ''
    small_targets = re.findall(r'android:id="@\+id/widget_(?:prev|next)_btn"[^/]*?android:layout_(?:width|height)="(\d+)dp"', lay, re.S)
    out.append(('Google: widget buttons are 48 x 48 dp touch targets', all(int(v) >= 48 for v in small_targets), f'arrow sizes {small_targets}'))
    # Apple App Intents: an app can offer at most 10 App Shortcuts
    ai = ROOT / 'targets/app/StayOddsAppIntents.swift'
    n_sc = ai.read_text().count('AppShortcut(\n') + ai.read_text().count('AppShortcut(\r') if ai.exists() else 0
    n_sc = len(re.findall(r'^\s*AppShortcut\(', ai.read_text(), re.M)) if ai.exists() else 0
    out.append(('Apple: no more than 10 App Shortcuts', n_sc <= 10, f'{n_sc} App Shortcuts'))
    # Apple HIG widgets: "Begin a description with an action verb"
    descs = []
    for f in [ROOT / 'targets/widgets/StayOddsWidgets.swift', ROOT / 'targets/watch-widgets/StayOddsWatchWidgets.swift']:
        if f.exists():
            descs += re.findall(r'\.description\("([^"]+)"\)', f.read_text())
    verbs = ('See', 'Compare', 'Watch', 'Count', 'Find', 'Open', 'Track', 'Check', 'Get', 'Show', 'Browse', 'Plan', 'Follow')
    nonverb = [d for d in descs if not d.startswith(verbs)]
    out.append(('Apple: every widget description starts with an action verb', not nonverb, '; '.join(nonverb[:4])))
    # Apple HIG widgets: text at 11 pt or larger (reported, not blocking yet: the 4 Dec review lists the layouts to redo)
    small = 0
    for f in WIDGETS + [LA, ROOT / 'targets/watch-widgets/StayOddsWatchWidgets.swift']:
        if f.exists():
            small += sum(1 for v in re.findall(r'size: (\d+(?:\.\d+)?)', f.read_text()) if float(v) < 11)
    small_ios = 0
    for f in WIDGETS + [LA]:
        if f.exists():
            t = f.read_text()
            small_ios += sum(1 for v in re.findall(r'\.font\(\.system\(size: (\d+(?:\.\d+)?)', t) if float(v) < 11)
            # also catch `size: island ? 10.5 : 11` style ternaries (both branches)
            for a, b in re.findall(r'\.font\(\.system\(size: [^,?]+\? *(\d+(?:\.\d+)?) *: *(\d+(?:\.\d+)?)', t):
                small_ios += (float(a) < 11) + (float(b) < 11)
    out.append(('Apple: widget and Live Activity text 11 pt or larger (one 9.5 pt island countdown allowed)', small_ios <= 1, f'{small_ios} fixed sizes under 11 pt'))
    return out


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
    print('Platform limits (Apple and Google rules):')
    for title, ok, why in platform_rules():
        print(f"{'✓' if ok else '✗'}       {title}")
        if not ok:
            print(f'        {why}')
        bad += not ok
    print()
    print('ALL READY for the build' if not bad else f'{bad} item(s) NOT ready: write them (or get Oliver to drop them) before building')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
