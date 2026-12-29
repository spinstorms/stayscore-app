# StayOdds design

Fun, simple and easy to see at a glance. A photo or one big number first, few words, and the detail behind a tap.

## Where a colour comes from

Ask what the box is about, in this order, and stop at the first yes:

1. A place or a hotel: use its photo.
2. Somebody's brand (an airline, an award): use their logo and colours.
3. One of our subjects: use its colour and icon from `lib/palette.ts`.
4. None of these: plain white. Never pick a colour to fill a gap.

## The subjects

| Colour | Means | Used for |
|---|---|---|
| Orange `#E8501A` | StayOdds | our score, our own stay, the one main button |
| Green `#0F7A5C` | Guests, good news | guest scores, why guests love it, cheap weeks, on time |
| Black `#15110F` | Critics | written and filmed critic scores |
| Red `#DA1F26` | Films | Watch buttons and play marks |
| Gold `#F9C74F` | Sunshine | dry weather, best months |
| Blue `#74B4D8` | Water | sea, pool, beach, rain, drinking water |
| Teal `#0B6E73` | Getting there | flights, transfers, maps |
| Wine `#7B2D4B` | Food and drink | restaurants, bars |
| Soft amber `#FFE3B8` | Take care | know before you book, closures, expensive weeks |
| White | Everything else | on the cream page `#F7F0E3` |

Weather keeps its own scale (`lib/weatherColours.ts`): gold is dry and blue is wet, the same as here.

## Day and night

The meanings never change at night, only the shade. Take both from `lib/palette.ts` (`shade(key, isDark)`, `TAP`, `PAGE`).

| What | Day | Night |
|---|---|---|
| Page | `#F7F0E3` | `#141312` (true black on Android) |
| Plain box | `#FFFFFF` | `#26211D` |
| Main words | `#0F2B33` | `#F5F2EC` |
| Quieter words | `#4A443C` | `#C4B9AD` |
| Filled button, chosen tab pill | `#E8501A` | `#E8501A` |
| Words and icons you can tap, the lit icon in the menu | `#C2410C` | `#FF8B5E` |
| Guests | `#0F7A5C` | `#0F7A5C`, as words or a bar `#4CC79E` |
| Critics | `#15110F` | `#3A342F` |
| Films | `#DA1F26` | `#DA1F26` |
| Sunshine | `#F9C74F` | `#F9C74F` |
| Water | `#74B4D8` | `#0C3F69` |
| Getting there | `#0B6E73` | `#0B6E73` |
| Food and drink | `#7B2D4B` | `#7B2D4B` |
| Take care | `#FFE3B8` | `#4A2F10` |

- Something you tap is orange or plain ink, never green or blue. Green only ever means guests or good news.
- At night a box is a step lighter than the page. Black never lies on black.

## The Watch button

On Home and the main pages, and on a hotel we have a film of, where it plays that film (`lib/watchPlaces.ts`).

## Photo credits

Never on the picture. Everybody is named on stayodds.com/credits: run `python3 scripts/photo-credits.py` after adding a photo.
Maps keep their own line, which the map makers ask for on the map itself.

## Layout

- Fill every line: no tile alone beside an empty space.
- 24 point corners, 12 points between boxes.
- No box inside a box, and no cream box on the cream page.
- Colour never works alone: always with its icon or a word.
- Keep the animations. Dark mode uses the night colours in the same file.

## Our logo beside a score (Oliver, 28 Dec 2026)

