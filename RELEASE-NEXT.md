> **Current release is 1.1.0** — see `store/RELEASE-1.1.0.md` for the TestFlight/App Store/Play text and checklist. The 1.0.1 notes below are history.

# Next Release: StayOdds v1.0.1 (Native EAS Binary Rebuild — iOS & Android)

Apple approved **1.0 (build 15)**, which is live on the App Store without OTA updates. **v1.0.1** (`ios.buildNumber: "2"`, `android.versionCode: 2`) adds new native modules (`expo-hinge`, `expo-glass-effect`, bundled `Fraunces` & `Plus Jakarta Sans` fonts, automatic Dark Mode) and therefore ships as a fresh native EAS binary build for both iOS and Android (`eas build --platform all --profile production`).

## v1.0.1 Cross-Platform UI/UX & Foldable Upgrade (30 Nov)

- **Bottom Navigation Consistency (`FloatingTabBar.tsx`, `app/(tabs)/_layout.tsx`):** Folded Android phones now use the exact same 5-tab bar as iOS (`Home`, `Explore`, `Map`, `Compare`, `Insights`), with `Watch` and `Deals` moved to compact Liquid Glass header pills on `TripHome.tsx`.
- **Map Clustering, Score-Pill Pins & Synced Carousel (`lib/mapCluster.ts`, `NativeHotelMap.native.tsx`, `map.tsx`):** Dense markers cluster into count bubbles when zoomed out and expand into color-coded StayOdds % score pills (`96%` burnt-orange for Uncharted Verified, teal for Global, rose for Saved) when zoomed in. Added a horizontal swipeable bottom card carousel synced with the map camera and a collapsible tablet/foldable drawer shrinking to a floating pill (`World · N stays`).
- **Home Discovery Chips & Explore Card Carousels (`TripHome.tsx`, `ExploreCardGallery.tsx`, `explore.tsx`):** Added 1-tap horizontal discovery chips (`3 MICHELIN Keys`, `Maldives Overwater`, `Best Value 5★`, `Hidden Gems`, `Winter Sun`) under the Home search bar and horizontal swipeable photo galleries with pagination dots directly on Explore cards.
- **1-Tap Split Compare (`SplitComparePane.tsx`, `HotelDetailContent.tsx`, `explore.tsx`):** Added a `"Compare with…"` button in the dual-pane Explore detail header so tapping a second hotel turns the right pane into an instant side-by-side StayOdds category breakdown.
- **Named Trip Shortlists (`lib/store.tsx`, `ShortlistModal.tsx`):** Upgraded saved hotels so users can organize favourites into named trip collections (e.g., `Maldives 2027`, `Japan & Vietnam`) alongside `All Saved`.
- **Editorial Typography, Adaptive Dark Mode, Haptics & iOS 26+ Liquid Glass (`lib/theme.ts`, `GlassSurface.tsx`, `lib/haptics.ts`):** Enabled `"userInterfaceStyle": "automatic"` with warm-charcoal Dark Mode (`#141312` canvas / `#1E1C1A` elevated cards), bundled `Fraunces` serif + `Plus Jakarta Sans`, added `expo-haptics` light impact feedback, and wrapped floating map/header controls in `expo-glass-effect` (`GlassView`) guarded by `isGlassEffectAPIAvailable()` and `AccessibilityInfo.isReduceTransparencyEnabled()`.
- **iPhone Duo & Android Foldable Posture Support (`lib/layout.ts`, `map.tsx`, `HotelDetailContent.tsx`, `explore.tsx`, `compare.tsx`):** Integrated `expo-hinge` + `react-native-safe-area-context` for unified Tabletop (`40pt` horizontal fold division band splitting Map/YouTube video on top and carousel/scorecard on bottom), Book/Unfolded vertical crease clearance in Explore & Compare, `verticalBarEdge` safe-area padding, and fold-preserved hotel/map camera state. Verified `eas.json` uses `"image": "latest"` (SDK 58 / Xcode 27.1+) for edge-to-edge iPhone Duo builds.

