# Test plan: changes made on 19 Dec 2026 (cloud chat while Oliver flew TOS → WAW → LHR)

For Claude Code on Oliver's Mac. Everything below went out as over-the-air updates on branch
`app-duo-foldables-and-website-parity` (commits eb08750 → bf4d04e), except the items marked **NEXT BUILD**, which need
native code and are rows N176 and N177 in `scripts/verify-next-build.py`. Two server changes went live on Supabase
(`flight-status` and `live-activity-push`, repo spinstorms/uncharted-itinerary-live, main).

Test every item on **iPhone (incl. iPhone Duo folded and open) and Android (Pixel Fold folded and open)**. The app code
is shared, so a difference between the two is a bug. Oliver's rule: fix the general rule, never a one-off for one flight.

Steps for you:
1. `git pull` both repos. `npx tsc --noEmit` and `npx eslint` on the files listed below (they passed in the cloud).
2. `python3 scripts/verify-next-build.py`: everything must be ✓ (it was, including N176 and N177).
3. Build locally for the simulator / emulator (NOT an EAS cloud build) and check the native items N176 and N177 compile:
   `targets/watch-widgets/StayOddsWatchWidgets.swift` and `targets/wear/.../ComplicationServices.kt` were edited without a compiler.
4. Work through the checks below and tick them off here. Fix anything that fails and ship it as OTA (append to ota.txt).

---

## 1. Flights land in the right part of a trip (every trip, every flight)
Files: `lib/legSlots.ts` (new), `lib/flightTrips.ts` (`matchTrip`), `lib/demoTrip.ts` (`readTripMeta` tidies),
`components/TripsBuilderScreen.tsx` (effect after `hotelById` saves the tidy).
- [ ] A trip that started on day 1 with one hotel: add a flight on day 2 out of that city → goes in **Going home**, not Getting there.
- [ ] Add the connection (e.g. WAW → LHR after TOS → WAW): it joins the same journey ("LO 492 + LO 1285").
- [ ] A journey saved earlier in Getting there that leaves from by the hotel moves to Going home by itself on next open (no data lost).
- [ ] A real flight there (lands by the hotel, on the first day) stays in Getting there.
- [ ] Unit check (esbuild harness used in the cloud): `tidyLegSlots` with and without stay positions; `airportTown('WAW')` = Warsaw, `JFK` = New York.

## 2. "Start a new trip" option when adding a flight
File: `components/FlightsScreen.tsx` (AddMyFlightSheet).
- [ ] Checkbox "Start a new trip with this flight": the flight becomes its own trip named "<town> to <town>".
- [ ] "New trip" chip in the which-trip chooser; "Start a new trip" in the add/replace alert.
- [ ] New strings translated (lib/i18n-dict.json) in every app language.

## 3. Weather for connection and landing cities
Files: `components/trips/TripWeatherCard.tsx` (`journeyWeatherStops`), `lib/weatherDetail.ts` (`WxStopInput.flight`),
`components/weather/TripWeatherScreen.tsx` (`stayLabel`), TripsBuilderScreen and FlightsScreen weather buttons.
- [ ] Trip with TOS → WAW → LHR: weather card and page list Tromsø, Warsaw ("LO 492 lands 18:50") and London, in date order.
- [ ] A destination within 80 km of a hotel isn't listed twice; past legs drop off.

## 4. Live Activity gate (iOS) and server look-ups
App: `lib/liveFlight.ts` (auto path adopts a running card), `lib/widgetSync.ts` (`adoptRunningFlightLive`).
Server: `live-activity-push` keeps push-to-start rows as kind "sent" and fills flight number/date in `register` and `tick` (`enrichFromStart`).
- [ ] A card Apple starts by push-to-start gets the gate within 5 minutes, with the app closed.
- [ ] Opening the app with such a card running fills the gate at once and registers full state.
- [ ] Android ongoing flight notification shows the gate too (it is started by the app and updated over FCM via `register_android`).

## 5. Trip flight cards open the flight details
Files: `components/TripBagsCard.tsx`, `components/TripBookView.tsx`.
- [ ] Tap the airline card under Your bags → Flights screen for that flight. Same for flight rows in the open-book view.
- [ ] Route and landing text wrap to two lines instead of cutting off.

