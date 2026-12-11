#!/usr/bin/env bash
# Build Charm Studio Ad Hoc (Apple Distribution, release-testing; requires a paid Apple Developer account)
# and install it on a plugged-in iPhone; the profile lasts a year.
# GOT (2026-12-01): on iOS 16+ an Ad Hoc app still needs Developer Mode on to open (Apple's Xcode docs say
# so for apps installed from an .ipa). Only TestFlight and the App Store skip it.
#   apps/ios/Scripts/install-adhoc.sh <device-udid>
# The phone must be registered with the team first: run install-iphone.sh <udid> once (Developer Mode on for
# that install). Override the bundle ID with CHARM_BUNDLE_ID=... if needed.
set -euo pipefail
cd "$(dirname "$0")/.."
say()  { printf '\033[1;35m[adhoc]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[adhoc]\033[0m %s\n' "$*" >&2; exit 1; }
[[ -d Vendor/SherpaOnnxC.xcframework ]] || fail "run ./setup.sh at the repo root first"
DEV="${1:-}"; [[ -n "$DEV" ]] || fail "usage: install-adhoc.sh <device-udid> (xcrun devicectl list devices)"
# GOT: no certificate makes the pipe fail, and "set -e" then ended the script without a word: hence "|| true".
team_of() { security find-certificate -c "$1" -p 2>/dev/null | openssl x509 -noout -subject 2>/dev/null | sed -nE 's/.*OU *= *([A-Z0-9]{10}).*/\1/p' | head -1 || true; }
TEAM="${CHARM_TEAM:-$(team_of "Apple Distribution")}"; TEAM="${TEAM:-$(team_of "Apple Development")}"
[[ -n "$TEAM" ]] || fail "no team: sign in to Xcode (Settings > Accounts), or set CHARM_TEAM"
TEAM_LOWER=$(printf '%s' "$TEAM" | tr 'A-Z' 'a-z')
BUNDLE_ID="${CHARM_BUNDLE_ID:-dev.storycharm.charmstudio.$TEAM_LOWER}"
OUT=build/adhoc; rm -rf "$OUT"; mkdir -p "$OUT"
say "building the core"; node ../core/bundle.mjs >/dev/null
say "archiving $BUNDLE_ID for team $TEAM"
set -o pipefail
xcodebuild -project CharmStudio.xcodeproj -scheme CharmStudio -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$OUT/CharmStudio.xcarchive" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" CODE_SIGN_STYLE=Automatic archive \
  | grep -E 'error:|ARCHIVE (SUCCEEDED|FAILED)' || true
[[ -d "$OUT/CharmStudio.xcarchive" ]] || fail "archive failed"
cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>method</key><string>release-testing</string><key>teamID</key><string>$TEAM</string>
<key>signingStyle</key><string>automatic</string></dict></plist>
PLIST
say "exporting Ad Hoc"
xcodebuild -exportArchive -archivePath "$OUT/CharmStudio.xcarchive" -exportPath "$OUT/export" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -allowProvisioningUpdates | grep -E 'error|EXPORT (SUCCEEDED|FAILED)' || true
IPA="$OUT/export/Charm Studio.ipa"; [[ -f "$IPA" ]] || fail "export failed"
mkdir -p "$OUT/ipa"; (cd "$OUT/ipa" && unzip -q "../export/Charm Studio.ipa")
APP="$OUT/ipa/Payload/Charm Studio.app"
security cms -D -i "$APP/embedded.mobileprovision" > "$OUT/pp.plist"
/usr/libexec/PlistBuddy -c 'Print :ProvisionedDevices' "$OUT/pp.plist" | grep -q "$DEV" || fail "the profile does not list $DEV: run install-iphone.sh $DEV once to register it"
say "profile: $(/usr/libexec/PlistBuddy -c 'Print :Name' "$OUT/pp.plist"), until $(/usr/libexec/PlistBuddy -c 'Print :ExpirationDate' "$OUT/pp.plist")"
say "installing on $DEV"
xcrun devicectl device install app --device "$DEV" "$APP"
rm -rf "$OUT/CharmStudio.xcarchive" "$OUT/ipa"
say "installed. Developer Mode must stay on (iOS 16+). Re-run before the profile expires."
