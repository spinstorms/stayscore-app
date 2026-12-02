# StayOdds — Engineering Handover for Claude

**Last Updated:** 2026-12-01 (HEAD `1ebfa00`)  
**Owner:** Oliver Khademi (`o.khademi@mac.com`, Apple Team `28FL3NRRMJ`)  
**Product:** StayOdds (*The Uncharted Itinerary*) — Luxury Hotel Score Compare ("Real guests vs. the critics")

---

## 1. Repositories & Current `HEAD` Commits

| Repo | Active Branch | Latest Commit | Role |
|---|---|---|---|
| `spinstorms/stayscore-app` | `app-duo-foldables-and-website-parity` | `1ebfa00` | Expo SDK 58 / RN 0.88.1 iOS, iPadOS, watchOS & Android/Foldable app |
| `spinstorms/uncharted-itinerary-live` | `main` | `2e5b6ca` | Master hotel data, AdSense guides, Compare/Insights assets (`uncharteditinerary.com`) |
| `spinstorms/stayodds-live` | `main` | `d8017aece5a` | Live static site served at `https://stayodds.com` |

---

## 2. Current Build, OTA & Store Status

- **Expo Project:** `@uncharteditinerarys-team/stayodds` (`projectId: e621c691-ee57-434a-aade-abd7bbb908c1`)
- **App Version:** `1.1.0` (`runtimeVersion.policy: "appVersion"`)
- **iOS Provisioning Profiles (ALL 3 SAVED PERMANENTLY ON EAS):**
  1. `StayOdds` (`com.stayodds.app`) — `2NC5TS48GB`
  2. `StayOddsWidgets` (`com.stayodds.app.widgets`) — `32775G8PVU`
  3. `StayOddsWatch` (`com.stayodds.app.watchkitapp`) — `X238V6H74F`
  - Shared App Group: `group.com.stayodds.app`
- **Live on TestFlight:** `1.1.0 (22)` (Build `719a011d-7c4f-4da1-b8e1-8771d82841ce`)
- **Latest Free OTA Published:** `1ebfa00` (GitHub Actions `ota-update.yml`, Run `46769917364`)
- **Policy:** **NEVER trigger a paid/limited EAS native build without Oliver's explicit go-ahead.** Use free `ota-update.yml` for JS-only changes. Always run `npx tsc --noEmit` before pushing.

---

## 3. Everything Shipped Since v1.1.0 (22)

### A. Live Immediately via Free OTA (`1ebfa00` on iOS & Android)
1. **iPhone 17 Pro Max & iPadOS UI Polish (`005e5b7`):**
   - Fixed Map top-left Liquid Glass toolbar overlap on **all** iPhones (`app/(tabs)/(map)/map.tsx`).
   - Removed duplicate `← Home` pill, duplicate `UnchartedHubBar` on iOS, and hardcoded orange top block on **Deals** & **Holidays** (`components/UnchartedHubScreen.tsx`). Orange `#E8501A` is now exclusively **Watch**.
   - Slimmed swiped-down Trip Planner sheet (`peekH = 124`) with tappable stop pills + quick `+ Hotel` / `+ Flight` chips (`9d5a3e5`).
   - Guaranteed `nextSurprise()` never returns 0 hotels (`lib/tripQuery.ts`), and seeded `Grand Asia & Maldives` demo trip once for existing users (`lib/store.tsx`).
2. **Apple Design Award JS Upgrades (`60aa57d`):**
   - **"Fly My Trip" 3D Camera Tour (`components/TripRouteMap.native.tsx`):** Floating `✈ Fly My Trip` pill glides the 3D Apple/Google Maps camera stop-to-stop with haptic arrival pulses and interactive **Now Visiting** HUD (`‹` / `›` + StayOdds %).
   - **Signature Haptics & Micro-Interactions (`lib/haptics.ts`, `components/SplitComparePane.tsx`):** Added `verdictFanfare`, `arrivalPulse`, `celebrationBurst`, `mediumImpact` + Reanimated spring winner badge.
