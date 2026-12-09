Read CLAUDE_HANDOVER.md (the START HERE block first) and AGENTS.md before doing anything. Then read AGENTS_WORKING.md in
spinstorms/uncharted-itinerary-live (main): it lists what other sessions are working on right now. Claim your files there before
you start, don't touch files another session has claimed, and release your line when you finish.

THE ETHOS: ALWAYS BE MORE BEAUTIFUL. Every change should make StayOdds look better on every platform (iPhone, iPad,
Duo / foldables, Android, widgets, Live Activities, Watch, website). Use real photos, never plain or stock-looking
boxes. Wherever a hotel appears and it fits, show its brand logo (components/BrandPlate.tsx in the app,
logo_<slug> drawables in widgets) instead of generic icons, arrows or pins. Never show the same thing twice (e.g.
a pin under a hotel card). Fill space rather than leaving empty gaps, and keep text big enough to read easily.

BEFORE ANY NATIVE BUILD (EAS cloud, `eas build --local` or Xcode): run `python3 scripts/verify-next-build.py`.
Every item must show ✓. If anything is ✗, write it first (or ask Oliver to drop it). The EAS build workflow runs
the same check and stops by itself. When an item is added to the next-build to-do (tracker doc + handover), add a
row for it to scripts/verify-next-build.py in the same commit, then run `python3 scripts/features-list.py` so
NEXT_BUILD_FEATURES.md (the features list Oliver reads, kept in this repo) is up to date too.

Everything that can ship as an over-the-air update ships that way (append a line to ota.txt and push); Oliver tests
on his own devices. Builds are only for native code.

BEFORE SUBMITTING ANY NEW VERSION TO APPLE OR GOOGLE: ask Oliver to confirm he's happy with the current design. The
build always carries the latest design (every update so far), so whatever he approves on his devices is what ships.
