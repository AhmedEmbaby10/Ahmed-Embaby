#!/usr/bin/env bash
# Build the offline debug APK: web build -> Capacitor sync -> Gradle -> out/noor-pilot-debug.apk
set -euo pipefail

if [ -z "${ANDROID_HOME:-}" ]; then
  echo "error: ANDROID_HOME is not set. Point it at an Android SDK with platforms;android-35 and build-tools;35.0.0." >&2
  exit 1
fi
if [ ! -d "$ANDROID_HOME" ]; then
  echo "error: ANDROID_HOME=$ANDROID_HOME does not exist." >&2
  exit 1
fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

# Plain production build: no E2E fixture, no test hooks (Ruling R1).
env -u E2E npm run build
npx cap sync android

(cd android && ./gradlew --no-daemon assembleDebug)

mkdir -p out
cp android/app/build/outputs/apk/debug/app-debug.apk out/noor-pilot-debug.apk
echo "APK: $root/out/noor-pilot-debug.apk"
