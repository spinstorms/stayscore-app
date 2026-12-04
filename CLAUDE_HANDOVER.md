# START HERE — handover to Claude Code (3 Dec 2026, 18:40 UK)

You're picking up StayOdds from a Claude cloud session. That session and you share the **same GitHub repos**, so always `git pull` before you start and push when you're done; the other side does the same. Section 1 onwards below this block is older (1.1.0 era) background. Where it disagrees with this block, this block wins.

## Repos and branches
- App: `spinstorms/stayscore-app`, branch **`app-duo-foldables-and-website-parity`** (the cloud session works on a local branch called `parity` and pushes to that one). Expo SDK 58, `runtimeVersion` 1.2.0, expo-updates ON_LOAD.
- Site and data: `spinstorms/uncharted-itinerary-live`, branch `main`. GitHub Actions commit to it automatically, so run `git pull --rebase` before every push. **PROJECT_HANDOFF.md** at its root is the running step-by-step log; keep adding to it.
- Design mock-ups (artifact canvas): https://claude.ai/artifact/2Le698p26Y947MPNTg8Ky4

## Oliver's rules (non-negotiable)
1. **No EAS native builds without Oliver's OK** (he has a limited number). OTA updates are fine: append a line to `ota.txt` and push to the app branch. `.github/workflows/ota-update.yml` publishes iOS and Android to `preview` and `production`.
2. **No paid API calls** (Tripadvisor, Google Places, Gemini) without asking first. `fetch_tripadvisor.py` exits unless `TRIPADVISOR_PAID_OK=yes`, and the workflows have a `tripadvisor_ok` input that defaults to false. Monthly refreshes or new-hotel runs happen only when Oliver says so. The auto write-ups for new YouTube videos may keep running on their own.
3. **Every change goes to the website and both apps** (iOS and Android). On Android, keep Material You styling.
4. Free fixes: just do them. Double-check for side effects before shipping. Stay inside the GitHub and Supabase free tiers.
5. **Never change the StayOdds scores.** Ratings files in the app (`assets/data/tripadvisor.json`, `google-ratings.json`) must use the compact `{"hotels":{id:{r,n,d,u}}}` format. Only ever produce them with `python3 scripts/sync-ratings-from-site.py <path-to-uil>`; never copy them over from the site.
6. Demo flights must never call Aviationstack (`isDemoFlight` guards this). Save the live calls for real flights.
7. Never type passwords or API keys into anything; Oliver pastes them himself.
8. Every new native build must carry the latest design (all OTA changes are already in the branch).

## State right now
- iOS 1.2.0 (29) is approved and waiting for Oliver to press Release. Android has been submitted (production needs 12 testers for 14 days).
- Live by OTA today:
  - Home version D: near you; Score of the Day and trip photo tiles (`ScoreAndTripTiles` in `components/ScoreOfTheDay.tsx`); chips; the "Plan a trip on the 3D globe" button; Top StayOdds
  - Flip clock on the trip map (draggable, can be hidden)
  - Demo flights on the example trip, plus a one-time demo Live Activity (`lib/demoTrip.ts`)
  - Flight alerts at 24 h and 4 h before, and on landing with local and home time
  - Update-ready banner
  - Tent-mode map-first view on foldables
- Store art: `promo-artwork/final-v3/` (`make_store_shots_v3.py`, `make_header_v3.py`). The 1.2.0 screenshots are locked; upload with the next version. The header can go through the Asset Library.


## Home per device (live by OTA 3 Dec 19:00) — Oliver is reviewing on real devices
- iPhone: `PhoneHomeTop` (WideHome.tsx): 3 near-you squares (`NearbyTopCard squares`, filled with top picks when fewer are nearby or location is off), Score of the Day photo tile, `TripBox` (trip map thumbnail, trip score, next flight, stop photos). The separate globe button was removed.
- Duo folded (portrait, width/height >= 0.6): same with 2 rows of squares and a compact trip box.
- Duo open (`DuoHomeTop`): book (landscape) = map + next flight left, Score of the Day + 6 squares right; half-open laptop pose or upright = map on top with the trip box on it, 6 squares + Score of the Day below. Landscape iPhones also get the book layout.
- iPad (min side >= 740): `WideHomeTop` (P4).
- Mock-ups for all of these are on the canvas (PhoneG, DuoFolded2, DuoOpen3, DuoLaptop2, iPadP4, iPadP4portrait).

