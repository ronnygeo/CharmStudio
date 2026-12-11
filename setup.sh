#!/usr/bin/env bash
# One-time setup after `git clone` (macOS or Linux). Safe to run again.
#   ./setup.sh            everything: phone-app binaries, the core, the charm's toolchain
#   ./setup.sh --apps     only what the phone apps need (no arduino-cli)
# Needs: Node 22+, curl, unzip, and Chrome/Chromium (to build stories on a computer).
# Also: Xcode on macOS (for the iPhone app); JDK 17 and the Android SDK (for the Android app).
set -euo pipefail
cd "$(dirname "$0")"
say()  { printf '\033[1;35m[setup]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[setup]\033[0m %s\n' "$*" >&2; exit 1; }
APPS_ONLY=0; [[ "${1:-}" == --apps ]] && APPS_ONLY=1
OS="$(uname -s)"

command -v node >/dev/null || fail "Node 22+ is missing (macOS: brew install node; Linux: https://nodejs.org)"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[[ "$NODE_MAJOR" -ge 22 ]] || fail "Node 22+ is required (found $(node -v))"
command -v curl >/dev/null || fail "curl is missing"

sha256() {
  if command -v shasum >/dev/null; then shasum -a 256 "$1" | awk '{print $1}'
  else sha256sum "$1" | awk '{print $1}'; fi
}

# fetch <url> <sha256> <out> — download once, verify, keep.
fetch() {
  local url="$1" sum="$2" out="$3"
  if [[ -f "$out" ]] && [[ "$(sha256 "$out")" == "$sum" ]]; then return; fi
  say "downloading $(basename "$out")"
  mkdir -p "$(dirname "$out")"
  curl -fL --retry 3 -o "$out.part" "$url"
  [[ "$(sha256 "$out.part")" == "$sum" ]] || { rm -f "$out.part"; fail "checksum mismatch: $url"; }
  mv "$out.part" "$out"
}

# iPhone (macOS only): sherpa-onnx (voice engine), apps/ios/Vendor/README.md says why this exact build.
if [[ "$OS" == Darwin ]]; then
  if [[ ! -d apps/ios/Vendor/SherpaOnnxC.xcframework ]]; then
    command -v unzip >/dev/null || fail "unzip is missing"
    Z=apps/ios/Vendor/sherpa-ios.zip
    fetch https://github.com/k2-fsa/sherpa-onnx/releases/download/xcframework/sherpa-onnx-v1.13.8-ios-shared-onnxruntime-static.xcframework.zip \
          e259a7d3b38ad7dec49bb078252a30bb42ede8355e2bb130cf8c1c78ed131f75 "$Z"
    (cd apps/ios/Vendor && unzip -q sherpa-ios.zip && rm sherpa-ios.zip)
  fi
  if [[ ! -d apps/ios/CharmStudio.xcodeproj ]] && ! command -v xcodegen >/dev/null; then
    command -v brew >/dev/null && { say "installing xcodegen"; brew install xcodegen; }
  fi
fi

# Android: the same engine as an .aar, the same version as the iPhone's: v2 ignores espeak-ng, so Kokoro is silent.
fetch https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-1.13.8.aar \
      633c24321e06b1fe79feafa03ea16cbc0f8a286641e2da3559bac91bdb13bd96 apps/android/vendor/sherpa-onnx-1.13.8.aar

# The studio core both apps bundle (Xcode copies it in with Scripts/sync-core.sh).
say "building the core"
node apps/core/bundle.mjs

# Android: where this machine's SDK is (per-machine, so never committed).
DEFAULT_SDK="$HOME/Library/Android/sdk"
[[ "$OS" == Darwin ]] || DEFAULT_SDK="$HOME/Android/Sdk"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$DEFAULT_SDK}}"
if [[ ! -f apps/android/local.properties && -d "$SDK" ]]; then echo "sdk.dir=$SDK" > apps/android/local.properties
elif [[ ! -d "$SDK" ]]; then say "no Android SDK at $SDK: install Android Studio (or set ANDROID_HOME) for the Android app"; fi

if [[ $APPS_ONLY == 0 ]]; then
  # The charm's firmware toolchain (firmware/README.md).
  if ! command -v arduino-cli >/dev/null; then
    if command -v brew >/dev/null; then say "installing arduino-cli"; brew install arduino-cli
    else fail "arduino-cli is missing: install it from https://arduino.github.io/arduino-cli/ (or pass --apps)"; fi
  fi
  ESP_URL=https://espressif.github.io/arduino-esp32/package_esp32_index.json
  # Never overwrite an existing config: only create one, and add the ESP32 URL if it is missing.
  arduino-cli config dump 2>/dev/null | grep -q "$ESP_URL" || {
    arduino-cli config init >/dev/null 2>&1 || true
    arduino-cli config add board_manager.additional_urls "$ESP_URL"; }
  arduino-cli core update-index
  arduino-cli core list | grep -q 'esp32:esp32 *3.3.11' || { say "installing the ESP32 core (a few minutes)"; arduino-cli core install esp32:esp32@3.3.11; }
fi

say "done. Next:"
[[ "$OS" == Darwin ]] && echo "   iPhone:  plug it in, unlock it, then  apps/ios/Scripts/install-iphone.sh"
echo "   Android: (cd apps/android && ./gradlew assembleDebug)"
[[ $APPS_ONLY == 1 ]] || echo "   Charm:   plug it in by USB-C, then  firmware/install.sh   (or firmware/install.sh --build to compile only)"
