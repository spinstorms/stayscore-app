# StayOdds v1.0.1 — App Store Connect Complete Submission Pack

All copy below is character-limit verified and synced to `store.config.json` (13 App Store locales) and `store/google-play/` (14 Google Play locales) via `python3 store/listing.py`.

You can either **push all 13 App Store locales automatically** from your Mac with:
```bash
npx eas-cli@latest metadata:push
```
or copy/paste the English (UK / US) fields directly into [App Store Connect](https://appstoreconnect.apple.com/apps/6839838086/appstore).

---

## 1. App Information & Version 1.0.1 Metadata

| Field | Value | Limit |
|---|---|---|
| **App Name** | `StayOdds: Hotel Score Compare` | 29 / 30 chars |
| **Subtitle** | `Real guests vs the critics` | 26 / 30 chars |
| **Version** | `1.0.1` (EAS Build `611987fa`, Auto-Submit `6fd6ac8e`) | — |
| **Primary Category** | `Travel` | — |
| **Secondary Category** | `Lifestyle` | — |
| **Age Rating** | `4+` (All content questions: None / No) | — |
| **Copyright** | `2026 The Uncharted Itinerary` | — |
| **Support URL** | `https://uncharteditinerary.com/contact/` | — |
| **Marketing URL** | `https://stayodds.com/` | — |
| **Privacy Policy URL** | `https://uncharteditinerary.com/privacy/` | — |

### Promotional Text *(164 / 170 chars — editable without app review)*
```text
Compare 3,900+ luxury hotels by real guest scores, critics & our stays — now with a multi-hotel Trip Builder, live multi-night room pricing & route map share cards.
```

### Keywords *(99 / 100 chars)*
```text
luxury hotel,hotel reviews,trip planner,compare,maldives,michelin,resort,villa,live prices,travel
```

### What's New in Version 1.0.1 (`releaseNotes`)
```text
What's new in StayOdds 1.0.1:
• New Trip Builder: string together multi-hotel itineraries, check live multi-night room pricing in GBP, EUR, USD and 6 more currencies, log flights & transfers, export to Apple/Google Calendar (.ics), and share a branded Trip Card with an embedded route map.
• Expanded to 3,900+ luxury hotels including 2026 MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure World's Best 100 & LA LISTE Top 1000.
• Upgraded 3D Apple Maps globe with StayOdds score-pill pins and a synced swipeable hotel carousel.
• Redesigned ShareCard comparisons, full Dark Mode across Insights and Deals, and refined iPhone Duo, foldable and iPad layouts.
```

### Description *(1,842 / 4,000 chars — Apple Guideline 2.3.10 compliant, zero third-party device names)*
```text
StayOdds helps you choose a luxury hotel the honest way: by what real guests say, what the critics think and what we found when we stayed there ourselves.

Every hotel gets a StayOdds %, your odds of a great stay, worked out from verified guest reviews, the leading critics' lists (MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure & LA LISTE) and, for the hotels we've filmed, our own stay.

WHAT YOU CAN DO
• Plan multi-hotel trips: build custom itineraries, fetch live multi-night room prices in GBP, EUR, USD and 6 more currencies, log flights or transfers between stops, export straight to Calendar (.ics), and share a Trip Card with your route map
• Describe your trip in plain English, like "sunny Caribbean in January", and see hotels that fit
• Compare two or three hotels side by side with an instant winner spotlight and shareable comparison cards
• Explore 3,900+ luxury hotels on an interactive 3D satellite globe and map with StayOdds score pins
• See where critics and guests disagree, which luxury brands beat their price level, and where the best value is
• Watch full hotel reviews and travel shorts from The Uncharted Itinerary
• Check Christmas, Easter and peak holiday dates alongside the best dry-weather months to go

MADE FOR BIG SCREENS & DARK MODE
Built natively for phones, foldables and tablets: side-by-side comparisons and dual-column Guest Insights on open foldables, native system rail and hinge-aware layouts on iPhone Duo, full split-pane views on iPad, and adaptive Dark Mode across every screen.

HONEST BY DESIGN
No sign-up and no ads in the app. Nothing is invented: ratings come only from real published sources. If you book through one of our links we may earn a small commission at no extra cost to you — it never changes a score.

From The Uncharted Itinerary, a UK luxury travel channel.
```

---

## 2. App Review Information & Privacy

- **Sign-in Required:** **No** (everything works immediately with no login)
- **App Review Notes:**
  ```text
  StayOdds needs no account or login. Open Home to search 3,900+ luxury hotels or tap Plan Trip to test the Trip Builder with live multi-night room pricing, currency conversion, route maps, and Calendar (.ics) export. Explore, 3D Map, Compare, and Insights all work immediately without sign-in. Hotel scores come from verified guest reviews, published critics, and our filmed stays. Booking links open partner sites in the browser and may be affiliate links.
  ```
- **App Privacy ("Nutrition Label"):**
  - Tracking: **No**
  - Data Collected: **Other User Content** (optional "Request a resort" & "Send feedback" forms via Web3Forms; **not linked** to identity, **not used for tracking**, purpose: App Functionality)
  - Location: On-device map centering only if granted (**not collected**)
  - Export Compliance: Standard HTTPS encryption only (`ITSAppUsesNonExemptEncryption = false`)

---

## 3. Complete Artwork & Native Screenshot Pack

### Ready-to-Use Artwork (`app-store-submission/artwork/`)
All artwork is zero-alpha RGB PNG generated with StayOdds' bundled `Fraunces` & `Plus Jakarta Sans` typography:
- `app-store-icon-1024x1024.png` (`1024×1024` RGB, zero alpha — App Store icon)
- `app-store-feature-1600x900.png` (`1600×900` RGB — TestFlight / Press / Promo hero banner)
- `social-og-1200x630.png` (`1200×630` RGB — Launch social card)
- `google-play-feature-1024x500.png` (`1024×500` RGB — synced to `store/graphics/` and `play-store-submission/graphics/`)
- `icon-512x512.png` (`512×512` RGB — Google Play icon)

### Native iPhone, iPad & iPhone Duo Screenshots (3-Minute Mac Capture + Auto-Framer)
Because genuine Apple **3D Maps Globe**, **Liquid Glass**, and the **native iPhone Duo system rail** can only be rendered by macOS Xcode Simulator (not Linux), we built a 1-command capture + studio framing pipeline right in this repo:

1. Pull the latest branch on your Mac:
   ```bash
   git checkout app-duo-foldables-and-website-parity && git pull
   ```
2. Boot each Simulator in Xcode (`iPhone 18 Pro Max`, `iPad Pro 13-inch (M5)`, and `iPhone Duo` landscape + portrait), open StayOdds 1.0.1 (restart twice so the latest OTA is active), and run:
   ```bash
   bash scripts/capture-ios-screenshots.sh iphone-6.9
   bash scripts/capture-ios-screenshots.sh ipad-13
   bash scripts/capture-ios-screenshots.sh iphone-duo-landscape
   bash scripts/capture-ios-screenshots.sh iphone-duo-portrait
   ```
3. The script automatically sets the clean Apple `9:41` status bar, walks you through all 7 key screens (`01-home`, `02-trips`, `03-map`, `04-hotel`, `05-compare`, `06-insights`, `07-watch`), and invokes `python3 scripts/frame-appstore-screenshots.py` to output **pixel-exact, zero-alpha RGB App Store slides** into `app-store-submission/final/<slot>/`:

| App Store Slot | Folder | Exact Resolution | Required? |
|---|---|---|---|
| **iPhone 6.9"** | `final/iphone-6.9/` | `1320 × 2868` RGB | **Required** |
| **iPhone 6.3"** | `final/iphone-6.3/` | `1206 × 2622` RGB | Optional (scales from 6.9") |
| **iPad 13"** | `final/ipad-13/` | `2064 × 2752` RGB | **Required** |
| **iPhone Duo (Landscape)** | `final/iphone-duo-landscape/` | `1902 × 1338` RGB | Native Duo Showcase |
| **iPhone Duo (Portrait)** | `final/iphone-duo-portrait/` | `1398 × 2034` RGB | Native Duo Showcase |

> **Tip:** If you'd prefer to drag raw Simulator screenshots directly into `app-store-submission/raw/<slot>/` named `01-home.png` … `07-watch.png`, just run `python3 scripts/frame-appstore-screenshots.py` and it frames every slot automatically!
