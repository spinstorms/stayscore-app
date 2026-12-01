# StayOdds — Engineering Handover for Claude

**Generated:** 2026-12-01  
**Owner:** Oliver Khademi (`o.khademi@mac.com`, Apple Team `28FL3NRRMJ`)  
**Product:** StayOdds (*The Uncharted Itinerary*) — Luxury Hotel Score Compare ("Real guests vs. the critics")

---

## 1. Repositories & Branches

| Repo | Local Path | Active Branch | Role |
|---|---|---|---|
| `spinstorms/stayscore-app` | `/home/antigravity/spinstorms/stayscore-app` | `app-duo-foldables-and-website-parity` | Expo SDK 58 / React Native 0.88.1 iOS, iPadOS, watchOS & Android app |
| `spinstorms/uncharted-itinerary-live` | `/home/antigravity/spinstorms/uncharted-itinerary-live` | `main` | Website source, master hotel data (`data/`), CSS/JS assets, GitHub Actions publisher |
| `spinstorms/stayodds-live` | `/home/antigravity/spinstorms/stayodds-live` | `main` | Generated static site served at `https://stayodds.com` |

---

## 2. Current Build, Store & EAS Status

- **Expo Project:** `@uncharteditinerarys-team/stayodds` (`projectId: e621c691-ee57-434a-aade-abd7bbb908c1`)
- **App Version:** `1.1.0` (`runtimeVersion.policy: "appVersion"`)
- **Bundle IDs & Active EAS Provisioning Profiles (ALL 3 SAVED ON EAS):**
  1. `StayOdds` (`com.stayodds.app`) — Profile `2NC5TS48GB`
  2. `StayOddsWidgets` (`com.stayodds.app.widgets`) — Profile `32775G8PVU`
  3. `StayOddsWatch` (`com.stayodds.app.watchkitapp`) — Profile `X238V6H74F`
  - Shared App Group: `group.com.stayodds.app`
- **Latest iOS Production Build (`1.1.0 (22)`):**
  - Build `719a011d-7c4f-4da1-b8e1-8771d82841ce` **SUCCEEDED** (all 3 targets compiled, signed & archived in 8m49s).
  - Auto-submit: `https://expo.dev/accounts/uncharteditinerarys-team/projects/stayodds/submissions/65e0fb12-08e7-4b9c-8989-76ced7c64a91`
  - **Watch out for `ITMS-90473`:** If TestFlight upload rejected due to `CFBundleVersion` mismatch (`StayOdds` auto-incremented to `22` while `StayOddsWidgets`/`StayOddsWatch` had `CURRENT_PROJECT_VERSION = '1'` in `plugins/withStayOddsExtensions.js`), sync `CURRENT_PROJECT_VERSION` across all 3 targets.
- **Latest Android APK Build (`preview`):**
  - Build `539dd0db-939e-4f73-98c2-58b606fefece` (commit `bc54a0e`, includes `plugins { id 'expo-module-gradle-plugin' }` Gradle fix + all 4 artwork/logo resizable Android widgets).
- **OTA Updates (`ota-update.yml`):** Free, instant JS updates on `1.1.0` — **do NOT trigger native EAS builds unless native code changes** (Oliver wants to conserve EAS build credits).
- **Expo Doctor (optional next native build):** 5 minor/patch Expo SDK 58 packages (`expo`, `expo-file-system`, `expo-router`, `expo-sharing`, `expo-splash-screen`) can be aligned with `npx expo install --fix` before the next native build.

---

## 3. Architecture & Key Rules

