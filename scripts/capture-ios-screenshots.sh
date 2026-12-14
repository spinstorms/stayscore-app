#!/usr/bin/env bash
# StayOdds v1.0.1 — Authentic Native iOS / iPad / iPhone Duo Screenshot Capture & Framing Helper
# Run on your Mac while Xcode Simulator is booted with StayOdds v1.0.1 (after OTA update).
#
# Usage:
#   bash scripts/capture-ios-screenshots.sh iphone-6.9
#   bash scripts/capture-ios-screenshots.sh ipad-13
#   bash scripts/capture-ios-screenshots.sh iphone-duo-landscape
#   bash scripts/capture-ios-screenshots.sh iphone-duo-portrait
#   bash scripts/capture-ios-screenshots.sh iphone-6.3

set -euo pipefail

SLOT="${1:-}"
VALID_SLOTS=("iphone-6.9" "iphone-6.3" "ipad-13" "iphone-duo-landscape" "iphone-duo-portrait")

if [[ -z "$SLOT" ]]; then
  echo "StayOdds v1.0.1 Native Screenshot Capture"
  echo "Pick the Simulator device slot you currently have booted in Xcode:"
  select s in "${VALID_SLOTS[@]}"; do
    if [[ -n "${s:-}" ]]; then SLOT="$s"; break; fi
  done
fi

OUT_DIR="app-store-submission/raw/${SLOT}"
mkdir -p "$OUT_DIR"

echo ""
echo "Capturing native Xcode Simulator screenshots into: ${OUT_DIR}"
echo "Tip: Make sure StayOdds 1.0.1 has restarted twice so the latest OTA (Live Trip Pricing + Duo polish) is active."
echo "Tip: For a clean Apple status bar (9:41 AM, full Wi-Fi & battery), run:"
echo "  xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4"
echo ""

xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4 2>/dev/null || true

STEPS=(
  "01-home|Home screen (Maldives hero + search bar + highlighted Plan Trip button)"
  "02-trips|Trips screen (Thailand Escape with emerald Live multi-night prices & route map)"
  "03-map|Map tab (3D Apple Maps globe with StayOdds score pins & hotel carousel)"
  "04-hotel|Hotel detail page (e.g. The Sira, Lombok — StayOdds %, ShareCard facts & tabs)"
  "05-compare|Compare tab (Head-to-Head winner spotlight & 2 hotels side-by-side)"
  "06-insights|Guest Insights tab (2-column crisp white brand & value panels)"
  "07-watch|Watch tab (Burnt-orange YouTube hub with full hotel tours & shorts)"
)

for entry in "${STEPS[@]}"; do
  FILE="${entry%%|*}"
  DESC="${entry#*|}"
  echo "------------------------------------------------------------------"
  echo "NEXT [${FILE}]: ${DESC}"
  read -r -p "Navigate to this screen in Simulator, then press [Enter] to capture (or type 's' to skip): " ans
  if [[ "$ans" == "s" || "$ans" == "S" ]]; then
    echo "  Skipped ${FILE}."
    continue
  fi
  xcrun simctl io booted screenshot "${OUT_DIR}/${FILE}.png"
  echo "  ✓ Saved ${OUT_DIR}/${FILE}.png"
done

echo ""
echo "Framing all captured screenshots into pixel-exact App Store Connect marketing slides..."
python3 scripts/frame-appstore-screenshots.py
echo ""
echo "ALL DONE! Upload the PNGs from: app-store-submission/final/${SLOT}/"
