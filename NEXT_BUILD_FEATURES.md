# StayOdds: every feature waiting for the next build

Made by `scripts/features-list.py` on 12 Dec 2026, 03:16 UTC from `scripts/verify-next-build.py`.
✓ = the code is in this repo (checked now). Nothing here is built until Oliver says go; run the check before any build.
Already built? = checked against the exact code of the builds on your devices (iPhone TestFlight 1.3.1 (41), Android internal testing 1.3.0 (7), local builds of fe5be9e / 0574643). Items marked ✓ there are working already and must not be redone; only **new** items need the next build.
Full notes for each item (what to test after the build) are in CLAUDE_HANDOVER.md under the same number.

**129 of 129 ready**

| # | Feature | Platform | Code | Already built? |
|---|---|---|---|---|
| N1 | Watch trip cards use each trip's own hotel photo | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N2 | Watch flight timer starts the iPhone Live Activity | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N3 | Smart Stack complications show the hotel/trip photo, brighter (dark only if no photo) | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N4 | Handoff for trips (Watch -> iPhone) | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N5 | Android Drive widget opens Google Maps navigation | Android | ✓ | ✓ in Android 1.3.3 |
| N5b | Android Drive widget registered | Android | ✓ | ✓ in Android 1.3.3 |
| N6 | Photo Watch complications | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N7 | Image library update + crash reports (EAS Observe) | Both | ✓ | ✓ in both builds |
| N8 | Dynamic Island compact: plane icon + short timer (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N9 | Live Activity: flight path, plane, destination photo | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N10 | Live Activity stages: boarding, landed, nights | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N10b | Live Activity: plain hotel check-in card | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N10c | Start the nights card on check-in day + Gate field (JS, after the build) | Both | ✓ | ✓ in both builds |
| N11 | Watch flight path (plane on a curve), linked to the iPhone | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N12 | Android progress-style live flight notification | Both | ✓ | ✓ in both builds |
| N13 | Store screenshots v3 + header ready to upload | Both | ✓ | ✓ in both builds |
| N14 | Version bumped past 1.2.0 (new runtime, so the new native code gets its own updates) | Both | ✓ | ✓ in both builds |
| N16 | Android widgets show the hotel brand logo (white plate), like iPhone | Android | ✓ | ✓ in Android 1.3.3 |
| N17 | Android widgets: bigger text on bigger widgets + hotel rows (score, name, logo) that fill the widget | Android | ✓ | ✓ in Android 1.3.3 |
| N18 | Price-drop alert notifications (notifyNow on iOS + Android; the app already shows drops on Home by OTA) | iPhone + Android | ✓ | ✓ in both builds |
| N19 | First launch waits up to 3 s for the newest design (updates.fallbackToCacheTimeout 3000) | Both | ✓ | ✓ in both builds |
| N20 | Flight Live Activity uses the destination country photo when there is no hotel photo | Both | ✓ | ✓ in both builds |
| N21 | Aircraft type with Boeing/Airbus/Embraer logo (flight editor, cards; Live Activity flight code) | Both | ✓ | ✓ in both builds |
| N22 | Airline + aircraft logos everywhere: iOS widgets (StandBy, CarPlay), Live Activity, Watch app + complications, Android widget + live notification | iPhone + Android | ✓ | ✓ in both builds |
| N23 | Airline logos in the app (323 airlines, Wikidata/Commons) on flight boards and leg cards; Club Med brand logo | Both | ✓ | ✓ in both builds |
| N24 | Trip planner maps: white plate with the hotel brand logo + StayOdds % for every stop (logoPins), not only the foldable/iPad Home maps | Both | ✓ | ✓ in both builds |
| N25 | Several pinned hotel widgets: each new Hotel Score widget takes a different pinned hotel (iOS currentConfigurations; Android per-widget hotel) | iPhone + Android | ✓ | ✓ in both builds |
| N26 | C+ Live Activity: full destination photo, departures board on dark glass with amber split-flaps (StayOdds key/wordmark later removed, N37), airline/aircraft/hotel logo plates; island photo ring + flaps (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N27 | C+ widgets: amber split-flap times/days (scores stay bold type), dark glass panels (key/wordmark later removed, N37), photo Next Flight widget (small + new medium), photo kept in CarPlay | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N28 | C+ extras: Shortlist medium as 3 photo tiles (logo + bold %), Watch flight card on the destination picture, Android trip widget times in amber monospace | iPhone + Android | ✓ | ✓ in both builds |
| N29 | Destination photos bundled everywhere: 75 region_<key>.jpg in the iOS widgets, Live Activity, Watch app, Watch complications and Android drawables; used when there is no hotel photo | iPhone + Android | ✓ | ✓ in both builds |
| N30 | Big map logo plates on iPhone: expo-maps patched to draw annotation icons at their own size (was a fixed 50 pt square that squashed them); bridge reports mapIconsFullSize | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N31 | Hotel photos from the app itself: widgets, CarPlay, Live Activity and Watch take the hotel photos bundled in the app (copied as files, no download) on iOS and Android; Watch face rectangular complications show the photo on full-colour faces | iPhone + Android | ✓ | ✓ in both builds |
| N32 | Hotel Score widget arrows work on every widget: each widget steps through the shortlist on its own (keyed by its chosen hotel), even when a hotel was picked in Edit Widget; bigger 30 pt arrow buttons | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N33 | Big map logo plates for real: expo-maps built from source so the N30 patch is compiled in (build 32 used the prebuilt XCFramework and the plates were squashed); bridge says mapIconsFullSizeV2 | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N34 | Dynamic Island redo: airline logo (else hotel logo) inside the progress ring, two-line time (clock time big, live countdown small, fixed width so no "1:29:..."), photo ring uses a small copy so it is never blank, hotel brand logo in the expanded hotel island (N43 took it off the flight one) (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N35 | Flighty-style pushed island countdown: Live Activity asks for a push token, the app registers the flight with Supabase (live-activity-push), the island shows big hours over minutes from 5-minute pushes and falls back to its own clock when pushes stop; aps-environment + frequent updates (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N36 | Approved calm Live Activity (4 Dec 15:10): Lock Screen card with one header (bare airline mark + flight no.; no StayOdds key, Oliver 4 Dec), big route + landing flaps, plane progress bar, one time line; Dynamic Island: destination flag in the ring, gate when boarding, hours/minutes right, logos without plates in the expanded island | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N37 | Apple-guideline widget pass (approved 4 Dec 15:20): text 11 pt and up in widgets, Live Activity and Watch; no StayOdds key, logo or wordmark at all in widgets or the Live Activity (Oliver 4 Dec); hotel and airline logos straight on the photo (BareMark); bigger names in the StandBy/CarPlay small widgets (photos kept); calm boarding card with the gate big | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N38 | Siri / Action button / Spotlight shortcut "Start my trip on the Lock Screen" (Apple HIG: offer an App Shortcut that starts your Live Activity); the in-app on/off switch for the automatic trip countdown shipped by OTA on 4 Dec | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N39 | Apple Maps logo + Legal link stay visible 10 pt above our glass sheets (Apple Maps terms + HIG Maps); expo-maps patched with safeAreaPadding fed by the app | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N40 | Duo + no-truncation pass (4 Dec): hotel Live Activities (check-in / nights) with the hotel photo softly blurred behind the text, hours-and-minutes countdowns, airline logo on flight cards, narrower compact island; trip countdown widget shows the bare number; widgets never cut names with "..." (ViewThatFits / extra lines, film title falls back to the part before " / ") | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N41 | Duo Dynamic Island (4 Dec): the punch-hole island is limited in width, so the slot under the ring carries the same information as the standard island (layout updated by N49: clock on top, time left below), "1h" over "29m" from pushes, the night count, the last hour's minutes, Landed; island ring photos sized by their short side, so they are sharp, not blurred | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N42 | Watch Hotel Score complication (4 Dec): with nothing saved it said "Save a hotel" although two trips were planned; it now falls back to the best-scoring hotel of your next trip ("In 7 days · Iceland"), then the trip top pick, then the best near you, and never shows "Guests — · Critics —" | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N43 | Expanded flight island tidied (4 Dec): no airline logo squeezed under the photo ring and no hotel logo beside the hotel line; the flight code says the airline, the compact ring keeps its logo (N45 moved the hotel line) (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N44 | Watch (4 Dec): the Hotel score complication shows your next trip's hotel (the one you're in now, else the next check-in: "Check-in in 5 days · Thailand"), swapping every half hour with the best hotel near you, with the hotel's brand logo on full-colour faces; the 180 hotel brand logos (and the 4 older photos for Bali and Bora Bora) are bundled in the Watch app and complications next to the 75 destination photos and 326 airline/aircraft logos; brand logo on the Watch stop page | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N45 | Expanded flight island (4 Dec): the hotel you land into sits on its own under the landing time, no hotel logo on flight islands (since N84, 9 Dec: as a "Your hotel" tile with its score) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N46 | Expanded flight island (4 Dec): the "Lands in" / "Departs in" countdown big (24 pt) and the time at home big ("09:00" 22 pt, "at home" small) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N47 | Expanded flight island redesign (4 Dec): two columns of small label over one value: TG917 · DEMO / LHR → BKK, city over the 15:00 flaps, LANDS IN over the countdown, AT HOME over 09:00 (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N48 | Compact island side by side (4 Dec): 15:00 clock beside the photo ring on the left, the live countdown on one line on the right (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N49 | Duo narrow island (4 Dec): the countdown big on top as 1h over 29m (cut from the live timer), MIN in the last hour, the destination flag alone below (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N50 | Duo island, same for the hotel check-in (4 Dec): time to check-in big on top (2h over 29m) with the flag below, like the flight, instead of the check-in clock "01 45"; "0h" (not a blank) when a countdown passes the hour between updates (island part replaced by N85 on 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N51 | Trip Countdown small widget: "42 DAYS TO GO" never cut to "TO..." (ViewThatFits: big count, smaller count, words under the count) (Oliver 5 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N52 | Watch complications stuck on the grey placeholder (Oliver 5 Dec): photos decoded once at 360 px and shared between the 13 timeline entries (WatchPhotos), so the extension stays inside the watchOS memory budget | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N53 | Sharper brand logos (Oliver 5 Dec: Capella soft in the check-in Live Activity): 68 logos replaced with up to 180 px tall, 600 px wide versions (Wikimedia Commons and Wikipedia logo files + the Capella site SVG), reviewed by eye; widgets, Live Activity, Watch and Android pick them up from assets/brand-logos | Both | ✓ | ✓ in both builds |
| N54 | Watch face photo complications (Oliver 5 Dec): photo rounded (16 pt) and filling the slot, logo and text 10 pt in from the sides so nothing sits under the corners, hotel logo 16 pt (was a 12 pt smudge), detail lines drop their last part instead of ending in "…" | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N55 | Hotel check-in island on the Duo (Oliver 5 Dec): hotel photo inset 8/10 pt from the expanded island's rounded top-left corner, flag in the narrow pill 17 pt and lifted 6 pt off its round end | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N56 | Scores in colour, no boxes (Oliver 5 Dec): watchlist, trip card, compare "+N pts ahead" widgets and the check-in Lock Screen card show the number in apricot with no coral capsule over the photo | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N56b | Scores without boxes, rest (Oliver 5 Dec): small/medium hotel widget percentage and the Live Activity photo badge are colour only (apricot on photo, coral on light), name wraps to 2 lines instead of truncating | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N57 | Watch complications stay under WidgetKit archival image limit (build 37 grey placeholders): photos fitted to 36k px, logos to 9k px | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N59 | Hotel widget location wraps to 2 lines, never "Englefield Green, U…" (Oliver 5 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N60 | Hotel widget: one reason line instead of a score breakdown (Oliver 5 Dec): your stay, else award, else critics score, else nothing; no rings, no dashes, no repeated guest score | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N61 | Hotel widget text spaced out (Oliver 5 Dec): 8 pt above the reason line, 3 pt between name and place | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N62 | Hotel widget score level with the name (Oliver 5 Dec): 34 pt score centred on the name + place block | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N63 | Android widgets match tonight's iPhone changes (Oliver 5 Dec): score in apricot with no coral pill (card + rows), names wrap/auto-size instead of "…", pinned hotel shows one reason line instead of Guests/Critics | Android | ✓ | ✓ in Android 1.3.3 |
| N64 | Best odds near you widget (Oliver 5 Dec): the directions button has its own place at the end of each row instead of sitting on top of the hotel name | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N65 | Watch Hotel score complication: choose any hotel (pinned, trip, saved, near you) in the face editor, like the phone widget (Oliver 5 Dec) | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N66 | Each hotel's own logo (258 checked independents) in the widgets, CarPlay, Live Activity, Watch, complications and Android widgets (Oliver 6 Dec) | iPhone + Android | ✓ | ✓ in both builds |
| N67 | In-app rating prompt uses AppStore.requestReview(in:) on iOS 16+ (no deprecated SKStoreReviewController); JS rules ship by OTA (Oliver 7 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N68 | On-device Apple Intelligence (Foundation Models, iOS 26+): aiStatus/aiGenerate in the bridge, FoundationModels weak-linked (Oliver 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N69 | On-device Gemini Nano (ML Kit GenAI Prompt API 1.0.0) on Android: aiStatus/aiGenerate, minSdk override so Android 7 still installs (Oliver 9 Dec) | Android | ✓ | ✓ in Android 1.3.3 |
| N70 | Siri / Shortcuts "Ask StayOdds" App Intent (10th App Shortcut, Apple's maximum) opens Ask StayOdds with the spoken request (Oliver 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N75 | iPhone crash fix: expo-image never sets a NaN image position (TestFlight 1.3.0 (39) crash on the pricing screen, 9 Dec); expo-image built from source so the patch is used | Both | ✓ | ✓ in both builds |
| N76 | Android widgets: logo plates drawn whole with all corners rounded (Capella was cut off), no stray "·" before labels, no "…" label on 2x2, check-in on its own line, no half-clipped row, Near you rows skip the title hotel (Oliver, Pixel Fold 9 Dec) | Android | ✓ | ✓ in Android 1.3.3 |
| N77 | Android on-device AI reports the real ML Kit status and error (type, error code, cause) instead of "device"/"failed", shown by the Home AI test card (Oliver, Pixel 11 Pro Fold 9 Dec) | Android | ✓ | ✓ in Android 1.3.3 |
| N78 | iPhone Hotel Score widget shows the hotel's own or brand logo top left, also when it steps through several hotels (the arrows used to take its place) (Oliver 9 Dec) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N79 | Watch: flight countdowns say "In 212 days" (not "5089:54:35" or "7mths 2days"), Near you and Shortlist rows show hotel logos, hotel page has a photo; iPhone flight widgets say "In 7 months" (Oliver 9 Dec) | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N80 | Android Gemini Nano: keep rules so the shrunk release build leaves ML Kit GenAI whole, and the error code is read directly (R8 renamed the method the old code looked up) (Oliver 9 Dec, Pixel 11 Pro Fold) | Android | ✓ | ✓ in Android 1.3.3 |
| N81 | Android trip widget: hotel rows fit under the real text size and the airline logo row, so the "Lands ..." line is no longer cut in half (Oliver 9 Dec, Pixel Fold) | Android | ✓ | ✓ in Android 1.3.3 |
| N82 | ML Kit actually starts in release builds: keep its ComponentRegistrar constructors (R8 removed them, so Gemini Nano threw NullPointerException on every phone and booking-import text recognition broke) | Android | ✓ | ✓ in Android 1.3.3 |
| N83 | Watch shows the departure time ("Departs 21:35 LHR · T5") above the landing time on the Travel list and the flight card (Oliver 9 Dec: it only showed when he lands) | iPhone / Watch | ✓ | ✓ in iPhone 1.3.2 |
| N84 | Live Activity journey design (Oliver 9 Dec): one layout from airport to hotel with a status-coloured edge (green on time, amber/red late, blue in the air), the big fact per stage (departs, gate, new time, route, baggage belt), tiles for terminal/gate/seat; hotel card with blurred photo, logo and photo tile; island ring and clock in the status colour, stage fact and tiles when held open; live gate/delay/belt from the flight API; morning check-in card | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N85 | Dynamic Island, one design on every phone (Oliver 9 Dec, true-size mock-up promo-artwork/live-activity-mockups/island-true.png): destination flag in a status-coloured ring, one value in that colour (2h 10m, Gate B32, Late 45m, 1h 28m, Belt 7, check-in 2h 29m), side by side on the iPhone and stacked on the Duo; airline logos only in the held-open island (capped 100 pt) and on the Lock Screen | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N86 | Held-open Dynamic Island = the Lock Screen card (Oliver 10 Dec, mock-ups promo-artwork/live-activity-mockups/one-design-no-bar-*.png): same big fact and three tiles for every flight stage and the hotel, logo and status beside the camera; no coloured edge on either | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N87 | Share cards can be saved to Photos on iPhone: Photos permission line + Apple share sheet with Save Image (was Save to Files only) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N88 | Island flag ring fills like a clock from take-off to landing (was always a full circle since N85) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N89 | Island ring: airline logo on white when the destination has no flag (was a plane icon); flags for every country ship by OTA | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N90 | Large Trip Countdown no longer goes black on the day of a flight (live countdown under 24 h without fixedSize; Oliver 10 Dec, flying BA800) | iPhone | ✓ | ✓ in iPhone 1.3.2 |
| N91 | Android live flight notification: the plane on the progress bar points along the bar towards landing, not up (Oliver 10 Dec) | Android | ✓ | ✓ in Android 1.3.3 |
| N92 | Android live flight notification follows the iPhone card: Departs 07:25 / to city / terminal, gate, seat before take-off; route and Lands in the air; Welcome to city after landing; airport-code badges at both ends; status-bar chip; refreshed every few minutes so the plane moves (Oliver 10 Dec) | Android | ✓ | ✓ in Android 1.3.3 |
| N93 | Live Activity: a stored boarding/before stage expires at departure, so the card shows In the air at the next push or refresh without opening the app (Oliver 11 Dec, BA800 stayed on boarding) | iPhone | ✓ | **new** |
| N94 | Live Activity in the air: "left" shows the real departure (07:43 after a delay), the bar is a timer progress view that moves between updates, and "At home" only shows when home has a different clock (Oliver 11 Dec, BA800) | iPhone | ✓ | **new** |
| N95 | Watch Next leg complication follows the flight: in the air a moving progress bar/ring and lands-in timer, then your hotel and its score after landing; legs stay next until 3 h after landing (Oliver 11 Dec) | iPhone / Watch | ✓ | **new** |
| N96 | Apple Watch Smart Stack: the Live Activity offers the small family (iOS 18) with its own layout (route, status, lands-in timer that fits, moving bar, hotel after landing) instead of the squashed island views (Oliver 11 Dec) | iPhone | ✓ | **new** |
| N97 | Background location for the travel day: geofences round the arrival airport (leaving it moves the Lock Screen card to landed + "On the way to" the hotel, notification with directions) and the hotel (arriving ends the flight card, welcome notification), with the app closed; iOS region monitoring + Android geofencing, Always asked once after an explanation; last location kept for widgets offline (Oliver 11 Dec) | iPhone + Android | ✓ | **new** |
| N98 | Price-drop alerts with the app closed: the app hands its price alerts (and the price you paid, from + What I paid) to the phone, which checks each stay about every 12 hours in the background (iOS background refresh, Android WorkManager) and notifies when it is 5% and at least 10 lower; drops it announced are not announced again in the app (Oliver 11 Dec) | iPhone + Android | ✓ | **new** |
| N99 | iPhone Home Screen flight widget follows the flight: In the air with a lands-in timer and a bar that moves by itself, then Landed with the arrival line for 3 h; redraws at take-off and landing. Also fixes two compile errors in the N96 Watch code (private LiveModel; no if/else in the widget list, so the Live Activity is iOS 18+ and the bridge skips iOS 17) (Oliver 11 Dec) | iPhone | ✓ | **new** |
| N100 | One flight colour everywhere: green on time, amber 15+ min late, red 45+ or cancelled, also in the air (no blue). Live Activity line, plane and bags, the Home Screen in-air widget bar and the Watch flight bar match the app (Oliver 11 Dec) | iPhone / Watch | ✓ | **new** |
| N101 | On-device translation (Apple Translation iOS 18+, ML Kit Android, free): taxi card translates the hotel name when the map has no local name; Local phrases pill and sheet on the Around you board | iPhone + Android | ✓ | **new** |
| N102 | Wake-up alarm on the bedside clock (AlarmKit iOS 26+, Clock app on Android) | iPhone + Android | ✓ | **new** |
| N103 | Travel Focus filter: StayOdds widgets show only the current trip | iPhone | ✓ | **new** |
| N104 | Visual Intelligence (iOS 26): point the camera or screenshot a hotel to see it in StayOdds | iPhone | ✓ | **new** |
| N105 | Look around: see the hotel entrance before you arrive (Apple Look Around iOS 16+; Google Street View on Android) | iPhone | ✓ | **new** |
| N106 | Home Screen quick actions (press and hold the icon): My trip, Around me, Search hotels, Rate Scout | iPhone | ✓ | **new** |
| N107 | Scan a printed booking confirmation with the camera (VisionKit iOS 16+, Google document scanner on Android) | iPhone + Android | ✓ | **new** |
| N108 | Plan together (SharePlay, iOS 15+): on a FaceTime call everyone sees the same trip live, hotels opened on one phone open on all, add hotels, a heart each. iPhone only | iPhone | ✓ | **new** |
| N109 | Flight board widget (iPhone small/medium + Android): next or current flight with airline logo, codes and times, countdown, arc with the plane, status and the hotel logo with its StayOdds % | iPhone + Android | ✓ | **new** |
| N110 | Airport map after landing: Airport map pill zooms to the arrival terminal; Google indoor floor plans, Apple 3D buildings | Both | ✓ | **new** |
| N111 | Apple Watch taxi card and bedside clock, with a Taxi card complication | iPhone / Watch | ✓ | **new** |
| N112 | Apple Wallet stay passes, signed by the wallet-pass Edge Function (key never in the app). iPhone only | iPhone | ✓ | **new** |
| N113 | App Clip: a stayodds.com hotel link, QR code or NFC tag opens a small native hotel card; the full app opens hotel links too | iPhone | ✓ | **new** |
| N114 | Restart crash fix: react-native-worklets patched so an over-the-air restart no longer crashes | Both | ✓ | **new** |
| N115 | Directions inside the app: Apple Maps routes (drive/walk line, time, steps; transit time) on a map sheet with the hotel logo, OSRM on Android and older builds, small Start in Maps | iPhone | ✓ | **new** |
| N116 | Native extras installed: brightness, speech, calendar, notifications, store review, audio, network | Both | ✓ | **new** |
| N117 | Taxi card at full brightness, bedside clock dimmed and kept awake | Both | ✓ | **new** |
| N118 | Read aloud: taxi card address and phrases in the local language | Both | ✓ | **new** |
| N119 | Add to Calendar: stays and flights from the trip menu | Both | ✓ | **new** |
| N120 | Notifications: banners and taps routed, asked once at the first dated trip, check-in day reminder | Both | ✓ | **new** |
| N121 | Rating prompt after a happy moment (trip recap) | Both | ✓ | **new** |
| N122 | Alarm chime on the bedside clock | Both | ✓ | **new** |
| N123 | Offline helper for later features | Both | ✓ | **new** |
| N124 | Trip fences never write a null to UserDefaults (1.3.6 launch crash guard) | iPhone | ✓ | **new** |
| N125 | Widgets QA (12 Dec): large Watchlist rows fill the widget on dark bands with brand logos on white plates (Baros and Capella were almost invisible), Watchlist photo is the second hotel so it no longer repeats the Hotel Score photo, Latest Filmed Review "NEW FILM" on a coral pill (orange on a white building) | iPhone | ✓ | **new** |
| N126 | Launch screen status bar light on the dark navy splash (QA 12 Dec, iPhone 17: dark clock and battery on #0B1720). TO WRITE before the build: app.json expo.ios.infoPlist "UIStatusBarStyle": "UIStatusBarStyleLightContent" (the app sets its own style per screen once it runs) | Both | ✓ | **new** |
| N127 | Watch QA (12 Dec): flight card "Departs in"/"Lands in" in white with a shadow on a darker fade; Taxi card uses the demo trip when it is the only trip (said "Add a trip" while the demo showed); bedside clock hides the system time that repeated the big clock; Near you rows on the hotel photo (else its country photo); Emirates as its wide wordmark on the Watch flight card and widgets (assets/flight-logos/airline_ek.png, was a tiny red square) | iPhone / Watch | ✓ | **new** |
| N128 | Permission texts device-neutral: location (and calendar) data "stays on your device", not "phone" (iPad QA 12 Dec), in app.json and all 11 InfoPlist locales | Both | ✓ | **new** |
| N129 | Widget countdown agrees with the app (QA 12 Dec): flight widgets say "Flight in 209 days" in calendar days to the flight's day, whole days under a year (said "In 7 months"); the trip Lock Screen widget says "Trip starts in 210 days" | iPhone | ✓ | **new** |
| N130 | Watch crash fix (QA 12 Dec, found before 1.3.8 shipped): the Taxi card's "Other hotels" button moved from the toolbar into the card (a toolbar item there closed the app whenever a trip had more than one hotel); bedside clock in its own NavigationStack with the demo trip (said "Add a trip"); Near you uses the country photo once only | iPhone / Watch | ✓ | **new** |
| N134 | Tent vs book from gravity (1.3.9, Oliver's real Duo 12 Dec: a tent reported exactly like a book fold, so the boards never opened): expo-sensors DeviceMotion added; useFoldablePosture decides from the share of gravity along the hinge axis (over 0.6 g book, under 0.4 g tent / tabletop; device y on the Duo, screen axes from the display rotation on Android), window rule only without a reading; fold counts from 15-170 degrees, over 190 or partiallyOpen; tent hint shows the gravity reading | Both | ✓ | **new** |

## Already on phones by update (switch fully on with the build where noted)

- Map logo plates are real map pins: components/LogoPinIcons.tsx draws each white plate (brand logo, name, %) off screen, captures it with react-native-view-shot and gives it to expo-maps as the annotation/marker icon (anchor at the tip), so plates no longer dri…
- Rate Scout on hotel pages: checks the app's free live-rate lookup for 6 weekly start dates (3/4/5/7 nights) and lists them cheapest first; works on every phone; the AI one-line summary appears only once N68/N69 are in.
- N71 booking import: when the normal reader finds no hotel stay in a pasted/shared confirmation, on-device AI reads it; every date it returns must be written in the email, the booking ref must appear in it and the hotel name must be in it. N72 price-drop alerts…
