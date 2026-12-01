# StayOdds 1.1.0 — TestFlight, App Store and Google Play pack

Prepared 1 Dec 2026 after a review of the `app-duo-foldables-and-website-parity` branch (fixes in commit `d20cee5`).
Every line below describes something that is actually in the 1.1.0 code. Features that are coded but never switched on
(Live Activities / Dynamic Island, Android ongoing flight notification, Material You colours) are deliberately left out.

> **Do not paste this into `store.config.json` without meaning to publish:** any change to that file on this branch
> runs `store-metadata.yml`, which pushes the listing text straight to App Store Connect.

---

## 1. iOS — TestFlight

**Build:** EAS `production` profile, iOS. Version `1.1.0`, build number auto-increments from 22 → **23**.
**Runs on the `production` OTA channel**, runtime `1.1.0` (same as build 22).

### "What to Test" (TestFlight → build 23 → Test Details)
```text
StayOdds 1.1 (build 23) — please check:

1. Widgets: long-press the Home Screen, add each StayOdds widget (Trip Countdown, Pinned Hotel, Shortlist, Latest Filmed Stay). On Pinned Hotel, tap ‹ and › to flip through your shortlist.
2. Apple Watch: open StayOdds on the Watch (Trips, Flights, Shortlist pages) and add a StayOdds complication to a watch face.
3. Spotlight: swipe down on the Home Screen, search a hotel name (e.g. "Ungasan") and tap the StayOdds result.
4. Trip Planner: open the example trip, tap "Fly My Trip", add a hotel and a flight, export to Calendar.
5. Map, Explore, Compare and photos should load quickly and scroll smoothly; no crashes on iOS 27.3.
6. iPad and iPhone Duo: check the side rail and split screens.

Send feedback with a screenshot from TestFlight (take a screenshot, tap Share Beta Feedback).
```

### App Store version 1.1.0 — "What's New"
```text
What's new in StayOdds 1.1:
• Trip Planner: build multi-hotel trips, see every stop on a 3D map and fly the route stop to stop, add flights and transfers, and export to your calendar
• Home Screen widgets: your next trip, a pinned hotel you can flip through, your shortlist and our latest filmed stay
• An Apple Watch app with trip countdown complications
• Find StayOdds hotels straight from Spotlight search
• A new Home screen, faster photos and smoother navigation
• A bigger Compare stage with a clear winner and the reasons why
• Better iPad, iPhone Duo and Dark Mode layouts, and stability fixes
```

### Promotional text (170 max — can be changed any time without review)
```text
Compare 3,900+ luxury hotels by real guest scores, the critics and our own stays. New in 1.1: Trip Planner, Home Screen widgets and an Apple Watch app.
```

### Subtitle (30 max) — unchanged
```text
Real guests vs the critics
```

### Keywords (100 max)
```text
luxury hotel,hotel reviews,trip planner,compare,maldives,michelin,resort,villa,widget,travel,bali
```

### Description (replace the current one)
```text
StayOdds helps you choose a luxury hotel the honest way: by what real guests say, what the critics think and what we found when we stayed there ourselves.

Every hotel gets a StayOdds %, your odds of a great stay, worked out from guest reviews, the leading critics' lists (MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure and LA LISTE) and, for the hotels we've filmed, our own stay.

WHAT YOU CAN DO
• Plan multi-hotel trips: add stops, flights and transfers, see the route on a 3D map, check room prices where available in 9 currencies, export to your calendar and share a Trip Card
• Describe your trip in plain English, like "sunny Caribbean in January", and see hotels that fit
• Compare two or three hotels side by side with a clear winner and the reasons why
• Explore 3,900+ luxury hotels on a 3D globe and map with StayOdds score pins
• See where critics and guests disagree, which luxury brands beat their price level, and where the best value is
• Watch full hotel reviews and travel shorts from The Uncharted Itinerary
• Check Christmas, Easter and peak holiday dates alongside the best months to go

ON YOUR HOME SCREEN AND WRIST
Widgets for your next trip, a pinned hotel, your shortlist and our latest filmed stay, an Apple Watch app with complications, and hotels in Spotlight search.

MADE FOR BIG SCREENS
Side-by-side layouts on iPad and iPhone Duo, a side rail for quick navigation, and Dark Mode throughout.

HONEST BY DESIGN
No sign-up and no ads. Nothing is invented: ratings come only from real published sources. If you book through one of our links we may earn a small commission at no extra cost to you. It never changes a score.

From The Uncharted Itinerary, a UK luxury travel channel.
```

### App Review notes
```text
No account or login is needed. Open Home to search hotels, or open Trips to try the Trip Planner (an example trip is included). Explore, Map, Compare and Insights work straight away. Widgets: add any StayOdds widget from the Home Screen. Apple Watch: the Watch app shows the user's own trips and shortlist. Hotel scores come from published guest reviews, critics and our own filmed stays. Booking links open partner sites in the browser and may be affiliate links.
```

