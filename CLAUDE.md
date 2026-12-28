Read CLAUDE_HANDOVER.md (the START HERE block first) and AGENTS.md before doing anything. Then read AGENTS_WORKING.md in
spinstorms/uncharted-itinerary-live (main): it lists what other sessions are working on right now. Claim your files there before
you start, don't touch files another session has claimed, and release your line when you finish.

BUILD ON THE MAC, NEVER IN THE CLOUD (Oliver's rule, repeated 11 Dec 2026 after Claude used 8 EAS cloud builds in one day):
every native build is `npx eas-cli build --local --platform ios|android --profile production` on Oliver's Mac, then
`npx eas-cli submit --path <file>`. Do NOT run the eas-build.yml GitHub workflow or `eas build` without --local; the
cloud build allowance is limited and paid. If a local build is impossible, stop and ask Oliver first.

THE ETHOS: ALWAYS BE MORE BEAUTIFUL. Every change should make StayOdds look better on every platform (iPhone, iPad,
Duo / foldables, Android, widgets, Live Activities, Watch, website). Use real photos, never plain or stock-looking
boxes. Wherever a hotel appears and it fits, show its brand logo (components/BrandPlate.tsx in the app,
logo_<slug> drawables in widgets) instead of generic icons, arrows or pins. Never show the same thing twice (e.g.
a pin under a hotel card). Fill space rather than leaving empty gaps, and keep text big enough to read easily.

SIMPLE AND FUN, NOT TEXT-HEAVY (Oliver, 28 Dec 2026: "That should be the rule for the entire app"): photos, one big number and
blocks of colour first, few words, and no cream cards that blend into the cream page. Keep every feature: the detail goes
behind a tap. COLOURS HAVE MEANINGS: read DESIGN.md and use lib/palette.ts; never pick a colour to fill a gap.
Day AND night palettes are there: what you tap is orange or plain ink, green is only guests and good news. No photo credits on pictures.

ONE DESIGN ON EVERY DEVICE (Oliver, 28 Dec 2026: "it needs to have the same consistent design. That's very important"): never a
new design on one kind of phone and the old one on another. Look at every redesigned page on a standard phone, a folding phone
folded and open, and an iPad, on iPhone and Android, before sending. No blurry photos: see "Sharp photos" in DESIGN.md.

BEFORE ANY NATIVE BUILD (EAS cloud, `eas build --local` or Xcode): run `python3 scripts/verify-next-build.py`.
Every item must show ✓. If anything is ✗, write it first (or ask Oliver to drop it). The EAS build workflow runs
the same check and stops by itself. When an item is added to the next-build to-do (tracker doc + handover), add a
row for it to scripts/verify-next-build.py in the same commit, then run `python3 scripts/features-list.py` so
NEXT_BUILD_FEATURES.md (the features list Oliver reads, kept in this repo) is up to date too.

IPHONE BUILDS: always put `EXPO_NO_CAPABILITY_SYNC=1` in front of the eas-cli build command. Without it the tool tries to
change our settings at Apple: on 26 Dec 2026 it tried to switch PUSH NOTIFICATIONS off for the widgets (Apple refused).
Pushes must never be switched off: they carry the flight updates on a plane's free messaging Wi-Fi, a key selling point
(Oliver, 26 Dec 2026). Check `aps-environment` in the finished .ipa before uploading.

SAME NUMBERS ON BOTH PLATFORMS (Oliver, 26 Dec 2026): the iPhone and Android phone builds carry the same version AND the same
build number (1.7.4 is 94 on both). Before building, compare `npx eas-cli build:version:get -p ios` and `-p android` and raise
the lower one with `build:version:set` (each build then adds one). A failed build still uses up a number: put it back first.

NEW VERSION FOR EVERY BUILD (Oliver's rule, 10 Dec 2026): every native build gets the next app version in app.json
(1.3.1 → 1.3.2 → 1.3.3), never just a new build number in brackets. Then any build on TestFlight can be submitted to
Apple as it is, with no rebuild just to change the number (Apple closes a version once it approves it), and builds
are easy to tell apart. Bump the version, commit it, then build. When the version moves up, add the old version to
the `for OLD in …` list in .github/workflows/ota-update.yml so phones on it keep getting over-the-air updates.

Everything that can ship as an over-the-air update ships that way (append a line to ota.txt and push); Oliver tests
on his own devices. Builds are only for native code.

BEFORE SUBMITTING ANY NEW VERSION TO APPLE OR GOOGLE: ask Oliver to confirm he's happy with the current design. The
build always carries the latest design (every update so far), so whatever he approves on his devices is what ships.

PEOPLE'S OWN TRAVEL HISTORY STAYS THEIRS (Oliver's rule, 25 Dec 2026: "I'd rather that information was not saved on the
server but saved locally and then synced"): the Passport (past flights, photo trips) is never saved on our server. It is
kept on the phone and synced through the person's own iCloud (lib/cloudPassport.ts). Anything new that would store
personal travel data on Supabase needs Oliver's yes first. Real people's trips are in trip_spaces (28 copies with trips on
25 Dec 2026), so never change trip sync in a way that could lose them. When the app starts sending or storing
something new, update uncharted-itinerary-live/privacy/index.html in the same piece of work (stayodds.com/privacy reads
the app list from it), and never write "stays on your phone" unless the code agrees.
