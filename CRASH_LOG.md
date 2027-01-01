# Crash log

One or two lines per crash: when, version, who, why, what was done. The daily check (scheduled task "StayOdds: daily crash
check and fix", 8:10 every morning on Oliver's Mac) reads this first and adds to it. No names, emails, device ids or trips here.

Sources: TestFlight, Expo Observe (real users, both platforms), Google Play, and `python3 scripts/mac-crash-reports.py` (the
simulators, with the watch and the widgets).

## How to read a crash since 31 Dec 2026 (lib/crashTrail.ts)

- **CrashTrail** (same session id as the crash): the last pages, sheets and screen shapes with seconds, how long the app was open, memory.
  "shape" again and again = the screen edges kept changing, which is what the 1.8.9 crash below looked like.
- **EndedSuddenly** (sent at the next opening): the app stopped without going to the background first. With no crash beside it, the phone
  closed it, most often for memory. Ignore it from our own test phones ("sdk_gphone", simulators): closing an app by hand there looks the same.
- They are sent as errors because the free Expo plan does not show events, sessions or pages. "PRETEND" reports on 31 Dec, 14:29 to 14:34 are the test.

## 31 Dec 2026: everything read up to 14:15

- **A real person's iPhone (17 Pro Max, 1.8.9 as downloaded, before any update), 04:53, once:** "Maximum update depth exceeded".
  The app redrew itself over and over until iOS closed it. The trace ends in the safe area library (`onInsetsChange`), which is only
  where the limit was reached: what kept it going is NOT KNOWN. Tried on a new Pro Max set to the same country, 1.8.9 and today's
  code, three openings each: no crash. No such fault listed by the library (5.11.1). If it comes back, look first at the pages
  that measure the safe area a second time (MapKitSafeProbe, FullMap, CompareMapSheet).
- **Android, out of memory, 15 reports 11:46 to 11:56:** our own emulator, on a half-finished edit of the paste box (Import). The finished
  code (b5e0b321) was checked at 14:15 with the keyboard up and a booking typed in: memory level at 16 MB for 30 seconds.
- **1.8.12 (115):** opened on an Android phone and an open fold from the finished store file: no crash.

## 1 Jan 2027, 22:45: opening the map closed the app (the 31 Dec 04:53 crash, now understood)

- **Proven on our simulator** (17 Pro Max, iOS 27.3, slow animations on): 4 of 4 on 1.8.9, 3 of 3 on 1.8.11, 4 of 4 on today's code. At normal speed
  it reached 17 of the 50 redraws and stayed open. `MapKitSafeProbe` was a SafeAreaProvider, which tells the page its safe edges on every frame while
  iOS animates it in, differing by thousandths of a point; each one redrew the map page until React gave up. Same error and line as the 31 Dec report.
- **Likely, not proven:** the US report of 1 Jan 20:07 (17 Pro, 1.8.11, no reason in it) and a person on Reddit ("on a map") are the same; Pro screens
  send about twice as many frames.
- **Fix:** the probe waits until the page rests and tells once, in whole points (`lib/settle.ts`). Update of 1 Jan, and built into 1.9.4: a new
  person's first opening runs the code inside the store app. NEVER put a second SafeAreaProvider on a page.

## 1 Jan 2027, 18:09: Oliver's iPhone, 1.9.2 (127), restarting into an update. Fix written for 1.9.3, avoided by update until then

- EXC_BAD_ACCESS in `jsi::Value::~Value`, from `worklets::cleanupRuntimeAware` (Serializable.h:47) on Hermes' background thread, while
  the old JavaScript engine was being taken apart. Names read with the dSYM of build 127.
- CAUSE (from reading the code): the animation library (react-native-worklets 0.13.0) remembered which engines are alive by ADDRESS only. The
  new engine can land on the old one's address, so a leftover of the old one was called alive and destroyed on the new one.
- FIX: `patches/react-native-worklets+0.13.0.patch` gives every engine its own number. The makers' own fix is 0.13.4, which also changes
  the JavaScript side and refuses to run with an older native part, so phones on older versions could not open updates: do not
  simply raise the version.
- UNTIL THEN (update): an iPhone below 1.9.3 no longer restarts by itself on coming back (UpdateReadyBanner).
- ANDROID runs the same library. Tested the same way on build 124 (1.9.0), two emulators, 1 Jan 2027: 246 restarts counted, this crash never
  came. Four closes, all out of memory after about 85 restarts in one go. So no new Android build for it; the self-restart is off there too.

## 31 Dec 2026, 22:43: Oliver's iPhone Duo, 1.8.16 (119), while restarting into an update. FIXED by update

- EXC_BAD_ACCESS in `Scheduler::uiManagerDidFinishTransaction` (React Native 0.88.1). On a restart iOS frees the drawing part on the
  main thread a few milliseconds before the JavaScript thread stops; a page drawn in between uses what is gone. No "EndedSuddenly" note
  followed, so the app was restarting on purpose (UpdateReadyBanner).
- SEEN AGAIN on the test phones: restarted every few seconds with a page that keeps drawing and `MallocScribble=1`: 3 crashes, two on
  exactly this line, one in the worklets library's own tidying up. With the fix: none in three minutes on three phones.
- FIX: `lib/restart.ts` takes every page down, waits 450 ms, then restarts. Always restart through `restartInto`.
- The restart that brings this fix in is still the old kind.

## 31 Dec 2026: everything read up to 00:10

- **Apple (tool and App Store Connect's own pages):** nothing newer than 28 Dec 15:51, no screenshot feedback. The three on the Duo are still
  the out-of-memory ones below, on 1.7.7 and 1.7.8.
- **Expo's "iPad" crashes, 30 Dec 04:13 and 12:54 (six):** the test simulators on this Mac, on half-finished edits (a removed value still
  used on a hotel page, then a missing device check on Settings). Put right within minutes, never sent to anyone.
- **30 Dec 23:52, simulators only (11 reports):** a helper in the trip map used before it was made. Fixed before sending.
- **Android, out of memory while reading the 15 MB hotel list in one go** (emulator, found while testing without internet): the app did not
  stop, but a hotel could vanish from a trip. The list is now saved and read in pieces of about 1 MB.

## 29 Dec 2026: everything read up to 11:20

- **iPhone Duo, out of memory, 3 times** (26 Dec 19:51 on 1.7.7; 28 Dec 02:44 and 15:51 on 1.7.8), Oliver's own phone: Compare, then
  Cocana with the phone open (99 seconds after opening the app), then Flights. CAUSE NOT PROVEN. The Listings page's rows (a8695ffb)
  were the first suspect, but on a clean Duo simulator memory stays flat with that fix AND without it, folded and open (500 MB on
  Home, 560 Trips, 655 Explore, 700 to 790 a hotel page). Folding, half folding and opening it with
  Cocana on screen stayed level too (573 to 590 MB). The simulator has no motion sensor: that is what is left to suspect. None since 28 Dec 15:51. If it comes back: note the page, folded or open, and the update's id.
- **Watch face widgets, 1.8.3 and earlier** (simulators, 27 to 29 Dec, 20 or more): `ViewThatFits` was given the same words twice, which
  stops the widget. Fixed in a307d5fb, first in 1.8.4. The watch app itself stopped once (29 Dec 09:51) on a half-finished edit of the
  taxi page, never in a version anyone had.
- **Trip button in Control Centre** (simulator, 25 Dec 17:32, once, on the store-art test phone): not seen again, cause not known.
- **Not app bugs:** 26 Dec 20:04 and 20:05 (memory profiler), 26 Dec 22:05 and 28 Dec 04:22 (development app being reloaded, one each),
  Android SIGKILL 28 Dec twice (our own emulators being shut).
- **Google Play:** four old entries, on builds 4, 22 and 45 only. Nothing on a current build.
