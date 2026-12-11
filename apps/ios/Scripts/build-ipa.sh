#!/usr/bin/env bash
# Build an IPA for sideloading (AltStore, SideStore, Sideloadly): they re-sign it with the user's own Apple ID.
#   apps/ios/Scripts/build-ipa.sh
# Output: out/release/CharmStudio-<version>.ipa and .ipa.sha256 at the repo root, the same version as the
# Android APK (taken from apps/android/app/build.gradle.kts) so one release tag means one version.
# No Apple account needed here: the app gets an ad-hoc signature only, which carries its entitlement
# (Hotspot Configuration, to join the charm's own Wi-Fi) for the re-signing tool to read.
# DERIVED_DATA=<dir> builds somewhere else (default apps/ios/build/ipa-dd). Run ../../setup.sh once first.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd ../.. && pwd)"
say()  { printf '\033[1;35m[ipa]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[ipa]\033[0m %s\n' "$*" >&2; exit 1; }

[[ -d Vendor/SherpaOnnxC.xcframework ]] || fail "run ./setup.sh at the repo root first"
GRADLE="$ROOT/apps/android/app/build.gradle.kts"
VERSION=$(sed -nE 's/.*versionName = "([^"]+)".*/\1/p' "$GRADLE")
CODE=$(sed -nE 's/.*versionCode = ([0-9]+).*/\1/p' "$GRADLE")
DD="${DERIVED_DATA:-build/ipa-dd}"

say "building the core"; node ../core/bundle.mjs >/dev/null
say "building $VERSION ($CODE) for iPhone, unsigned (first build: a few minutes)"
set -o pipefail
xcodebuild -project CharmStudio.xcodeproj -scheme CharmStudio -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath "$DD" \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$CODE" \
  DEPLOYMENT_POSTPROCESSING=YES STRIP_INSTALLED_PRODUCT=YES \
  OTHER_SWIFT_FLAGS="\$(inherited) -debug-prefix-map $ROOT=." OTHER_CFLAGS="\$(inherited) -fdebug-prefix-map=$ROOT=." \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build \
  | grep -E 'error:|BUILD (SUCCEEDED|FAILED)' || true
APP="$DD/Build/Products/Release-iphoneos/Charm Studio.app"
[[ -d "$APP" ]] || fail "build failed (run the xcodebuild line above without the grep to see why)"

# GOT: a plain build kept debug symbols naming this Mac's source folders, home folder and all. Never ship that.
if grep -rqaF "$HOME/" "$APP"; then fail "the app still contains $HOME paths: not packaging it"; fi
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/Payload"; cp -R "$APP" "$WORK/Payload/"
P="$WORK/Payload/Charm Studio.app"
# Ad-hoc: frameworks first, then the app with its entitlements. Not a trusted signature: only for the re-signer.
for f in "$P"/Frameworks/*; do [[ -e "$f" ]] && codesign --force --sign - --timestamp=none "$f"; done
codesign --force --sign - --timestamp=none --entitlements Sources/App/CharmStudio.entitlements "$P"
codesign -d --entitlements - "$P" 2>/dev/null | grep -q HotspotConfiguration || fail "the entitlement did not make it into the signature"

OUT="$ROOT/out/release"; mkdir -p "$OUT"
DEST="$OUT/CharmStudio-$VERSION.ipa"
rm -f "$DEST"; (cd "$WORK" && zip -qry "$DEST" Payload)
(cd "$OUT" && shasum -a 256 "$(basename "$DEST")" > "$(basename "$DEST").sha256")
say "done: $DEST"
say "sha256: $(cut -d' ' -f1 "$DEST.sha256")"
