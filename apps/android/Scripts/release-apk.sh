#!/usr/bin/env bash
# Build the signed release APK for a GitHub release, check its signature, and write its checksum.
#   apps/android/Scripts/release-apk.sh
# Output: out/release/CharmStudio-<version>.apk and .apk.sha256 at the repo root.
# Signing: apps/android/keystore.properties or the CHARM_KEYSTORE* variables (docs/RELEASING.md).
# Run ./setup.sh --apps once first.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd ../.. && pwd)"
say()  { printf '\033[1;35m[release]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[release]\033[0m %s\n' "$*" >&2; exit 1; }

AAR=$(grep -oE 'vendor/sherpa-onnx-[0-9.]+\.aar' app/build.gradle.kts | head -1)
[[ -f "$AAR" ]] || fail "$AAR is missing: run ./setup.sh --apps at the repo root"
[[ -f keystore.properties || -n "${CHARM_KEYSTORE:-}" ]] || fail "no signing key: see docs/RELEASING.md (keystore.properties or CHARM_KEYSTORE)"
if [[ -z "${JAVA_HOME:-}" ]]; then
  if [[ -x /usr/libexec/java_home ]]; then JAVA_HOME=$(/usr/libexec/java_home -v 17 2>/dev/null || true); fi
  if [[ -z "${JAVA_HOME:-}" ]] && command -v brew >/dev/null; then
    J="$(brew --prefix)/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"; [[ -x "$J/bin/javac" ]] && JAVA_HOME="$J"
  fi
  # WHY run it: macOS ships a javac that only says "no Java here", and any other JDK is not the one we test with.
  if [[ -z "${JAVA_HOME:-}" ]] && javac -version 2>&1 | grep -q '^javac 17'; then
    JAVA_HOME=$(python3 -c 'import os,shutil; print(os.path.dirname(os.path.dirname(os.path.realpath(shutil.which("javac")))))')
  fi
  [[ -n "${JAVA_HOME:-}" ]] || fail "JDK 17 not found: set JAVA_HOME"
  export JAVA_HOME
fi
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$(sed -n 's/^sdk.dir=//p' local.properties 2>/dev/null || true)}}"
APKSIGNER=$(ls -d "$SDK"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)
[[ -x "$APKSIGNER" ]] || fail "apksigner not found under $SDK/build-tools (install Android SDK build-tools)"

VERSION=$(sed -nE 's/.*versionName = "([^"]+)".*/\1/p' app/build.gradle.kts)
CODE=$(sed -nE 's/.*versionCode = ([0-9]+).*/\1/p' app/build.gradle.kts)
[[ -f "$ROOT/fastlane/metadata/android/en-US/changelogs/$CODE.txt" ]] || fail "write fastlane/metadata/android/en-US/changelogs/$CODE.txt first (what changed in $VERSION)"

say "building $VERSION ($CODE): unit tests, then the release APK"
node "$ROOT/apps/core/bundle.mjs" >/dev/null
./gradlew testDebugUnitTest assembleRelease

APK=app/build/outputs/apk/release/app-release.apk
[[ -f "$APK" ]] || fail "no signed APK at $APK (was the key found? an unsigned build is named app-release-unsigned.apk)"
"$APKSIGNER" verify --min-sdk-version 26 "$APK" || fail "the APK's signature does not verify"
OUT="$ROOT/out/release"; mkdir -p "$OUT"
DEST="$OUT/CharmStudio-$VERSION.apk"
# Never ship this machine's paths (a home folder names its user): the iPhone build once carried them.
# GOT: not grep -q: it stops at the first hit, unzip then fails, and pipefail reads that as "no hit".
# /home/runner is GitHub's build machine, which the prebuilt voice engine names too: nobody's home.
HITS=$(unzip -p "$APK" | grep -caF "$HOME/" || true)
[[ "$HOME" == /home/runner || "$HITS" == 0 ]] || fail "the APK contains $HOME paths: not releasing it"
cp "$APK" "$DEST"
if command -v shasum >/dev/null; then (cd "$OUT" && shasum -a 256 "$(basename "$DEST")" > "$(basename "$DEST").sha256")
else (cd "$OUT" && sha256sum "$(basename "$DEST")" > "$(basename "$DEST").sha256"); fi
CERT=$("$APKSIGNER" verify --print-certs "$DEST" | sed -nE 's/.*certificate SHA-256 digest: ([0-9a-f]+).*/\1/p' | head -1)
say "done: $DEST"
say "sha256: $(cut -d' ' -f1 "$DEST.sha256")"
say "signing certificate SHA-256: $CERT   (put this in the release notes; it never changes)"
