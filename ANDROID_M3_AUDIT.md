# Android design and quality check (21 Dec 2026)

This checks StayOdds against Google's own rules: core app quality, adaptive (large screen and foldable) quality tiers 3 and 2, edge-to-edge, predictive back and Material 3. The app was tested on the Pixel 10 Pro Fold emulator (open, 2076 x 2152), and every tappable item on all seven tabs was measured with uiautomator.

## Fixed today (over the air)

| Rule | What was wrong | Fix |
|---|---|---|
| Core: Visual_Contrast, edge-to-edge | Compare and Hub showed a white clock and battery on cream, so you couldn't read them. Android keeps every tab open, and the Map tab's white status bar stayed in charge. | The Map only sets the status bar while it is the tab on screen. |
| Tier 2: layout | Hub (Watch, Deals, Holidays) had an empty band about 60 dp tall above its switcher on the open Fold, because the status bar space was added twice. | Android adds that space once. |
| Core and Tier 2: Touch_Target_Size (48 dp) | Chips and icon buttons are drawn at 25 to 36 dp. Most plain buttons already had extra touch area, but the animated ones (PressableBounce, 109 places) did not. | Every animated button on Android now answers a 48 x 48 dp touch, with the extra area invisible. The Explore shortlist heart was also given a bigger touch area. |
| Tier 2: layout | Explore's hotel half ran edge to edge with a square photo, and started higher than the list. | It now has the same margins as the list, a rounded photo, and starts level with the list's first card. |
| Foldables: Postures | Tent, laptop and book were guessed from gravity. | Google's own fold direction (FoldingFeature orientation) is patched into expo-hinge. **Needs the next build (N206).** |

## Already meets the rule

- **Predictive back:** `predictiveBackGestureEnabled: true` is set, and there are no custom back buttons standing in for the system's.
- **Edge-to-edge:** the app draws behind the bars, and the bottom bar and Trips sheet sit clear of the gesture bar (fixed 21 Dec).
- **Navigation rail:** on a large screen it replaces the bottom bar, as tier 2 asks, and rounded cards fill the window.
- **Fullscreen and orientation:** the app isn't letterboxed, fills the window in both orientations, and keeps its state after folding and unfolding (Explore checked).
- **Dark theme:** supported across the app.
- **Labels:** every tab has at most a handful of unlabelled controls. On Trips and Map these are the backdrop and map markers. Google Maps reads marker titles to TalkBack itself, so uiautomator doesn't see them.
- **Brand:** Material 3 lets a brand's own colours, type and shapes replace the default palette. StayOdds' orange and sand, its logo plates and score rings are allowed under it.

## Still to decide (not required, nice for featuring)

1. **Keyboard, mouse and hover (tier 2 "Adaptive optimized"):** Tab and arrow-key focus, Esc closing sheets, hover states. This only matters for a Chromebook or a tablet with a keyboard. It can mostly go over the air (focusable, onHoverIn).
2. **Line length on very wide windows:** Google suggests 45 to 75 characters per line. Some body text on the open Fold looks longer than that (the Hub intro and Compare reasons; not measured). A max width on body text would fix it over the air.
3. **Chip height:** the touch area is now 48 dp, but chips are still drawn at 25 to 30 dp. Material 3 draws filter chips at 32 dp. Raising them slightly would look more like a native Android app, but it changes the design, so it's Oliver's call.

## Could not check

- Google Play's own featuring criteria: the page isn't public (404).
- Material 3 component pages (m3.material.io) only load with JavaScript, so exact rail sizes come from memory, not the page.
- TalkBack read-through on a real device.
