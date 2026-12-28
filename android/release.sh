#!/bin/sh
# Builds the app and signs it with the permanent key. Run: sh android/release.sh
# The first app was signed with this computer's test key. The lineage file tells Android that the permanent
# key takes over from it, so the new app installs over the old one.
set -e
cd "$(dirname "$0")"
H="$HOME/.lifeos-android"; export ANDROID_HOME="$H/sdk"; export JAVA_TOOL_OPTIONS=--enable-native-access=ALL-UNNAMED
T="$ANDROID_HOME/build-tools/36.0.0"; W() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
S() { java -jar "$(W "$T/lib/apksigner.jar")" "$@"; }
KEY="$(W "$H/lifeos.jks")"; PASS="$(W "$H/lifeos.pass")"; LINE="$(W "$H/lifeos.lineage")"; OLD="$(W "$H/first.keystore")"
test -f "$H/lifeos.jks" && test -f "$H/lifeos.lineage" && test -f "$H/first.keystore" || { echo "The signing key is missing from $H. Restore your copy of it."; exit 1; }
"$H/gradle-9.6.0/bin/gradle" --offline -q --project-cache-dir "$H/cache" assembleRelease
IN="$H/build/app/outputs/apk/release/app-release-unsigned.apk"; OUT="$H/LifeOS.apk"
"$T/zipalign" -f -P 16 4 "$(W "$IN")" "$(W "$OUT")"
S sign --lineage "$LINE" --rotation-min-sdk-version 28 --ks "$OLD" --ks-pass pass:android --ks-key-alias androiddebugkey \
  --next-signer --ks "$KEY" --ks-pass "file:$PASS" --ks-key-alias lifeos "$(W "$OUT")"
S verify --verbose --print-certs "$(W "$OUT")"
echo "Ready: $OUT"