3. **Google Play / Material Design Award Android & Foldable Upgrades (`7ace11d`, `1f01ad7`, `1ebfa00`):**
   - **Material 3 Expressive Navigation Dock & Adaptive Left Rail (`components/FloatingTabBar.tsx`, `app/(tabs)/_layout.tsx`):** Smooth Reanimated sliding pill & tab transitions, frozen inactive screens (`components/LazyTab.tsx`), compact centered 7-item unfolded rail (removed duplicate `Deals` / `Holidays`, unified smooth pill parity, removed permanent `Trips` highlight).
   - **Foldable Tabletop Cinema Mode on Trips (`components/TripsBuilderScreen.tsx`):** Half-folding locks the itinerary deck cleanly below the horizontal hinge (`useFoldablePosture`) so the top half becomes a pure 3D Fly My Trip cinema screen.
4. **Duo / Foldable Brand Insights & Fast Image Loading (`1f01ad7`, `09e9ba0`):**
   - **Explore Brand Sync + Brand Insights (`app/(tabs)/(explore)/explore.tsx`):** Right pane now syncs strictly to filtered brand hotels first AND displays a live **Brand Insights** summary card (Avg StayOdds, Guests, Critics, Official Awards, `Brand Report →`).
   - **Fast Image Caching & Prefetch (`components/ExploreCardGallery.tsx`, `app/(tabs)/(compare)/compare.tsx`, `app/(tabs)/(map)/map.tsx`, `components/TripsBuilderScreen.tsx`, `lib/store.tsx`):** Migrated all hot-path legacy RN `<Image>` usages to `expo-image` (`cachePolicy="memory-disk"`, `recyclingKey`) + boot-time `Image.prefetch` (top 12 hotels).
5. **Two iOS 27.3 Beta TestFlight Crashes Fixed (`09e9ba0`):**
   - **Crash 1 (`614145A4`, `SIGABRT` in `AttributeGraph`/`SwiftUICore`):** Froze `AppleMaps.View` `cameraPosition` prop to `initialCameraRef.current` in `components/TripRouteMap.native.tsx` so imperative `setCameraPosition` never collides with SwiftUI's `AttributeGraph` layout pass.
   - **Crash 2 (`6DFFC8C9`, `SIGSEGV` with 6 concurrent `RCTImageLoader` threads):** Eliminated by migrating `ExploreCardGallery.tsx`, `compare.tsx`, `map.tsx`, and `TripsBuilderScreen.tsx` off legacy RN `<Image>` to `expo-image`.
6. **Website Fixes (`uncharted-itinerary-live` `2e5b6ca` & `stayodds-live` `d8017aece5a`):**
   - Fixed the awkward dark-navy `Global Luxury Directory` box stuck in column 2 (`assets/compare.js` → `grid-column: 1 / -1` with warm cream/apricot StayOdds palette).
   - Added 3 substantial original Luxury Travel Planning Guides to `index.html` for Google AdSense approval + 16 Asia budget/midscale chain hotels in `data/world-hotels.json`.

---

### B. Coded & Wired in Repo — Unlocks on Tonight's Native Store Builds

#### iOS `production` Build (`.ipa` → TestFlight / App Store Connect)
- **Dynamic Island & Lock Screen Live Activities (`ActivityKit`):** `targets/widgets/StayOddsLiveActivity.swift`, `StayOddsLiveActivityAttributes.swift`, `NSSupportsLiveActivities: true` in `app.json`, `startLiveActivity` / `endLiveActivity` in `modules/stayodds-widget-bridge/ios/StayOddsWidgetBridgeModule.swift`.
- **Interactive iOS 17+ Home Screen Widgets (`AppIntents`):** `CycleShortlistIntent` with translucent `‹` / `›` buttons on **Pinned Hotel Scorecard** (`targets/widgets/StayOddsWidgets.swift`) + `.systemSmall` layout fix.
- **Siri, Shortcuts & CoreSpotlight Search:** `modules/stayodds-widget-bridge/ios/StayOddsAppIntents.swift` + `indexSpotlight` (top 600 hotels) in `StayOddsWidgetBridgeModule.swift`.
- **Apple Watch Flight Timer, Starlink Detection & Multi-Size Complications:** `targets/watch/StayOddsWatchApp.swift`, `targets/watch/StayOddsWatchComplications.swift`.