### Screenshots needed for App Store review (not for TestFlight)
| Slot | Size | Source |
|---|---|---|
| iPhone 6.9" (required) | 1320 × 2868 | `mockups` branch → `store/apple-iphone-6.9__*.png`, or Mac simulator script |
| iPad 13" (required, the app supports iPad) | 2064 × 2752 | `store/apple-ipad-13__*.png` |
| **Apple Watch (required now there's a Watch app)** | e.g. 422 × 514 (Ultra) or 416 × 496 (Series) | Watch simulator on the Mac: ⌘S in Simulator. 1 to 10 images |
| iPhone Duo (optional showcase) | 1398 × 2034 / 1902 × 1338 | `store/apple-duo*__*.png` |

The screenshots in `app-store-screenshots/` (30 Nov) show the old 6-tab bar and old Home, so replace them.

---

## 2. Android — Google Play Console

**Build:** EAS `production` profile, Android → signed `.aab`. Version `1.1.0`, versionCode auto-increments to **3**.
The first `.aab` for an app must be uploaded by hand in Play Console (EAS can submit later ones once a Google service
account key is added).

**New personal developer account rule:** production access needs a closed test with **12+ testers opted in for 14
days in a row**. Start that clock tonight. Use **Internal testing** at the same time for your own Pixel Fold (no review,
available in minutes).

### Release name
```text
1.1.0 (3)
```

### Release notes — "What's new" (500 max)
```text
StayOdds 1.1:
• Trip Planner: multi-hotel trips on a 3D map, flights and transfers, calendar export
• Home screen widgets: next trip, a pinned hotel you can flip through, your shortlist and our latest filmed stay
• New Home, faster photos and smoother navigation
• Bigger Compare stage with a clear winner and why
• Better foldable and tablet layouts, including tabletop mode on Trips
• Stability fixes
```

### Short description (80 max)
```text
Compare luxury hotels by real guest scores, critics and our own filmed stays.
```

### Full description (4,000 max)
```text
StayOdds helps you choose a luxury hotel the honest way: by what real guests say, what the critics think and what we found when we stayed there ourselves.

Every hotel gets a StayOdds %, your odds of a great stay, worked out from guest reviews, the leading critics' lists (MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure and LA LISTE) and, for the hotels we've filmed, our own stay.

WHAT YOU CAN DO
• Plan multi-hotel trips: add stops, flights and transfers, see the route on a 3D map, check room prices where available in 9 currencies, export to your calendar and share a Trip Card
• Describe your trip in plain English, like "sunny Caribbean in January", and see hotels that fit
• Compare two or three hotels side by side with a clear winner and the reasons why
• Explore 3,900+ luxury hotels on an interactive map with StayOdds score pins
• See where critics and guests disagree, which luxury brands beat their price level, and where the best value is
• Watch full hotel reviews and travel shorts from The Uncharted Itinerary
• Check Christmas, Easter and peak holiday dates alongside the best months to go

ON YOUR HOME SCREEN
Resizable widgets for your next trip, a pinned hotel you can flip through, your shortlist and our latest filmed stay.

MADE FOR FOLDABLES AND TABLETS
Side-by-side comparisons when unfolded, a navigation rail on foldables and tablets, tabletop mode in the Trip Planner, and Dark Mode throughout.

HONEST BY DESIGN
No sign-up and no ads. Nothing is invented: ratings come only from real published sources. If you book through one of our links we may earn a small commission at no extra cost to you. It never changes a score.

From The Uncharted Itinerary, an independent UK luxury travel channel.
```

### Graphics
| Slot | Size | File |
|---|---|---|
| App icon | 512 × 512 PNG | `play-store-submission/graphics/icon-512x512.png` |
| Feature graphic | 1024 × 500 | `play-store-submission/graphics/feature-graphic-1024x500.png` |
| Phone screenshots (2–8) | 1080 × 1920 | `mockups` branch → `store/google-phone__*.png` |
| 7" tablet | 1200 × 1920 | `store/google-tablet-7__*.png` |
| 10" tablet | 1600 × 2560 | `store/google-tablet-10__*.png` |

### App content answers
Use `play-store-submission/PLAY_CONSOLE_ANSWERS.md` (privacy policy, ads = No, IARC, target audience 18+, data safety),
with these 1.1.0 changes:
- **Permissions:** 1.1.0 no longer asks for the notification permission. Before submitting, check Play Console →
  App bundle explorer → Permissions. If a location permission appears (from the map library), add **Approximate
  location** (and Precise, if listed) as *Collected, optional, App functionality* in Data safety.
- **Widgets:** keep everything on the device, so Data safety doesn't change.
- **Replace "1,655" / old screenshots:** the current Play phone set shows the old tab bar and an old hotel count.

---

## 3. Order of work
1. Wait for the `mockups.yml` run on this branch (typecheck + fresh store screenshots) to go green.
2. Build Android production (`.aab`) → upload to Internal testing and Closed testing.
3. Build iOS production with auto-submit → TestFlight build 23 → paste "What to Test".
4. Test widgets, Watch and Spotlight on real devices.
5. When happy: App Store version 1.1.0 → paste text, upload screenshots (incl. Apple Watch) → submit for review.
