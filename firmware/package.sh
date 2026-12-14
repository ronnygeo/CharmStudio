#!/usr/bin/env bash
# Package the charm's firmware and the sample tour for a GitHub release, for people who flash without building:
#   firmware/package.sh
# Output: out/release/CharmStudio-firmware-<version>.zip and .zip.sha256 at the repo root (the version is the apps').
# The zip holds charm-firmware.bin (bootloader, partitions and app, flashed at 0x0), sample-story.bin (the story
# partition), charm-update.bin (the app alone, for the phone apps' "Send firmware") and FLASHING.md. Needs what install.sh needs: run ../setup.sh once first.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
say()  { printf '\033[1;35m[package]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[package]\033[0m %s\n' "$*" >&2; exit 1; }

VERSION=$(sed -nE 's/.*versionName = "([^"]+)".*/\1/p' "$ROOT/apps/android/app/build.gradle.kts")
FS_OFFSET=$(awk -F, '$1=="spiffs"{gsub(/ /,"",$4);print $4}' StoryPin/partitions.csv)
FS_SIZE=$(awk -F, '$1=="spiffs"{gsub(/ /,"",$5);print $5}' StoryPin/partitions.csv)
DATA_DIR=$(arduino-cli config dump 2>/dev/null | sed -nE 's/^ *data: *//p' | head -1)
[[ -n "$DATA_DIR" ]] || { [[ -d "$HOME/Library/Arduino15" ]] && DATA_DIR="$HOME/Library/Arduino15" || DATA_DIR="$HOME/.arduino15"; }
ESP="$DATA_DIR/packages/esp32"
MKLFS=$(ls "$ESP"/tools/mklittlefs/*/mklittlefs 2>/dev/null | head -1 || true)
ESPTOOL=$(ls "$ESP"/tools/esptool_py/*/esptool 2>/dev/null | head -1 || true)
BOOT_APP0=$(ls "$ESP"/hardware/esp32/*/tools/partitions/boot_app0.bin 2>/dev/null | head -1 || true)
[[ -x "$MKLFS" && -x "$ESPTOOL" && -f "$BOOT_APP0" ]] || fail "ESP32 tools not found under $ESP: run ../setup.sh first"

CLEAN=1 ./install.sh --build
# GOT: release builds must not carry this computer's paths (user name included) in their error strings.
if strings build/StoryPin.ino.bin | grep -qF "$HOME/"; then fail "the firmware still contains $HOME paths: not packaging it"; fi
say "building the sample tour"
node ../apps/core/bundle.mjs >/dev/null
node ../apps/core/cli.mjs build ../apps/core/stories/hello-charm.md --out build/hello-charm --q 0.48 >/dev/null

WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
PKG="$WORK/CharmStudio-firmware-$VERSION"; mkdir -p "$PKG"
# WHY not arduino-cli's merged.bin: it is padded to the whole 32 MB chip. This one stops at the app's end.
"$ESPTOOL" --chip esp32s3 merge-bin -o "$PKG/charm-firmware.bin" --flash-mode dio --flash-size 32MB \
  0x0 build/StoryPin.ino.bootloader.bin 0x8000 build/StoryPin.ino.partitions.bin 0xe000 "$BOOT_APP0" \
  0x10000 build/StoryPin.ino.bin >/dev/null

cp build/StoryPin.ino.bin "$PKG/charm-update.bin"

# The same story image install.sh writes, with the manifest a later Wi-Fi push compares against.
cp -R build/hello-charm "$WORK/fs"
python3 - "$WORK/fs" <<'PY'
import hashlib, sys
from pathlib import Path
d = Path(sys.argv[1])
(d / "manifest.txt").write_text("".join(f"/{p.relative_to(d).as_posix()} {hashlib.sha1(p.read_bytes()).hexdigest()}\n"
    for p in sorted(d.rglob("*")) if p.is_file() and not p.name.startswith(".") and p.name != "manifest.txt"))
PY
"$MKLFS" -c "$WORK/fs" -p 256 -b 4096 -s "$FS_SIZE" "$PKG/sample-story.bin" > "$WORK/mklittlefs.log" 2>&1 || true
if grep -qiE "error|full" "$WORK/mklittlefs.log"; then cat "$WORK/mklittlefs.log" >&2; fail "the sample tour does not fit"; fi

cat > "$PKG/FLASHING.md" <<EOF
# Charm Studio firmware $VERSION

For the Waveshare ESP32-S3-Touch-AMOLED-1.75C only. Plug it in with a USB-C *data* cable.

| File | Offset | What |
|---|---|---|
| \`charm-firmware.bin\` | \`0x0\` | the firmware (bootloader, partition table and app) |
| \`sample-story.bin\` | \`$FS_OFFSET\` | the sample tour; leave it out to keep the story already on the charm |
| \`charm-update.bin\` | none: sent from the phone | the app alone, for a charm that already runs this firmware |

**In a browser** (Chrome or Edge): open https://espressif.github.io/esptool-js/, press Connect, choose the board's
port, add both files at the offsets above, and press Program.

**From a terminal** (\`pip install esptool\`):

    esptool --chip esp32s3 write-flash 0x0 charm-firmware.bin $FS_OFFSET sample-story.bin

**Already running this firmware?** No cable to a computer needed: put \`charm-update.bin\` on the phone, keep the charm
on USB power, and in Charm Studio open Charm > Firmware, pick the file and press Send firmware. The story stays.

No port found? Hold BOOT, tap PWR (or replug), let go of BOOT, and try again. When it is done, replug the board.
The phone app sets the charm's clock the first time it connects. Before you plug in a battery, read
firmware/BATTERY.md in the repository.
EOF

OUT="$ROOT/out/release"; mkdir -p "$OUT"
ZIP="$OUT/CharmStudio-firmware-$VERSION.zip"
rm -f "$ZIP"; (cd "$WORK" && TZ=UTC touch -t 202601010000 "$(basename "$PKG")"/* && zip -qrX "$ZIP" "$(basename "$PKG")")
if command -v shasum >/dev/null; then (cd "$OUT" && shasum -a 256 "$(basename "$ZIP")" > "$(basename "$ZIP").sha256")
else (cd "$OUT" && sha256sum "$(basename "$ZIP")" > "$(basename "$ZIP").sha256"); fi
say "done: $ZIP"
