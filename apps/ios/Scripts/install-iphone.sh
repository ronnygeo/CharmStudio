#!/usr/bin/env bash
# Build Charm Studio (Release) and install it on a plugged-in, unlocked iPhone.
#   apps/ios/Scripts/install-iphone.sh [device-udid]
# Signing: Xcode signs automatically when it is signed in to your Apple account (Xcode > Settings >
# Accounts). The team is taken from CHARM_TEAM, else from your Apple Development certificate.
# Bundle ID defaults to dev.storycharm.charmstudio.<team> so every Apple account can provision it without
# colliding with another team's registration (override with CHARM_BUNDLE_ID=...).
# Free Apple IDs cannot provision Hotspot Configuration; if signing with it is refused, this script retries
# without that entitlement (the app then offers a copy-password join for the charm's Wi-Fi; home Wi-Fi and
# Bluetooth are unchanged).
# Run ../../setup.sh once first.
set -euo pipefail
cd "$(dirname "$0")/.."
say()  { printf '\033[1;35m[iphone]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[iphone]\033[0m %s\n' "$*" >&2; exit 1; }

[[ -d Vendor/SherpaOnnxC.xcframework ]] || fail "run ./setup.sh at the repo root first"
# GOT: no certificate makes the pipe fail, and "set -e" then ended the script without a word: hence "|| true".
TEAM="${CHARM_TEAM:-$(security find-certificate -c "Apple Development" -p 2>/dev/null | openssl x509 -noout -subject 2>/dev/null | sed -nE 's/.*OU *= *([A-Z0-9]{10}).*/\1/p' | head -1 || true)}"
[[ -n "$TEAM" ]] || fail "no Apple Development certificate: sign in to Xcode (Settings > Accounts), or set CHARM_TEAM"
TEAM_LOWER=$(printf '%s' "$TEAM" | tr 'A-Z' 'a-z')
BUNDLE_ID="${CHARM_BUNDLE_ID:-dev.storycharm.charmstudio.$TEAM_LOWER}"

# Every real iPhone this Mac can reach now, one "udid<TAB>name" per line; plugged-in ones alone if there are any.
# GOT (2026-12-11): matching the word "available" in the printed table also matched "unavailable", and picked
# someone else's absent phone. WHY never guess between two: the wrong phone would get the app.
phones() {
  local j; j=$(mktemp); xcrun devicectl list devices -j "$j" >/dev/null 2>&1 || true
  python3 - "$j" <<'PY'
import json, sys
try: devices = json.load(open(sys.argv[1]))["result"]["devices"]
except Exception: devices = []
found = []
for d in devices:
    h, c = d.get("hardwareProperties", {}), d.get("connectionProperties", {})
    link = c.get("transportType")
    if h.get("deviceType") == "iPhone" and h.get("udid") and link in ("wired", "localNetwork") \
            and c.get("tunnelState") != "unavailable" and c.get("pairingState") == "paired":
        found.append((link == "wired", h["udid"], d.get("deviceProperties", {}).get("name", "iPhone")))
for wired, udid, name in found:
    if wired or not any(f[0] for f in found): print(f"{udid}\t{name}")
PY
  rm -f "$j"
}
DEV="${1:-}"
if [[ -z "$DEV" ]]; then
  FOUND=$(phones)
  [[ -n "$FOUND" ]] || fail "no iPhone found: plug it in, unlock it, trust this Mac (or pass its UDID; xcrun devicectl list devices)"
  [[ $(printf '%s\n' "$FOUND" | wc -l) -eq 1 ]] || fail "more than one iPhone: run this again with the UDID of the one you want:
$FOUND"
  DEV="${FOUND%%$'\t'*}"; say "installing on ${FOUND#*$'\t'}"
fi

say "building the core"; node ../core/bundle.mjs >/dev/null
DD=build/dd
mkdir -p build
LOG=build/install-iphone.log
APP="$DD/Build/Products/Release-iphoneos/Charm Studio.app"
rm -rf "$APP"

# WHY "id=$DEV" (2026-12-01): built for any iPhone, a new phone was never registered and its install failed with
# "This provisioning profile cannot be installed on this device". Built for it, Xcode registers it first.
build_with() {
  xcodebuild -project CharmStudio.xcodeproj -scheme CharmStudio -configuration Release \
    -destination "id=$DEV" -derivedDataPath "$DD" -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
    DEVELOPMENT_TEAM="$TEAM" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" CODE_SIGN_STYLE=Automatic "$@" build
}

say "building $BUNDLE_ID for team $TEAM (first build: a few minutes)"
build_with >"$LOG" 2>&1 || true
grep -E 'error:|warning: .*sign|BUILD (SUCCEEDED|FAILED)' "$LOG" || true

# GOT (2026-12-11): signed out of Xcode, the Hotspot errors show up too, and the retry built a weaker app for a paid team.
grep -q "error: No Accounts" "$LOG" && fail "Xcode is not signed in to your Apple account: Xcode > Settings > Accounts, add it, then run this again"
# WHY only error lines: every log mentions entitlements, so any failed build used to lose the Wi-Fi join.
if [[ ! -d "$APP" ]] && grep -E "error:" "$LOG" | grep -qiE "hotspot|personal (development )?team"; then
  say "retrying without Hotspot Configuration (free Apple IDs do not allow it; manual Wi-Fi join and home Wi-Fi still work)"
  EMPTY_ENT=build/free.entitlements
  cat > "$EMPTY_ENT" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict/></plist>
PLIST
  build_with CODE_SIGN_ENTITLEMENTS="$EMPTY_ENT" >"$LOG" 2>&1 || true
  grep -E 'error:|warning: .*sign|BUILD (SUCCEEDED|FAILED)' "$LOG" || true
fi

[[ -d "$APP" ]] || fail "build failed (see apps/ios/$LOG)"

say "installing on $DEV"
xcrun devicectl device install app --device "$DEV" "$APP"
say "installed. First launch: Settings > General > VPN & Device Management may ask you to trust the developer."