| Logo | When |
| --- | --- |
| Navy and gold, "StayOdds Gold" | an expert award (MICHELIN Key, Forbes Five-Star, World's 50 Best) AND 1,000+ reviews on 3+ sites with 100+ each AND 97%+. The Top 10 is the ten best of these |
| Orange, "StayOdds Recommended" | we stayed there ourselves AND 90%+ |
| Gold with an orange ring | both |
| Everyday logo | every other hotel; on small cards nothing is shown |

The rule is `lib/scoreLogo.ts` (tested); drawn by `components/ScoreLogo.tsx`; explained to people by `components/LogoGuide.tsx`. Top 10 and Guest
Favourites stay ranked by guest score and show the logos too.

Awards: each body has ONE tile, the most exact and newest; the same score said again by a critic is left out (`lib/awardTiles.ts`). Order on Reviews: our
score, our stay, awards, guests, critics, things to read. An award is always shown with its own logo and colours (`AwardFace`, `AwardMark`, `AwardBanner`).

## One design on every device (Oliver, 28 Dec 2026: "it needs to have the same consistent design. That's very important")

A page looks the same on a standard iPhone, a small Android phone, a folded or open folding phone and an iPad. A smaller
screen may stack or scroll the same pieces, but never show an older or different design. When a page is redesigned, look at
it on all of those before it is sent. Sections never touch: leave 14 pt between cards.

## Sharp photos (Oliver, 28 Dec 2026: "You need to find a strategy to fix them")

The app carries small copies of hotel photos (800 by 450). They are for small cards only. `components/SafeImage.tsx` fetches the
full-size photo by itself when a hotel cover is drawn bigger than its small copy, and shows the small copy until it arrives.
`assets/data/soft-photos.json` lists the photos under 1,000 px wide (`lib/photoSharp.ts`, `isSharp`): never use one of those
large. Rebuild it with `scripts/soft-photos.py` when the galleries change.

A hotel's cover shows the hotel (outside, pool, view, then a room), never people posing, a logo or food; small people far off are fine,
and people only when the hotel has no other sharp photo (Oliver, 28 Dec 2026: "we need hotel pictures, not pictures of people standing
around"). Run `scripts/people-photos.py` on new photos; the ones to skip in tiles are in `assets/data/people-photos.json`.

## Half-screen maps and photos (Oliver, 28 Dec 2026)
On open screens the map or photo half is a rounded box with a gap all round (`lib/floatBox.ts`: 12 pt gap, 28 radius), never a straight
edge against the page. Half folded like a laptop, every page keeps its own layout, clear of the hinge; Flights too (map on top, flights below: Oliver, 29 Dec 2026). The flight board opens by itself only in a tent on the front screen, else from its button.

## The laptop pose is for every page (Oliver, 28 Dec 2026: "we want to have a laptop design for every page")

Half folded like a laptop, the top half is one rounded photo or map (or two, on Compare) and the bottom half is the page, clear of
the hinge. lib/laptop.ts and components/LaptopTop.tsx do it: use them for any new page.

## Widget sizes (Oliver, 28 Dec 2026: "I want them to look good")

A widget gets a bigger size only when it has more to show there. Make your own and the compare map go up to extra large and are rich in
data. Nothing under 11 pt, nothing cut, a row shows only when it fits whole. No drawn window frame on the window seat widget.

## Weather

Words on a photo sit on `WordShade`, never bare white on a pale picture. The strip of days or months carries small sun, cloud and rain
icons. A hotel's weather is a card of its own that you can tap.

## Maps, buttons and awards (Oliver, 28 Dec 2026)
- On a phone or a folding phone shut, a map IS the page: no title or header over it. Tabs float on top, facts float in a white box
  (dark at night) at the foot. On an open phone or a tablet it is a rounded box with the button that opens it full screen.
- Every map opens full screen (`components/map/FullMap.tsx`), by its round button or a tap on the empty map.
- No row of buttons is ever cut off: `components/FitRow.tsx` shows the whole ones and puts the rest under "More".
- No button floats over words. The + stands beside the title or the tabs.
- The red Watch button is on Home, Explore and hotels we filmed, nowhere else (`lib/watchPlaces.ts`).
- Awards: the ones people know come first (MICHELIN Keys, MICHELIN stars, 50 Best), our own last.
- iPhone and Android move at the same pace (`components/Motion.tsx`).
- Logos keep their own colours on a small white plate. After adding logos run `scripts/solid-logos.py`.
