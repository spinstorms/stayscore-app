# Next iOS release: what's waiting and how to ship it

Apple is reviewing **1.0 (build 15)**, built from commit `d997efc`. Everything below was made after that build.

## How it reaches iPhones (no new build needed)

Build 15 is on the `production` update channel with runtime `1.0.0`, and nothing native has changed since
(`app.json`, `package.json`, `eas.json` and plugins are unchanged). So once Apple approves 1.0:

1. Run **Over-the-air update (Android)** by hand in GitHub Actions with **Include iOS** ticked.
2. iPhones and iPads pick up every change below the next time the app opens. No EAS build is used.

Only build a new binary if a change needs native code (a new package with native code, app.json
permissions, icons, splash, plugins). If one is ever needed: bump `version` in app.json to 1.0.1 **at build
time only** (the update channel follows the app version, so bumping early would cut existing phones off
over-the-air updates), then `eas build --platform ios --profile production` and submit.

## Store listing (needs no build either, but must wait until 1.0 is approved)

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