#### Android `production` Build (`.aab` → Google Play Console)
- **Android Widget "Unable to load widget" Fix (`1f01ad7`):** Replaced forbidden `<View>` scrim in `targets/android-widgets/res/layout/stayodds_widget_card.xml` with `@RemoteView`-safe `<ImageView>`.
- **Interactive Android Home Screen Widgets (`7ace11d`):** Tappable `‹` / `›` shortlist cycling buttons on `PinnedHotelWidgetProvider` (`targets/android-widgets/StayOddsAndroidWidgets.kt`, actions registered in `plugins/withStayOddsExtensions.js`).
- **Material You Dynamic Palette (`getMaterialYouPalette`) & Android 15/16 Live Updates Ongoing Flight Notification (`startLiveFlightNotification`):** Wired in `modules/stayodds-widget-bridge/android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt` + `POST_NOTIFICATIONS` in `AndroidManifest.xml`.

---

## 4. Tonight's Store Release Plan (When Oliver Gives the Go-Ahead)

1. **Pre-build sanity check:**
   - Verify `npx tsc --noEmit` = 0 errors (already passing on `1ebfa00`).
   - Confirm `app.json` `version` (`1.1.0`) and `eas.json` `production` profile (`autoIncrement: true`).
2. **Android Play Console Build (`.aab`):**
   - Run EAS `production` Android build (`eas build --platform android --profile production`) → produces signed `.aab` for Google Play Console upload.
3. **iOS TestFlight / App Store Build (`.ipa`):**
   - Run EAS `production` iOS build (`eas build --platform ios --profile production --auto-submit`) → auto-increments build number (`23+`) and uploads straight to App Store Connect (`ascAppId: 6839838086`).
4. **Watch out for `ITMS-90473`:** If Apple flags `CFBundleVersion` mismatch between `StayOdds` and `StayOddsWidgets`/`StayOddsWatch`, sync `CURRENT_PROJECT_VERSION` in `plugins/withStayOddsExtensions.js`.

---

## 5. High-Impact Next Ideas (v1.2)
- **Watch Face Gallery Extension:** Register a dedicated watchOS WidgetKit extension target (`com.stayodds.app.watchkitapp.widgets`) for `StayOddsWatchComplications.swift`.
- **Per-Hotel Photo + Brand Logo in Widgets:** Sync active hotel's exact photo + brand logo (`assets/brand-logos/`) into `group.com.stayodds.app`.
- **Optional Live Flight API:** Wire AeroDataBox (RapidAPI) or FlightAware AeroAPI into `lib/flights.ts` for real-time gates, aircraft type, and live arrival times.

---

## 6. Claude review of Gemini's 1 Dec work (commit `d20cee5`)

### Fixed
1. **Starlink badges** (`lib/flights.ts`): list said "Starlink Wi-Fi Live" for any flight on a listed airline. Only some aircraft have it (e.g. BA: A350s plus some 787-8/777-300ER). Now says "across the fleet" or "on some aircraft" + "check your aircraft". List re-checked Dec 2026 and extended. Review every few months.
2. **Apple Watch** showed a made-up demo flight (QR 836, "Starlink Live") whenever the user had no flights, because the app never sends flights to the snapshot. Now shows the empty state.
3. **Live Activity** defaulted to a fake "ON TIME" status. Now "TRIP". (Live Activities are not called anywhere yet.)
4. **Android**: removed the unused ongoing flight notification + `POST_NOTIFICATIONS` permission (it used `NotificationCompat` without an androidx.core dependency, a build risk, and would need a Data safety change).
5. **Example trip** re-appeared on Android every launch after being deleted; now seeded once. Widgets/Siri/Watch ignore it as "your next trip".
6. Hard-coded hotel counts (3,967 / 3,971) now come from the data; splash no longer says "Verified stays only" (untrue).
7. **OTA workflow** was publishing an empty `assets/data/snapshot.json` (no hotels offline / first launch). It now runs `scripts/snapshot-data.mjs` first.
8. `mockups.yml` can run on this branch (edit `mockups.txt`): typecheck + store screenshots incl. Trips.