### Never commit `ios/` or `android/`
Both native folders are generated via Continuous Native Generation (`npx expo prebuild --clean`). All native extensions, assets, manifests, and Xcode targets live in:
- `plugins/withStayOddsExtensions.js` — Config plugin that:
  - Initializes `PBXTargetDependency` & `PBXContainerItemProxy` in `project.pbxproj` (required so `xcode.addTarget()` wires `StayOddsWatch` and `StayOddsWidgets` into `StayOdds.dependencies`).
  - Uses `xcodeProject.addPbxGroup([], ...)` (empty array!) so `.swift` files are NOT accidentally added to the main `StayOdds` target.
  - Copies SwiftUI sources + widget-sized resort artwork (`targets/artwork/widget_*.jpg`, 640×360/630×420 to respect WidgetKit's 30 MB RAM limit and Android RemoteViews Binder limit) + `stayodds-logo-white.png` + watchOS `1024×1024` `Assets.xcassets/AppIcon.appiconset`.
  - Copies Android Kotlin widgets (`targets/android-widgets/StayOddsAndroidWidgets.kt`) + XML layouts/drawables and registers all 4 `AppWidgetProvider` receivers in `AndroidManifest.xml`.
- `modules/stayodds-widget-bridge/` — Local Expo module (`StayOddsWidgetBridge`) with:
  - `expo-module.config.json` (`"platforms": ["apple", "android"]`, `"podspecPath": "StayOddsWidgetBridge.podspec"`).
  - `android/build.gradle` using `plugins { id 'com.android.library'; id 'expo-module-gradle-plugin' }` (NOT `apply plugin:`).
  - `ios/StayOddsWidgetBridgeModule.swift` (writes JSON snapshot to `group.com.stayodds.app`, pushes to Apple Watch via `WCSession.updateApplicationContext`, reloads WidgetKit timelines).
  - `android/src/main/java/com/stayodds/widgetbridge/StayOddsWidgetBridgeModule.kt` (writes SharedPreferences + broadcasts `ACTION_APPWIDGET_UPDATE` to all 4 widget providers).
- `lib/widgetSync.ts` — Wired into `lib/store.tsx` to automatically sync trips, shortlist & latest filmed review.

### Bundled Offline Media (`lib/bundledMedia.ts`)
- Statically `require()`s **476 images**: **286 hotel photos** (`assets/card-photos/`, 21 MB), **178 brand logos** (`assets/brand-logos/`, 2.2 MB — including `four-seasons.png`, `capella.png`, `aman.png`, `soneva.png`, `rosewood.png`, etc.), and **12 destination hero images** (`assets/images/hero/`, 4.7 MB).
- Always use `expo-image` (`contentFit="cover"`, `cachePolicy="memory-disk"`) + `resolveHotelPhotoSource()` / `resolveBrandLogoSource()`. **Do NOT use `react-native`'s `<Image>` for remote URLs** (migrated all remaining usages to eliminate iOS 27.3 beta `RCTImageLoader` / `RCTComponentViewFactory` crash `F22A4BEC`).
- Never use `.toLocaleString()` on numbers (iOS 27.3 beta `libicucore.A.dylib` crash); always use `lib/format.ts` (`fmtNum`).

---

## 4. What Was Just Shipped (Ready in `HEAD` + Free OTA)

1. **Home Screen (`components/TripHome.tsx`):**
   - Removed giant top hero banner; compact header with iPadOS/foldable floating-toolbar clearance (`paddingTop: insets.top + 54` on iOS `width >= 580`).
   - Centered 6 editorial photo Storyline bubbles + 2 spacious spotlight cards (`3D Trip Planner` + `The Uncharted Itinerary` using clean hotel/area photo instead of busy YT thumbnail).
   - **iPad & Unfolded Foldable (`width >= 580`):** 4-column `TOP STAYODDS RIGHT NOW` photo grid (8 cards on 1024px+), 3-column `FILMED BY US · RECENT STAYS`, and `EXPLORE BY DESTINATION` photo pills.
2. **Half-Folded / Tabletop Map (`app/(tabs)/(map)/map.tsx`):**
   - Filled the empty dark lower space in `isTabletop` mode with a **Selected Hotel Quick Verdict** bar + **More Top Stays in View** tappable rows.
   - Added iPadOS floating top toolbar clearance (`topOffset` / `rightControlsTop`) so the left `World` sidebar never overlaps the native iPadOS toolbar.
3. **Trip Planner (`components/TripsBuilderScreen.tsx`):**
   - Removed duplicate 3-circle action row and compacted the summary scoreboard so Stop 1 & Stop 2 are visible immediately.
   - Prominent **`+ Add Hotel`** and **`+ Add Flight`** primary buttons + compact Share/More icon buttons.
   - **Smart price filtering** in Trip Map search (e.g. `"Bangkok £150"`, `"Bali $200"`, `"Vietnam under £120"`) with live `≤ £150/night` pill badge.
   - iPadOS top toolbar clearance on `floatingTopStack`.
4. **Asia Budget/Midscale Chain Hotels (`uncharted-itinerary-live/data/world-hotels.json`):**
   - Added **16 real Marriott, Hilton & Hyatt budget/midscale properties** (Moxy, Courtyard, Aloft, Fairfield, Hilton Garden Inn, Hyatt Place) across Thailand (Bangkok, Phuket, Chiang Mai), Indonesia (Bali), Vietnam (Da Nang, Hanoi), and Malaysia (Kuala Lumpur).
5. **Website (`uncharted-itinerary-live` → `stayodds.com`):**
   - Fixed Insights Dark Espresso header contrast (`assets/stayodds-insights-brands.js` + `scripts/insights_template.html`), desktop 3-column Compare grid (`#consensusList`), lighter Compare selector box, and verified AdSense compliance (`ads.txt`, `ca-pub-4618281487216833`, `/privacy/`, `/terms/`, `/contact/`, `/about/`, `/methodology/`, `robots.txt`).
6. **App Store Promotional Artwork (Artifacts):**
   - Regenerated bold, full-width `app-store-header-3840x1646.png`, `app-store-feature-1600x900.png`, and `app-store-universal-5244x2950.png` showcasing 4 feature cards (97% Scorecard, Widgets + Watch, 3D Trip Planner + Live Rates, Head-to-Head Compare).

---

## 5. Recommended Next Steps for Claude (v1.1.1 / v1.2)

1. **Check TestFlight Submission `65e0fb12`:** If Apple flagged `ITMS-90473` (`CFBundleVersion` mismatch on `StayOddsWidgets`/`StayOddsWatch`), sync `CURRENT_PROJECT_VERSION` in `plugins/withStayOddsExtensions.js` (and run `npx expo install --fix` for 20/20 `expo-doctor`) before the next native build.
2. **Per-Hotel Photo + Hotel Brand Logo in Widgets (Oliver's requested next widget upgrade):**
   - Copy the active shortlisted/trip hotel's bundled photo + brand logo (e.g. `four-seasons.png`, `capella.png`, `aman.png` from `assets/brand-logos/`) into the shared App Group container (`group.com.stayodds.app`) via `StayOddsWidgetBridge` (or bundle `assets/brand-logos/` — only 2.2 MB — into `StayOddsWidgets` directly!).
   - Upgrade **Pinned Hotel Widget** to show **that exact hotel's photo + brand logo**, and upgrade **Trip Countdown Widget** to generate a **rotating multi-entry WidgetKit timeline** cycling through each stop's city, country, hotel photo & brand logo.
   - Add `AppIntent` customization toggles (show hotel brand logo vs. StayOdds logo, photo vs. minimal editorial style).
3. **Wire new Asia budget hotels into the nightly/live StayOdds directory pipeline:** Run the `uncharted-itinerary-live` directory builder / `stayodds-directory.json` enrichment so the 16 newly added Asia Courtyard/Moxy/Aloft/HGI/Hyatt Place properties also get live Google/Tripadvisor guest scores and appear in `stayodds-index.json`.
4. **Always run `npx tsc --noEmit` before pushing** and **ask Oliver before triggering any paid/limited EAS native build** (use `ota-update.yml` for free JS-only updates).

---

## 6. Just Added (v1.1.1 Native-Ready + Live in JS OTA) — Flights, Starlink Wi-Fi & Multi-Size Watch Complications

- **Starlink In-Flight Wi-Fi Detector (`lib/flights.ts`):**
  - `checkStarlinkStatus(carrierOrFlight)` detects airlines with Starlink Aviation live (`QR` Qatar Airways, `HA` Hawaiian, `BT` airBaltic, `XE` JSX, `ZG` ZIPAIR) or rolling out (`AF` Air France, `UA` United, `SK` SAS, `WS` WestJet, `VS` Virgin Atlantic, `BA`/`IB`/`EI` IAG).
  - Wired into the Trip Planner Leg Editor (`components/TripsBuilderScreen.tsx`) with an instant emerald `🛰 Starlink Wi-Fi` card + one-tap **Check live flight times →** Google Flights status link.
- **Small Pinned Hotel Widget Fix (`targets/widgets/StayOddsWidgets.swift`):**
  - Fixed `.systemSmall` score pill truncation (`...`) by stacking the coral `%` pill cleanly above the hotel name in a `VStack`.
- **Apple Watch Companion Upgrade (`targets/watch/StayOddsWatchApp.swift`):**
  - Added a 3rd vertical tab (`FlightsWatchView`) with an interactive **Flight Timer** (`Start / Pause / Reset`) + synced **Trip Flights** list showing route, duration, and `🛰 Starlink Wi-Fi` badges.
- **Multi-Size Apple Watch Complications (`targets/watch/StayOddsWatchComplications.swift`):**
  - Built 3 complications supporting all 4 watchOS sizes (`accessoryCircular`, `accessoryCorner`, `accessoryRectangular`, `accessoryInline`):
    1. `TripCountdownComplication`
    2. `PinnedHotelComplication`
    3. `FlightStarlinkComplication`
  - **Note for Claude (next native build):** On watchOS 10+, for complications to appear in the Watch Face Gallery, register a dedicated watchOS WidgetKit extension target (`com.stayodds.app.watchkitapp.widgets`) in `plugins/withStayOddsExtensions.js` & `app.json` (`appExtensions`) with `StayOddsWatchComplications.swift` + `@main WidgetBundle` (and add its provisioning profile on EAS once).
- **Optional Live Flight Times APIs (when ready to go beyond Google Flight Status deep links):**
  - **AeroDataBox (via RapidAPI):** Easiest/cheapest JSON REST API for flight number → real-time departure/arrival times, gate, aircraft type (B777/A350/A321neo — which can even refine Starlink probability by aircraft!).
  - **FlightAware AeroAPI:** Gold-standard live flight tracking & delay webhooks.
  - **iOS Dynamic Island / Live Activities (`ActivityKit`):** Ideal next step for active flight countdowns and check-in day countdowns on Lock Screen.
- **Widget Functionality Ideas for v1.2:**
  - Interactive iOS 17 `AppIntent` **Next / Prev** arrows on the Shortlist & Trip widgets to cycle hotels directly on the Home Screen without opening the app.
  - **Exact per-hotel photo + hotel brand logo** (e.g. Four Seasons / Capella / Aman logo from `assets/brand-logos/`) synced into `group.com.stayodds.app`.
  - **Rotating Trip Countdown timeline** cycling through each stop's city, country, and hotel photo every 20 minutes.
  - **Deals & Holidays Redesign (`6ceba01`):** Deals is now emerald-teal with `eSIMs & Travel` / `Promo Codes` / `Shopping & Gear` tabs; Holidays is midnight-slate & champagne-gold; orange `#E8501A` is reserved exclusively for **Watch**; `UnchartedHubBar` uses consistent floating Apple Liquid Glass across all 3 screens.

