#!/bin/bash
# Every stage of a flight against the one rule in StayOddsSnapshot.swift. Run before every build (about 10 seconds, no simulator).
set -e
cd "$(dirname "$0")/../.."
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
xcrun swiftc -o "$OUT/test" -module-name FlightStageTest targets/widgets/StayOddsSnapshot.swift scripts/flight-stage-test/main.swift
"$OUT/test"