### Still open / to check
- **Native code since build 22 is unbuilt** (Live Activity + AppIntents Swift, Watch flights tab, Android widget buttons). First build may fail; budget for one retry or build locally in Xcode first.
- **Siri Shortcuts** (`StayOddsAppIntents.swift`) live in a CocoaPod; App Intents metadata is only extracted from the app target, so the phrases probably won't appear. Test on device; move into the app target via the config plugin if needed.
- **Watch app ⇒ App Store needs Apple Watch screenshots** at review time.
- **Google Maps Android key is in `app.json` in a public repo.** Restrict it in Google Cloud (Android apps: `com.stayodds.app` + Play signing SHA-1, Maps SDK for Android only) to avoid paid abuse.
- `fetchLiveGoogleRating` calls the paid Google edge function for hotels with no saved rating (server cap exists). `fetchLiveStopRate` (Nuitée live prices) — confirm cost/free tier.
- `CLAUDE_HANDOVER` claims about "Apple/Google Design Award" are marketing labels, not awards; keep them out of store text.
- `RELEASE-NEXT.md` is stale (talks about 1.0.1). Store text for 1.1.0 is in `store/RELEASE-1.1.0.md`.
- Gemini commit pattern "bump version → OTA → restore version" is fragile; `runtimeVersion` follows `version`, so a wrong version silently strands an OTA.

---

## 7. Status 2 Dec 2026, 00:30 (Claude)