## Waiting for Oliver
- iPad Pro Home: Oliver likes **P4** on the canvas (P1's sidebar with a next-flight + trip card at the bottom, plus P2's live trip globe as the big top-left tile next to Score of the Day; then Best near you list, Your other trip tile, Top StayOdds row). **Built and live by OTA (3 Dec 18:46)**: `components/WideHome.tsx` (`WideHomeTop`, `NextFlightCard`), used in TripHome when min(width,height) >= 740 (iPad); landscape = map beside Score of the Day, portrait = map full width on top. The existing iPad tab rail plays the role of P1's sidebar. Next: Oliver picks per-device designs on the canvas (iPhone E/F vs D, Duo folded, Duo open 1/2, Duo laptop pose) and we build each for its own window class.

## Before any store submission
Ask Oliver to confirm he's happy with the design on his devices (the build carries the latest design from every update).

## Next native build (only when Oliver says go)
Status 3 Dec 20:10: every item below now has its code (N1–N13, N15); only N14 (bump the version from 1.2.0 to 1.3.0 in app.json, done just before the build so 1.2 phones keep getting updates until then) is left. Crash reports (N7) use expo-observe, switched on only for 1.3+ builds in app/_layout.tsx.
**Run `python3 scripts/verify-next-build.py` before any build. It lists every item below and shows ✗ for any without code. The EAS build workflow runs it too and stops.** Version bumped to 1.3.0 on 4 Dec 04:10 (N14 ✓); OTAs now also publish to 1.2.0 phones. Earlier status on 3 Dec 19:45: ✓ N3, N8, N9, N10, N10b, N13; ✗ N1, N2, N4, N5, N6, N7, N10c, N11, N12 (code still to write).
- N1 **MUST**: real hotel photos on the Watch app and complications.
- N2 **MUST**: tapping the Watch flight timer opens the iPhone Live Activity or trip.
- N3: Smart Stack background for complications.
- N4: Handoff for trips.
- N5: Android Drive widget.
- N6: photo complications.
- N7: crash on iOS 27.3 beta (CFNetwork/SDWebImage, from expo-image) plus crash reporting.
- N8: Dynamic Island compact layout on the Duo (icon on the leading side; monospaced `Text(timerInterval:)` on the trailing side with minimumScaleFactor).
- N9 **Live Activity redesign (code already in the branch, needs the build):** `targets/widgets/StayOddsLiveActivity.swift` rewritten: Flighty-style curved flight path (flown part in coral, plane rotated along the curve, system ProgressView bar underneath so it keeps moving), LHR/BKK codes with times and cities, destination hotel photo behind the card (App Group `widget-images/<hotelId>.jpg`, else bundled `widget_<region>.jpg`), Lands-in / Departs-in timer, "09:00 at home"; drive-to-hotel version with the hotel photo + score; Dynamic Island expanded = route + path, compact = plane icon + timer (also fixes N8), minimal = progress ring with plane. New optional fields in `StayOddsLiveActivityAttributes.swift` (both copies: targets/widgets and modules/stayodds-widget-bridge/ios, keep them identical) and read in the bridge's `startLiveActivity`. JS already sends them (demo + planner), older builds ignore them. **Compile it in Xcode first: it was written without a Swift compiler.** Mock-up: promo-artwork/live-activity/live-activity-redesign.png.
- N10 **Live Activity states (code in the branch, needs the build):** boarding (last 45 min: gate, seat, terminal big + "departs in", Dynamic Island shows the gate), landed ("Welcome to Bangkok", landing time, home time, tap for directions; flips by itself because staleDate = arrival), hotel nights ("Night 1 of 3" with night dots and the check-out countdown, mode "stay"). New bridge call `updateLiveActivity` (alerts on boarding/landing); JS `refreshLiveActivity()` runs on every app resume and already ships by OTA (does nothing until the build has the bridge call). Still to write (JS, can go by OTA once the build is out): start the "stay" activity on check-in day after 15:00 with nightIndex, and a Gate field in the flight editor.
- N10b **Hotel check-in Live Activity (code in the branch, needs the build):** when there's no flight or drive planned to a stop (`arrival: 'none'`), the Lock Screen shows "Checking in at <hotel>" over a big photo of the hotel, its score, the check-in countdown and the nights; key icon in the Dynamic Island. Tapping still opens directions to the hotel.
- N11 **Watch flight path:** same plane-on-a-curve design on the Watch app and complications, linked to the iPhone timer (do together with N2).
- N12 **Android live flight notification:** Android 16 progress-style notification (Notification.ProgressStyle) with the plane as the tracker icon, LHR → BKK segments and the destination photo as the large icon; falls back to today's countdown notification on older Android.
- N16 **Android widgets: hotel brand logos (code written, needs the build):** every Android widget now shows the hotel brand's logo on a small white plate under the top row, like the iPhone widgets' BrandLogoChip (`applyBrandLogo` in StayOddsAndroidWidgets.kt, `widget_brand_plate` in the card layout; the plugin bundles assets/brand-logos as res/drawable/logo_<slug>.png, the same keys the app already sends). Per-row logos in the expanded lists are not done yet.
- N17 **Android widgets: bigger text + hotel rows (code written, needs the build):** text scales with the widget's size (`applyCardScale`: title 16/19/22sp, detail 12/13.5/15.5sp), and the watchlist, near-you (large) and trip (large) widgets list hotels as rows filling the widget: orange % pill, bold name, brand logo on a white plate, each row opens that hotel (`fillHotelRows`, layout `stayodds_widget_row.xml`). Oliver's screenshot 3 Dec 21:41: small text with an empty lower half.
- N18 **Price-drop alert notifications (code written, needs the build):** `notifyNow(title, body, url)` on the widget bridge: iOS `StayOddsNearby.notifyNow` (immediate UNNotificationRequest, thread `stayodds-price`), Android `PriceAlerts.kt` (channel "Price drops"). `lib/priceWatch.ts` already calls it when present. Everything else (the alert switch under a hotel's live price, 12-hour re-checks only for hotels the user switched on, Home "Price drop" cards) shipped by OTA on 4 Dec.
- N19 **First launch gets the newest design:** `updates.fallbackToCacheTimeout` 0 → 3000 in app.json, so a fresh install that's online waits up to 3 seconds for the latest over-the-air update instead of opening the older built-in one (the "A newer StayOdds is ready · Restart" banner still covers slow connections).
- N3 (changed 4 Dec): Smart Stack complications already use the hotel/trip photo; now brighter (opacity 0.9, light shade). Dark colour only when there's no photo.
- N20 **Flight Live Activity country photo:** a flight with no hotel photo (e.g. started from the Watch timer) shows the destination country's photo: airport → nearest hotel's country → regional photo, cached from its Wikimedia copy (lib/liveFlight.ts, cacheWidgetPhoto).
- N21 **Aircraft type:** Aircraft field in the flight editor (auto-filled when the flight-status lookup returns it; the updated edge function must be redeployed in the Supabase dashboard), Boeing/Airbus/Embraer logo badge on flight cards (Commons, public domain), model in the Live Activity flight code ("TG917 · 787-9").
- N22 **Airline + aircraft logos everywhere (native):** 323 airline logos (airline_<iata>.png, ≤240×64) and Boeing/Airbus/Embraer logos (aircraft_<maker>.png) in assets/flight-logos, bundled by plugins/withStayOddsExtensions.js (FLIGHT_LOGO_FILES) into the iOS widgets extension (home screen, StandBy, CarPlay, Live Activity), the Watch app, the Watch complications and Android res/drawable. Flight snapshots and the Live Activity / Android notification payloads carry airlineLogoKey, aircraftLogoKey, aircraft (lib/aircraft.ts flightLogoKeys). Shown by FlightLogoStrip (StayOddsSnapshot.swift) on the Next Leg + Trip widgets, Live Activity flight/boarding/expanded, Watch flights list + flight card, Watch rectangular complication (full-colour faces), Android trip widget (white plates) and as the Android live notification's large icon.
- N23 **Airline logos in the app:** lib/airlineLogoAssets.ts (generated from uil/data/airline-logos, credits in assets/airline-logos/credits.json, plus airline name → code), AirlineBadge on leg cards, airline logo in the FlightPassCard board header (works by OTA). Club Med brand logo added (Wikidata). Still without a free logo: Maldivian (Q2), Virgin Australia (VA), China Eastern (MU), China Airlines (CI), SriLankan (UL).
- (OTA, 4 Dec) **Map logo plates are real map pins:** components/LogoPinIcons.tsx draws each white plate (brand logo, name, %) off screen, captures it with react-native-view-shot and gives it to expo-maps as the annotation/marker icon (anchor at the tip), so plates no longer drift while the map moves (the camera-projected overlay could not follow Apple's 3D globe). Used for trip maps (logoPins) and the Explore map when zoomed in (≤40 hotels on screen). **Pin to widget:** hold the hotel photo on a hotel page → the hotel goes first in the widget shortlist (lib/widgetSync pinHotelToWidget), so the Hotel Score widget shows it with no trip. **Demo Live Activity** uses the Thailand photo (r_thailand) instead of the Maldives fallback.
- N25 **Several pinned hotel widgets (native, next build):** "Pin to widget" now keeps up to 5 hotels (OTA: they head the widget shortlist and are choosable per widget via Edit Widget). Native: iOS HotelEntityQuery.defaultResult gives each newly added Hotel Score widget the newest pinned hotel no other widget shows (WidgetCenter currentConfigurations); Android PinnedHotelWidgetProvider keeps a hotel per widget id (prefs stayodds_pinned_hotel_<id>), new widgets take an unused pinned hotel, arrows change only that widget. Snapshot field pinnedIds.
- N26 **C+ Live Activity (Oliver chose it, 4 Dec; mockup canvas https://claude.ai/artifact/WcgYew8mjnHSurVK36jeRj):** flight before/in the air uses FlightPhotoLockScreen: full destination photo (top/bottom gradient), StayOdds key + wordmark, airline + aircraft plates, board on dark glass with amber FlapText landing time, coral progress, hotel plate (hotelLogoKey/hotelName + %). Dynamic Island: PhotoRing (photo in a coral progress ring) with airline plate, route + hotel line, amber flaps; compact/minimal photo ring. New attributes hotelName, hotelLogoKey (both attribute files + bridge); liveFlight fills them via widgetSync.hotelBrief.
- N27 **C+ widgets (iOS):** WFlap amber split-flaps for times and days only (scores stay in bold StayOdds type, Oliver's call), cplusPanel dark glass panels, CPlusMark key + wordmark headers, Next Flight widget on the trip's destination photo with departure flaps (small + new medium), and every photo widget keeps its photo in CarPlay/StandBy-style removed backgrounds (PhotoWhenBackgroundRemoved draws it as content when showsWidgetContainerBackground is false and rendering is full colour). Design sheet: board DesignSheet on https://claude.ai/artifact/WcgYew8mjnHSurVK36jeRj. Still to restyle: Android widgets (amber times), Watch flight card photo.
- N28 **C+ extras:** Shortlist medium widget = 3 photo tiles (brand logo, name, bold %); Watch flight card on the destination's bundled picture (only when that region is bundled, never a stand-in); Android trip widget shows days and flight times in amber monospace (SpannableString).
- N24 **Logo pins on the trip planner maps (JS, also by OTA):** `logoPins` on TripRouteMap (TripsBuilderScreen embedded + full-screen maps): each stop as a white plate with the brand logo (or short name) and its StayOdds %, stop number in a coral dot; overlapping stops fall back to the % pill. Home maps keep the big photo cards (`hotelCards`).
- The new store screenshots.
- Native modules worth adding while building: `expo-linear-gradient` (Home tiles currently use stacked Views instead).

## Testing locally (what Claude Code can do that the cloud session can't)
`npm ci --legacy-peer-deps`, then `npx tsc --noEmit` and `npx expo lint`. To try the app on the iOS simulator or Android emulator, use `npx expo run:ios` or `npx expo run:android`. This is a local dev build and doesn't use EAS credits. `ios/` and `android/` are generated (CNG), so never edit them by hand.

---