## Earlier changes included in v1.0.1 (since iOS build 15)

- Photo viewer & hero formatting + Telegraph links: fixed full-screen PhotoViewerModal so the thumbnail strip no longer squeezes photos into a thin letterbox strip, gave hotel hero photos generous responsive proportions on wide Duo/tablet screens, and removed isthewaterfree.com redirect links from Telegraph/third-party critic reviews (30 Nov).
- Hotel groups & Insights accuracy: fixed loose brand matching so City of Dreams - Morpheus is no longer classified under Dreams Resorts / Hyatt, independent "Auberge" inns aren't grouped into Auberge Resorts, added Unbound/Curio/Orient Express to parent groups, and labelled Local rivals explicitly with "Beaten by" (30 Nov).
- Award lists & map filters: added Travel + Leisure World's Best 100 and LA LISTE Top 1000 lists, explainers, and map filters to match stayodds.com; updated MICHELIN 1 Key total to 2,017 (30 Nov).
- Map tab redesign & Duo layout: 3D satellite map on iOS, floating dark stays sheet, small 13pt dot pins, dark top strip, docked panels in Duo attach/landscape mode, 2-column Insights on open Duo, strict 8-region map chips, and corrected hotel pins (cache v26, 29–30 Nov).
- Expanded directory to 1,653 hotels (256 brand batch + 38 T+L World's Best 2026 + 5 Aman hotels), refreshed bundled Tripadvisor ratings (1,313 hotels), Google ratings (1,298), and guest ranks, plus all remaining map pins and verified photos (29 Nov).
- No 'last checked/updated' dates next to guest ratings or on Insights (Oliver, 29 Nov).
- Guest score: the box says Guests (not Google Guests) and lists every source (Tripadvisor, Google, verified booking guests) with rating and review count; the combined score always beats a Google-only one; app cache v24 so everyone recalculates. Share, ranked-list and brand sheets no longer sit under Android's status bar (lib/useSheetTop.ts).
- Hotel tabs: tapping a tab scrolls down to its section. (HotelDetailContent.tsx)
- New share cards (hotel, head to head, top 3): light sand design with the hotel's own photo, every rating source with review counts, ranks, price, best months, and the winner with reasons (or tie-breakers). Square, wide 16:9 and story sizes. (ShareCardV2.tsx, lib/shareCard.ts, reads stayodds.com/data/share-facts.json)
- Hotel photos open full size: tap the main photo or any small photo for a full-screen, swipeable viewer with every photo (+N on the last thumbnail). (PhotoViewerModal.tsx)
- Replace the iPad screenshots: the ones with Apple show the side menu over the page. Fixed set is on the
  `mockups` branch under `store/` (made from commit `f04a395` or later).
- Upload fresh iPhone screenshots too, so they show the tab cards.

## Changes since build 15

- Every 'Nth of N' (hotel pages, award winners, brand tabs) opens the full ranked list, this hotel highlighted
- Brand picker (layout B): one row of all hotels, groups and top brands, plus an 'All brands' sheet with search
- Price against quality by brand on Insights: which brands give the most for the money, each brand's value panel, and which brand inside each group is worth its price
- Brand and hotel-group tabs on Insights (Marriott, Hilton, Hyatt, IHG, Accor and 45 brands), each with shareable insights
- Share card and Copy link on every insight; balanced StayOdds key and wordmark on share cards and the home header
- Hotel tabs as cards with each tab's headline number (row on wide screens, stacked on phones)
- Hotel pages in tabs: Scores / What guests say / Before you book / Prices; photo strip from the website
- Explore: the filter button no longer flashes into the folded Duo rail
- Hotel text translated with the website's translations
- Orange title bars on Map, Holiday Dates and Guest Insights
- Family & Kids filter uses the hand-checked list; search knows Dominican Republic, Turks & Caicos, Bahamas, Jamaica, China
- Saved Tripadvisor and Google ratings refreshed (incl. Maçakızı, new family and China hotels)
- Language sheet fits any screen (two columns, scrolls, close button)

Keep this list up to date with every app change (newest first).
