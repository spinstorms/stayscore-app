Read CLAUDE_HANDOVER.md (the START HERE block first) and AGENTS.md before doing anything.

BEFORE ANY NATIVE BUILD (EAS cloud, `eas build --local` or Xcode): run `python3 scripts/verify-next-build.py`.
Every item must show ✓. If anything is ✗, write it first (or ask Oliver to drop it). The EAS build workflow runs
the same check and stops by itself. When an item is added to the next-build to-do (tracker doc + handover), add a
row for it to scripts/verify-next-build.py in the same commit.

Everything that can ship as an over-the-air update ships that way (append a line to ota.txt and push); Oliver tests
on his own devices. Builds are only for native code.

BEFORE SUBMITTING ANY NEW VERSION TO APPLE OR GOOGLE: ask Oliver to confirm he's happy with the current design. The
build always carries the latest design (every update so far), so whatever he approves on his devices is what ships.
