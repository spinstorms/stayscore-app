#!/bin/sh
# The flight card's stages on the Mac, no phone or Gradle needed: sh modules/stayodds-widget-bridge/android/src/test/run.sh
set -e
D="$(cd "$(dirname "$0")" && pwd)"; M="$D/../main/java/com/stayodds/widgetbridge"; OUT="$(mktemp -d)"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
JSON="$(find "$HOME/.gradle/caches/modules-2" -name 'json-20*.jar' ! -name '*sources*' | head -1)"
nice "/Applications/Android Studio.app/Contents/plugins/Kotlin/kotlinc/bin/kotlinc" -nowarn -cp "$JSON" "$M/FlightStage.kt" "$M/FlightWords.kt" "$M/PlaneHeard.kt" "$D/FlightStageTest.kt" -include-runtime -d "$OUT/t.jar"
"$JAVA_HOME/bin/java" -cp "$OUT/t.jar:$JSON" com.stayodds.widgetbridge.FlightStageTestKt
rm -rf "$OUT"