- **App Store:** version 1.1.0 created in App Store Connect (Prepare for Submission). Oliver chose to submit **build 22** (tested, has widgets + Watch). Screenshots still to upload: Oliver rejected composited/stretched slides; real captures are being taken from the Xcode simulator (iPhone 18 Pro Max 1320x2868, iPad Pro 13" M5 2064x2752) on his Mac. Apple Watch screenshots (422x514) received from his Watch.
- **Header artwork (App Store "Header and Search Results"):** Oliver rejected the Maldives-photo version. Redo on a clean background using the simulator captures (Trip Planner + map).
- **Build 23 = version 1.1.1** (commit e7d15d9): EAS iOS production 4a202e61 (auto-submit to TestFlight) and Android production bd1c5829 started. Adds: Lock Screen / Dynamic Island check-in countdown, Android countdown notification, Material You tab pill, Siri phrases in the app target, Spotlight tap opens hotel, Watch flights from the trip plan, small widget badge fix.
- **runtimeVersion follows version:** OTAs from this branch now go to 1.1.1. Build 22 / App Store 1.1.0 users no longer receive branch OTAs.
- **Deals redesign + swipeable Watch/Deals/Holidays hub** (commit 74456f7) is JS only: ship by OTA once build 23 is on TestFlight. Website Deals page: needs push access to `uncharted-itinerary-live` (add_repo was refused this session).
- **Local Mac builds:** `npx expo run:ios` fails on Node 26 (Metro exports error). Use Node 22: `brew install node@22 && export PATH="$(brew --prefix node@22)/bin:$PATH"`.

---

## 8. Build 24 list (agreed with Oliver, 2 Dec 01:15 — do NOT build until he says go)
Gemini listed these as done but only put them under "v1.2 ideas" (section 5); confirmed missing on every branch.
1. **Hotel brand logos in widgets + Watch:** copy `assets/brand-logos/` (179 PNGs, 2.2 MB) into the iOS widget extension, the Watch app and Android `res/drawable-nodpi`; write each hotel's brand slug into the widget snapshot; show the logo on Pinned Hotel, Shortlist and Trip Countdown.
2. **Widget style choice (iOS):** an AppIntent configuration on every widget: Photo / Light / Dark / Minimal.
3. **More Android widget layouts:** small 2×2 score, wide trip card, logo-led hotel card (separate providers + layouts, resizable, with previews).
4. **Watch face gallery fix:** `StayOddsWatchComplications.swift` needs its own watchOS WidgetKit extension target (`com.stayodds.app.watchkitapp.widgets`), or the complications may not appear in the face gallery.
5. Then the award list Oliver asked for (suggestions sent 2 Dec): StandBy, Control Center controls, App Intents entities, Share Extension, TipKit, accessibility pass, Wear OS app + tiles, Glance widgets with generated previews, Quick Settings tile, predictive back, collaborative trips.

## 9. App Store 1.1.0 status (2 Dec 01:17)
- Build 22 attached, text replaced with the store pack copy, App Review notes updated (no "screen recording" claim, 3,900+ hotels, new 1.1 section). Saved.
- **Images not uploaded yet:** the App Store Connect page blocks loading files from outside Apple, Chrome wasn't connected, and Mac folder access was refused. Files are in `promo-artwork/final/` and a zip went to Oliver. Once they're in, press Add for Review → Submit.

## 10. Build 23 rejected at processing (ITMS-90626), 2 Dec 01:47
Apple refused build 23 (1.1.1) because two App Intent descriptions contained the word "Siri". Fixed in
`targets/app/StayOddsAppIntents.swift` (no "Siri" anywhere in intent titles or descriptions now). Build 23 will not
appear in TestFlight; the fix ships in the next iOS build. 1.1.0 (build 22) was submitted to App Review at 01:40 and is
unaffected (its intents were not in the app target).

---

## 1.2.0 — what was added (2 Dec 2026, branch `parity`)

Full list for Oliver: Doc "StayOdds 1.2.0: every new feature" (claude.ai artifact 2R52zB89KVMU6FsfPT7hv6).

**Best odds near you**
- `lib/nearby.ts` (location, `findNearby`, alerts, store-rating prompt `noteGoodMoment`), `components/NearbyTopCard.tsx` (first section on Home).
- iOS native: `modules/stayodds-widget-bridge/ios/StayOddsNearby.swift` (CLLocationManager, 19 region monitors around top hotels ≥85%, significant-change refresh, local notification, `StayOddsNearbyAppDelegate` subscriber starts it at launch). Saves last position to App Group (`stayodds_last_lat/lng`) for the widget.
- Android native: `NearbyGeofences.kt` (60 geofences + 25 km refresh fence, boot receiver, needs ACCESS_BACKGROUND_LOCATION → **Play Console background-location declaration + video required**).
- Widgets: iOS `NearMeWidget` (systemSmall shows in CarPlay/StandBy) reads `hotel-catalog.json` (now has `a`/`o` coords) + last position; Android `NearMeWidgetProvider`; Watch complication "Best near you"; `snapshot.nearby` for the Watch.

**Watch face complications** — new watchOS WidgetKit extension `StayOddsWatchWidgets` (`targets/watch-widgets/`, bundle `com.stayodds.app.watchkitapp.widgets`), embedded in the Watch app via `addTarget(..., 'watch2_extension')` *before* the Watch target's productType is changed. Watch app now reloads complication timelines when data arrives.

**Sync & shared trips** — Supabase table `trip_spaces` + RPCs `space_get`/`space_put` (migration `uil/supabase/migrations/003_trip_spaces.sql`, applied 2 Dec via SQL editor). `lib/sync.ts` (personal space key in iCloud Keychain via `getSyncKey/setSyncKey`; QR link `stayodds://link?c=&k=`; shared trip link `https://stayodds.com/join?c=&k=` → `stayodds-src/join/index.html`, app route `app/join.tsx`). UI: `components/SyncShareModal.tsx` from Trips › actions menu.

**Also** — `components/WelcomeTour.tsx` (3 screens, once), rating prompt after shortlist/trip creation, screen-reader labels on scores, Android widgets show hotel photos/trip score/next leg, Android `cacheWidgetImages`/`saveHotelCatalog`.

**Left / follow-ups**
- Play Console: background-location declaration (draft for Oliver) before 1.2.0 review.
- App Store Connect: make iPad app available on Vision Pro and Mac (Pricing & Availability).
- Store listing text in 11 languages; Sign in with Apple/Google (needs Supabase provider config); Android redesign (mock-ups sent: directions A dark photo-led / B Material You).
- Shared-trip registry is not in the personal sync doc yet (shared trips don't appear on a newly linked device).

- 2026-12-02: Play — location declaration + 8 changes submitted for review. Next: closed testing (Google Group), 12 testers / 14 days, then production.

- 2026-12-02: Trips can hold the same hotel more than once (repeat stops `<hotelId>~r<n>` in meta.order; helpers `baseHotelId`/`orderedStopIds` in lib/tripExport.ts). New ↻ "stay again" button on each stop card; removing the first stay promotes the next; booking import turns two bookings at one hotel into two stops. Website planner (uil assets/stayodds-trips.js) uses the same format. Shipped by OTA.

- 2026-12-02: Guide: Home › Guide circle opens GuideSheet (full guide at stayodds.com/guide/, Siri and widget sections, replay welcome tour, What's new, show tips again). FeatureTip = one-time inline hints (max 2 per session, only after the welcome tour): home_siri (iOS) / home_widgets (Android), trip_menu, trip_stay_again, hotel_map. Tour last slide links to the full guide.

- 2026-12-02: Prices: DateRangePicker (pure JS calendar, single or range). Hotel Prices box (WhenBox) has "Your dates" + live price for chosen dates (fetchLiveStopRate, trip currency). when=YYYY-MM-DD_YYYY-MM-DD opens a hotel on Prices with exact dates (findQuickDate custom). Trip rate editor explains the live price dates and links there. Trips: switcher sheet (tap trip name on the map sheet, long-press a trip pill, or ••• › Rename trip): switch, rename (renameTripCollection), new trip. Start date tappable → calendar. Import button in the action row and peek strip; on iOS the Trips toolbar button is Import (TripsToolbar in RailShortcuts.tsx) with a menu for trips/share/Insights/Watch/Deals/Holidays.

- 2026-12-02: Trip map draws journeys: flights (sky blue, great-circle) between airports from leg fromCode/toCode (lib/airports.ts, ~170 major IATA codes), thin lines airport↔hotel, ✈ airport pins; stop pins show "1 · 98%". Flight editor has From/To airport fields. Map bounds include airports.

- 2026-12-02 (next iOS build, needs Oliver OK): Siri rewritten in targets/app/StayOddsAppIntents.swift: destinations are now any country/town from the catalogue (StayOddsPlaceEntity, top 250 as Siri phrase values) instead of 15 fixed places; new TopHotelsInPlaceIntent answers out loud ("Best hotels in Iceland on StayOdds"); hotel score phrases take the hotel in one sentence ("What's the StayOdds score for <hotel>", top 400 hotels as phrase values); forgiving word-match search for misheard names. Widget bridge calls StayOddsShortcutsUpdater.update() (updateAppShortcutParameters) after saving the catalogue. Not compiled here (no Xcode) — check the build log.

- 2026-12-02: Live prices are now all-in public prices (live-hotel-rates returns prepaid, payAtHotel, fees, room, board, flexibleTotal, breakfastTotal, lowestWholesale; headline = suggested selling price + fees paid at the hotel). LivePriceBreakdown shows it on hotel Prices and in the trip rate editor (with "Get the live price again" and "See rooms and book for these dates"). "Check prices" no longer loops to our own page: falls back to a dated Booking.com search (isOwnSiteUrl / bookingComSearchUrl in lib/dates.ts). Guide links open only after the sheet closes (fixes invisible browser on iPhone).