## 6. Trip map buttons
File: `components/TripRouteMap.native.tsx`.
- [ ] Folded screen / phone: two round icon buttons (navigate arrow = back to hotel, compass = what's around you), no words.
- [ ] Open Duo / Pixel Fold / iPad (window ≥ 700 pt): same buttons with their words. VoiceOver/TalkBack read full names.

## 7. Passport globe
File: `components/PassportGlobe.native.tsx`.
- [ ] Glowing route lines (wide soft line under a bright one) on iPhone AND Android.
- [ ] Country flags shown while ≤ 8 countries and ≤ 14 routes; past that only lines and airport dots.

## 8. Past flights can be added
Files: `components/FlightsScreen.tsx` (DateCalendar two years back, prefill keeps past dates, "Add it by flight number" link),
`lib/familyFlights.ts` (`parseFlightDate`: dates up to 6 months ago stay this year), `lib/flightStatus.ts` (`routeMissText('past')`).
Server: `flight-status` route mode asks AeroDataBox up to a year back.
- [ ] Add BA 612 LHR → TOS on 18 Dec 2026 (Oliver's lost flight there): it fills Getting there and the Passport line LHR–TOS appears.
- [ ] Typing "18 Dec" or "18/12" on 19 Dec means 2026, not 2027.
- [ ] Route search on a past date with no results offers "Add it by flight number and your booking's times".

## 9. Delay button wording
File: `components/trips/NextUpBlock.tsx` (`DelayTrigger`).
- [ ] Closed button: grey outline, pencil, "Running late? Set a delay" (in the air: "Landing time wrong? Set it"). Turns yellow only once set.
- [ ] **NEXT BUILD N176**: Apple Watch and Wear OS say "Running late? Set a delay" (all Wear languages).

## 10. "In the air" once departure passes
Files: `lib/flightStatus.ts` (`heldOnGroundByData`), `components/FlightsScreen.tsx` (`stageOf`), `components/trips/NextUpBlock.tsx`.
- [ ] With flight data fetched before departure saying "scheduled", the flight page and trip card switch to In the air at the departure time (was stuck on "Boarding, departs in 00:00").
- [ ] Data fetched 10+ min after departure still saying scheduled (runway hold, BA612 18 Dec case) keeps it on the ground.

## 11. Offline flight map zoom and button help
Files: `components/OfflineRouteMap.tsx` (PanResponder pinch/drag, `zoom`, `follow`), `components/TentFlightView.native.tsx`, `components/MapRail.tsx`.
- [ ] Airplane mode, flight board: pinch zooms, drag pans, + / − and the follow button work and recentre.
- [ ] Long-press any rail button shows its label for about 2 seconds.

## 12. Watch complications in the air (NEXT BUILD N177)
Oliver's call (19 Dec): keep both complications (Next leg = whole journey incl. boats/trains and the hotel after
landing; Flight board = one flight's gate, delays and belt), but when flying they show exactly the same thing.
Files: `targets/watch-widgets/StayOddsWatchWidgets.swift` (`InAirComplication`, used by Next leg and Flight board),
`targets/wear/src/main/java/com/stayodds/app/wear/ComplicationServices.kt` (Flight board AIR = Next leg AIR).
- [x] Apple Watch, every family (rectangular, circular, corner, inline): Next leg and Flight board identical in the air: airline logo (full-colour faces) + small plane, flight number, time left counting down, "TOS → WAW lands 18:50", progress bar.
- [x] Both landing times on both complications: destination local and the home clock from the app's home time zone, e.g. "TOS → WAW  18:50 · 17:50 UK" (inline: "LO 492 · lands 18:50 (17:50 UK)"). Home time hidden only when it equals the local one. Check it fits on 41 mm and 49 mm (minimumScaleFactor 0.7). Mockup: artboard F in the "StayOdds Live Activity redesign" canvas.
- [x] Wear OS: same for both (plane icon, time left, route + both landing times, green ring).
- [x] Status colours on both complications (plane, flight number, bar, ring): green on time, amber 15+ min late, red 45+ min late or cancelled, the same rule as lib/flightColors.ts. Try a delayed flight in the simulator.
- [ ] These are complications only: the Live Activity (Lock Screen card, Dynamic Island, the Watch Smart Stack copy of the card) is untouched.
- [ ] Both update over plane messaging Wi-Fi: check how pushed times reach the watch (N170 manual delay, N171/N175 Live Activity card store on the phone). Both complications read the same `SnapshotStore`, so a fix must reach that store; if the watch can't get pushed times while the phone app sleeps, find the free route (WidgetKit push on watchOS, or the phone forwarding the Live Activity push) and add it to the next build.

## 13. Connections on the Lock Screen card (OTA) and the landed card (NEXT BUILD N178)
Files: `lib/liveFlight.ts` (auto path), `targets/widgets/StayOddsLiveActivity.swift` (landed hero).
- [ ] TOS → WAW → LHR: once LO 492 has landed, opening the app ends its card and starts LO 1285's (departs, terminal, gate, countdown). Also check the server/push-to-start side when the app stays closed after landing; add a server rule if the next card doesn't appear.
- [ ] The take-over fix (section 4) never puts one flight's times on another flight's card: it only runs when the app knows of no card, or of one for a flight that ended 6+ hours ago.
- [ ] N178: landed card without a belt shows "Landed 18:50 / At home 17:50 / weather or terminal" beside Welcome to Warsaw, no lone grey box. With a belt, the BAGS hero keeps its tiles.

## 14. Flight cards in the trip and Your bags (OTA)
Files: `components/trips/TripFlightCard.tsx` (new), `components/TripsBuilderScreen.tsx` (`renderLegRow`), `components/TripBagsCard.tsx`, `lib/tripBags.ts` (`bagJourney`, connection-aware `nextBagFlight`).
- [ ] Trip area: every flight with a number shows as the dark airline-logo card (one per flight; LO 492 and LO 1285 as two cards under "GOING HOME · 19 DEC"), status dot in the flight colour, tap opens Flights. "Connection" and "Change" buttons work; swipe to remove still works. Legs without a flight number (boats, drives, flights with no number) keep the old slim row.
- [ ] Your bags in the trip planner: one line "On LO 492 + LO 1285 to LHR" (the cards are just above, never twice on one screen). Elsewhere (no trip area above) it shows the flight cards. After landing at a connection the bag reminder follows the next flight; "Landed? Check your bags" is for the final landing.
- [ ] Phone, Duo folded/open, iPad, Android, Pixel Fold, light and dark mode.

## 15. Done 19 Dec evening (Claude Code on the Mac)
- [x] Simulator-checked: Apple Watch complication on Ultra 4 49 mm and Series 12 42 mm (LOT logo, amber plane at about 27%, "22:52 WAW", "21:52 UK"); Wear OS flight card "21:52 at home", amber plane and "In the air". Screenshots sent to Oliver.
- [x] N179 moving plane on watch complications (timeline entries every few minutes), N180 Lock Screen columns with no lines + home time under the route, N181 home time and flight colour in both watch apps, N182 watch apps open on the flight while travelling, N183 Android 16 Live Update permission. All in 1.5.1.
- [x] OTA: Android starts the live flight notification by itself within 12 h of take-off (it only started from a tap before, so LO 1285 was never tracked).
- [x] OTA: trip heading "GETTING THERE · …" no longer cut off on the folded Duo (wraps; narrow columns get round + and pencil buttons); open Duo flight card X in its own strip, never over the GATE badge.
- [ ] Android phone: check the automatic flight notification on a real flight (Pixel Fold emulator only had a 1.4.9 release without a flight in the next 12 h).
- [ ] Google Wallet publishing access: business profile filled in, waiting for Oliver's support phone number, then the request (helper session).

- [x] 1.5.1 uploaded 19 Dec: iPhone to TestFlight (20:41), Android to Play internal (20:48), Wear OS 1.5.1 to the Play Wear OS internal track (eas.json submit profile `wear`, `--profile wear`). Not submitted for review.
- [x] OTA: Home flight card moves on to the connection once the flight before lands (was "Welcome to Warsaw" with LO 1285 to board); AT HOME no longer runs off the card (components/WideHome.tsx useTripFlights).
- [ ] TO DO (Oliver 19 Dec, WAW): "Running late? Set a delay" / "Landing time wrong? Set it" gave a GREY SCREEN on his phone when pressed (components/trips/NextUpBlock.tsx DelayChips; check the Flights page and the Home/Next up card on iPhone and Duo, release build 1.5.0/1.5.1; suspect expo-image-picker require in scanAvailable() on a build without the native module, or the chip row overflowing). Not reproduced yet on the Duo dev build.
- [ ] TO DO: LO 1285 WAW→LHR was delayed but the app showed it on time. Check useLiveFlight refresh for the second flight of a connection before departure (cache age, which leg gets looked up) without paid lookups in tests.

## 15. Late evening fixes (Oliver on LO 1285, 19 Dec 21:50 UK)
- [ ] Android grey screen on the delay chips: `Cannot find native module 'ExponentImagePicker'` (Expo error reports, Pixel 11 Pro Fold, 1.4.9 + OTA). NextUpBlock `picker()` now uses `optionalPackage` (lib/nativeOptional.ts). Check on Android 1.4.9 and 1.5.1 and iPhone 1.5.x: chips open, scan options only where the module exists.
- [ ] "Landed" in the air: after a late take-off the landing can't be sooner than (take-off delay − 20 min) late (lib/flightStatus.ts applyLiveTimes, server live-activity-push). Server also sends `phase` "air"/"landed" from the flight data. LO 1285: took off 39 min late, data said 22:04, now ~22:19+.
- [ ] Flight map plane: flight-colour circle with a white rim and white plane (TentFlightView usePlaneIcon, OfflineRouteMap).
- [ ] GPS on the plane: `useGpsFix` in TentFlightView (every 30 s while in the air, location allowed, no internet needed); a fix within 250 km of the route moves the plane and the flown line; ignored when looking back/ahead in time or when it's a cached fix at the departure airport. Test in the simulator with a GPX route.
- [ ] Trip card map: airport label where a flight meets a ground transfer (`junctionPins`, TripRouteMap.native), so TOS → Moxy lines meet at a named stop.
- [ ] NEXT BUILD N184: watch delay holds only until 45 min after the delayed departure, then the next leg takes over; "Remove my delay" always there while one is set (Apple Watch + Wear OS). Also check the phone picks up the watch's delay/removal (WCSession transferUserInfo when the app is closed).

## 16. From Oliver's screenshots on LO 1285 (22:00 UK)
- [ ] OTA: Lock Screen / island city is the town ("Welcome to London"), not the zone name ("Welcome to UK") (lib/liveFlight.ts uses airportTown).
- [ ] OTA: flight board clock label no longer "UK & UK" when destination and home share the name (TentFlightView).
- [x] (20 Dec, Duo sim, LO 9285 test flight 39 min late with a stale 23-min-early estimate: Flights page "LHR 02:19, ~~02:00~~, 19m late · Arrives in 2h 01m", list WAW 00:54 / LHR 02:19 amber, Home card flaps 02:19 + "lands in 2h 03m"; screenshots/20dec) OTA: Flights page "early/late" note now follows the late-take-off rule too (components/FlightsScreen.tsx endDiffs): after a late take-off it never says Early, at most ~20 min made up in the air. Old note: Flights page at 21:24 UK showed "LHR 21:37 · 23m Early · Arrives in 1h 12m" and "Landing in 1h 2m" while the Lock Screen card said 22:00. 21:24 + 1h12 = 22:36, so the 21:37 label looks an hour off (zone?) and "Early" is wrong after a 39-min-late take-off (server: runway 20:54 WAW, arrive est 22:04). Check the Flighty-style ends (0f377d7, 9c6e410) with that data; the late-take-off rule (applyLiveTimes) now gives ~22:19.
- [ ] NEXT BUILD N184 (updated): watch delay capped at 3 h; the Watch showed LO 1285 "Departs 01:30 WAW, lands 03:15 UK" after repeated taps.
- [ ] NEXT BUILD N186: Android Live Update badges square/round with fitted codes, plane on a white-rimmed circle.
- [ ] Android: Live Update said "Lands 22:00 UK" all flight: no server pushes on Android until Firebase (N169) is set up; the app only refreshes when opened. Set up Firebase with Oliver.

## 17. Built 19 Dec 22:15 (cloud chat), all OTA, for Claude Code to check in the simulator
- [ ] Follow like Flighty (components/OfflineRouteMap.tsx followFrame): with Follow on, the saved map closes in on the plane and the next ~900 km of route (never under ~500 km across) instead of the whole flight; + / − and pinch still work on top. Check on iPhone, open Duo / iPad and Pixel Fold.
- [ ] Offline satellite strip (NEW lib/satelliteCorridor.ts): NASA GIBS Blue Marble tiles (free, NASA acknowledgement shown bottom-right of the map as "Imagery: NASA GIBS, Blue Marble") along the great circle, zooms 3–7, ±1 tile, capped at 520 tiles (WAW–LHR 93, LHR–TOS 168, LHR–BKK 362, ~20 KB each). Downloaded on Wi-Fi/Ethernet only, in the 48 h before take-off, from the Flights hero card and the tent flight board; saved to documents/sat-tiles (cleared past 4000 files). Drawn over the built-in Natural Earth tiles where saved (zoom that fits plus the one below). Phones fetch straight from NASA: no GitHub/Supabase bandwidth. EOX Sentinel-2 was dropped: since June 2026 it needs a paid commercial licence. Test: open a flight on Wi-Fi, wait ~30 s, turn on plane mode, open the flight board → Saved map should show satellite land and sea. Check it doesn't download on mobile data.
- [ ] Trip map join (components/TripRouteMap.native.tsx): a trip-route leg that a ground transfer already draws (within ~3 km at both ends) is left to the transfer, and transfers are drawn at the trip route's width (3.5 iOS, 6 Android), so airport → hotel is one clean line, not two lines of different widths on top of each other.
- [ ] Still needs Oliver: Android flight notification only updates when the app is opened until Firebase (N169) is set up.

## 18. 20 Dec 00:00 to 01:00 (Claude Code on the Mac): checked the cloud chat's work, ONE arrival time
- [x] Static checks of the cloud's commits (b571c082, 8026ac5c, 08b094e4): TypeScript clean, verify-next-build ALL READY, Apple Watch (Ultra sim), Wear OS and the Android widget bridge (N186) all compile.
- [x] Satellite strip: download only on Wi-Fi/Ethernet (expo-network, in builds since 11 Dec), never on mobile data or with no network module (code read; not run in plane mode yet).
- [x] Cause of "21:37 · 23m Early" vs 22:00 found: three different landing rules. Flights page took the airline's stale estimate (21:37), the phone's Lock Screen update (lib/widgetSync.ts liveFlightChanges) ignored an EARLY estimate and had no late-take-off floor (22:00), the server another variant. Now ONE rule in applyLiveTimes, FlightsScreen endDiffs, liveFlightChanges and live-activity-push: the estimate (or arrival delay) when given; once the departure is 15+ min late (before or after take-off) it never lands sooner than timetable + (delay − 20) and never early. Tested 6 cases (39 late + stale early → 22:19; on time + early estimate → early kept; later estimate wins).
- [x] Home flight card: "lands in" countdown and the in-air/landed switch now use the live landing, not the timetable; the LANDS tile (raw estimate, said 01:37 under flaps saying 02:19, and repeated the landing) removed; "Departs in" no longer adds the delay twice.
- [ ] Lock Screen / Dynamic Island with the same flight: not run (needs the native Live Activity in a dev build); logic now identical to the Flights page.
- [x] Android FCM (N169) server side: `{"action":"health"}` on live-activity-push (20 Dec 01:00) says fcmKeySet true, fcmSignIn true (Google accepts the key), fcmPhones 0. Nothing for Oliver to set up in Firebase.
- [ ] Android FCM on a phone: install 1.5.1 from Play internal on the Pixel Fold, open StayOdds once, then health should show fcmPhones ≥ 1 within the 12 h before a flight; a server tick then moves the notification's landing time.
- Test numbers: flight numbers have at most 4 digits; "LO 91285" is rejected by normaliseFlightNumber, so test flights use LO 9285 / LO 9492 with a cache entry in window E (never refetched, no paid lookups).

## 18. 22 Dec: Flight board widget plane cut off (Android)
- [ ] NEXT BUILD N213: on the Android Flight board Home Screen widget (BR 68 LHR→BKK, 23 days out) the plane's white circle at the start of the arc was cut in half by the bottom and left edges. The arc now keeps a disc's width from every edge (StayOddsAndroidWidgets.kt track()). Check in the emulator at progress 0, 0.5 and 0.99, in the small and large widget, and the Pixel Fold folded/open. Check the iPhone Flight board widget, Live Activity and watch for the same clipping too.

## To build next (Oliver 19 Dec, researched, not started)
- Offline SATELLITE maps for every flight, downloaded automatically before departure on Wi-Fi: a corridor along the route at zoom 5–10, Flighty-style follow zoom on the plane. Licence first: EOX "Sentinel-2 cloudless 2016" is CC BY 4.0 (later years CC BY-NC-SA, not for a commercial app); Esri/Apple/Google satellite tiles can't be cached for offline use. Check size (aim < 30 MB a flight), storage clean-up after landing, and the free-tier/bandwidth rules (tiles come from EOX, not our servers).
- Dotted line for the part still to fly (LOT style) with solid flown part, on the flight map and Lock Screen card, only if it stays clear at small sizes.

## Not done yet (ideas waiting for Oliver)
Oliver (19 Dec): no total redesign. The current Live Activity, Dynamic Island and widgets work; only small changes. Check everything in the simulator before suggesting more.
- Live Activity Lock Screen card redesign: mockups in the "StayOdds Live Activity redesign" canvas (plain LOT-style
  columns, straight route line with a moving plane). Needs Oliver's pick, then native work and a next-build row.
- Lock Screen card / widget weather for connection cities (native).

## 19. 20 Dec 01:00 to 02:00 (Claude Code on the Mac): simulator tests, then 1.5.2

- [x] Flight board buttons say what they did when tapped (Standard map / Satellite map, Saved map / Live map, Screen stays on / can sleep, Following the plane / Whole route), all 12 languages. Sun/moon icon kept (Oliver).
- [x] Satellite strip downloads on mobile data too (most detailed level on Wi-Fi only) and also once in the air. WAW-LHR is about 0.6 MB.
- [x] Saved map shows the NASA picture only where it stays sharp; zoomed in further it uses the plain saved map instead of a blur (Oliver: "really low quality").
- [x] Apple Watch (Ultra sim): delay capped at 180 min, Remove my delay works. FOUND AND FIXED (N187, native): +15/+30/+60 sat in one List row and one tap fired all three (+60 gave 105). Now separate bordered buttons; +60 gives 60. Same fix for Start/Reset on the Flight Timer.
- [x] iPhone Lock Screen (Duo sim, LO 9285 replay): FOUND AND FIXED. Card showed the timetable (left 00:15, lands 02:00) while the app said 00:54 / 02:19. Three causes: the native update went to `activities.first` (can be an ended card, N188, native); the app compared with its saved copy, not the card (OTA); two server registrations raced (OTA). After the fix: left 00:54, lands 02:19, amber. screenshots/20dec/lock-screen-before.png and lock-screen-fixed.png.
- [ ] N186 Android round badges on the emulator: compiles; not seen on screen yet.
- [ ] 1.5.2 built locally and uploaded for testing (iOS TestFlight, Android and Wear internal). Not submitted for review.
- [ ] Delete the TEST Tromsø trip on the Duo in-app (its card is registered with the server as LO 9285 until it "lands").

## 20. 20 Dec (Claude Code on the Mac): home clock everywhere, 1.5.3 to Apple

Oliver: "the local time of the origin of the app remains visible at all times." Home's clock now shows live, ticking by itself, whenever the flight or the phone is on another clock from home:
- App (OTA): Flights page, the flight trip card (WideHome FlightIslandCard: "now 01:05" under the home landing; AT HOME slot when you land at home) and Next up ("· now UK 01:05").
- 1.5.3 native: Lock Screen card ("UK now 01:05" in the left column), Dynamic Island (in the air and landed), the watch Smart Stack card, the Apple Watch app flight card ("UK now 01:05") and the Next leg / Flight board face complications (when there's no separate home landing time).
- Server live-activity-push keeps homeTz/homeName/homeAway on every 5-minute push (uil 6ab57bb).
- Checked on the Duo sim Lock Screen: left 00:54, UK now 01:05, lands 02:19 (TEST LO 9285, 39 min late).
- Fixed: the Lock Screen "Lands in" countdown counted to the timetable landing (02:00) instead of 02:19. Native countdowns now use the moved landing, and the app also moves targetTimestampMs for older cards (OTA).
- Watch complications: Next leg and Flight board already show the moving plane on the route line plus the time left (Apple's timer views, they move with no app open; delays arrive by the server APNs push over plane messaging Wi-Fi). 1.5.3 adds TimelineEntryRelevance score 100 from 3 h before take-off to 30 min after landing, so the Smart Stack puts the flight first (N190).
- Version 1.5.3: built and uploaded on all three (iOS build 81 TestFlight, Android and Wear on Play internal) but NOT submitted: sim testing found watch bugs, so 1.5.3 stays TestFlight only and the unsubmitted App Store version was renamed 1.5.4 (What's New in 13 languages, store/i18n-1.5.4).
- 1.5.4 (N192 to N195, checked on the Ultra 4 sim with TEST BA 9 LHR→BKK and LO 9285 data):
  - "We're delayed" +60 in the air moves only the landing (18:05 Bangkok · 11:05 UK); the plane keeps its place. The buttons now stay until landing. Same on Wear OS and the phone.
  - Flight board moves with a watch delay, so Next leg and Flight board always match (green under 15 min, amber 15 to 44, red 45+ on both).
  - Before take-off Next leg shows the board: "35 min drive · Gate B42 · T5". Landed: "Landed", "Bags: belt 14 · Terminal 1". 45 min after landing it moves on to the hotel ("Welcome to Bangkok", hotel, score, nights); tapping opens the taxi card with the address in Thai. Flights only (no hotel): the board stays.
  - Flying somewhere other than home shows both clocks: "16:58 BKK" and "09:58 UK" (home = the user's home zone, not always UK).
  - Plane circle sits 3 pt lower, clear of the airline logo. Other StayOdds complications still draw in the face editor.
  - Watch app opens on the right page from a cold start; "In 0 days" now reads "Now"/"Tomorrow".
  - iOS 1.5.4 submitted for App Review (Oliver: "put the latest version without the bugs live"). Android and Wear 1.5.4 to Play internal only.
- Still to check on real devices: the home clock on a real Lock Screen and watch face on the next trip; Wear OS and Android notification home clock are not in 1.5.3 yet (they show home landing time only).
- Satellite: sharper free imagery (EOX Sentinel-2 cloudless, Oliver OK'd free non-commercial sources) not done yet.

## 22. 20 Dec, 1.5.6 (replaces 1.5.5 in review; Android and Wear 1.5.6 on Play internal)
- [ ] N203 island and Lock Screen line up: tiles left, centred and flush right under the status pill (UK NOW under BKK and its landing time). The plane is a round badge at the end of the line, not set into it. The facts beside the big value sit on one line ("to Bangkok 32°  in 2:57", "Departs 21:35  in 24:48", "was 21:35  in 1:04"). Landed: hotel and score in one tile. Check all five demo stages and delayed (red at 45m) on the island and the Lock Screen.

Check on your devices:
- Held-open island in the air: "<home> now" is the same size as the other values, the landing time as big (home never bigger than arrival).
- Held-open island landed: big "Belt 7" with no second Belt tile; the hotel name has room.
- The flight line under the camera is always "TG917 · LHR → BKK · DEMO" at one size (DEMO goes first when it doesn't fit).
- Countdowns, departure and landing times are green on time, amber 15+ min late, red 45+: Live Activity, Lock Screen, Flights page flip clock, Next up, Android widgets and live notification, Wear, Apple Watch.
- Wear flight card: "UK now 02:33" on the left, "Lands 11:03 UK" on the right; Android Next flight widget has the plane moving along a line.
- Demo hotel card shows the Capella photo, not the Thailand picture (over the air).

## 21. 20 Dec, 1.5.5 (replaces 1.5.4 in review)

Check on your devices:
- Apple Watch face, Next leg, before take-off: route, gate, drive and a ticking countdown. No home clock here (your call); tap opens the flight page, which shows home now.
- In the air: landing time big, "<home> now" smaller and ticking (e.g. "02:09 UK now"). Home zone names are short: EST, PST, CET, AEDT, UK.
- Landed: belt and terminal for 45 min, then the hotel (photo, score, nights); tap opens the taxi card.
- Wear OS: the same Next leg, home now in the flight complication title; flight card shows "UK now 02:14   10:44 at home" on one row.
- Android Next flight widget (4x2 or bigger) in the air: "<home> now 02:14" ticking beside the lands-in timer.
- Flight map satellite looks sharper on Wi-Fi (Sentinel-2 cloudless, zoom up to 9).
- A trip under way says Today, not "In 346 days" (phone widgets and Wear).

