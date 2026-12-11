#!/usr/bin/env bash
# Put the StoryPin firmware and a story on a Waveshare ESP32-S3-Touch-AMOLED-1.75C over USB-C, in one go:
#   ./install.sh               build the firmware, flash it, write the story, set the clock
#   ./install.sh --build       compile the firmware into build/ only (no board needed)
#   ./install.sh --code        firmware only (the story files on the board are kept)
#   ./install.sh --story       story files only
#   ./install.sh --clock       just set the board's clock from this computer (if it lost the date)
# Set PORT=/dev/... to pick a serial port when more than one USB device is plugged in.
# The story folder (/story.json and its files, apps/CONTRACTS.md section 2): STORY=<dir> (the output of
# apps/core/cli.mjs build), else data/ when it has story.json, else the sample tour, built into build/hello-charm.
# Needs: arduino-cli with esp32:esp32@3.3.11 (see README.md); Node 22+ and Chrome/Chromium to build a story.
set -euo pipefail
cd "$(dirname "$0")"

say()  { printf '\033[1;35m[story]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[story]\033[0m %s\n' "$*" >&2; exit 1; }

FQBN="esp32:esp32:esp32s3:FlashSize=32M,PSRAM=opi,CDCOnBoot=cdc,PartitionScheme=app5M_little24M_32MB"
FS_OFFSET=$(awk -F, '$1=="spiffs"{gsub(/ /,"",$4);print $4}' StoryPin/partitions.csv)   # the LittleFS partition
FS_SIZE=$(awk -F, '$1=="spiffs"{gsub(/ /,"",$5);print $5}' StoryPin/partitions.csv)
[[ -n "$FS_OFFSET" && -n "$FS_SIZE" ]] || fail "StoryPin/partitions.csv has no spiffs row"

DO_CODE=1 DO_UPLOAD=1 DO_FS=1 DO_CLOCK=1
# One option only: a second one used to be dropped without a word (--code --story wrote no story).
[[ $# -le 1 ]] || fail "one option at a time: no option writes both firmware and story (got: $*)"
case "${1:-}" in
  --build)  DO_UPLOAD=0; DO_FS=0; DO_CLOCK=0 ;;
  --code)   DO_FS=0 ;;
  --story)  DO_CODE=0; DO_UPLOAD=0 ;;
  --clock)  DO_CODE=0; DO_UPLOAD=0; DO_FS=0 ;;
  "") ;;
  *) fail "unknown option $1 (see the top of this file)" ;;
esac

if [[ $DO_FS == 1 || $DO_UPLOAD == 1 ]]; then
  DATA_DIR=$(arduino-cli config dump 2>/dev/null | sed -nE 's/^ *data: *//p' | head -1)
  [[ -n "$DATA_DIR" ]] || { [[ -d "$HOME/Library/Arduino15" ]] && DATA_DIR="$HOME/Library/Arduino15" || DATA_DIR="$HOME/.arduino15"; }
  TOOLS="$DATA_DIR/packages/esp32/tools"
  MKLFS=$(ls "$TOOLS"/mklittlefs/*/mklittlefs 2>/dev/null | head -1 || true)
  ESPTOOL=$(ls "$TOOLS"/esptool_py/*/esptool 2>/dev/null | head -1 || true)
  [[ -x "$MKLFS" && -x "$ESPTOOL" ]] || fail "ESP32 tools not found under $TOOLS: run ../setup.sh first"
fi

USER_PORT="${PORT:-}"
port() {
  if [[ -n "$USER_PORT" ]]; then [[ -e "$USER_PORT" ]] && printf '%s\n' "$USER_PORT" || true
  else ls /dev/cu.usbmodem* /dev/ttyACM* /dev/ttyUSB* 2>/dev/null | head -1 || true; fi
}

if [[ $DO_UPLOAD == 1 || $DO_FS == 1 || $DO_CLOCK == 1 ]]; then
  PORT=$(port)
  [[ -n "$PORT" ]] || fail "No board found. Plug it in with a USB-C *data* cable. Still nothing? Hold BOOT, tap PWR (or replug), let go of BOOT, and run again."
  say "board on $PORT"
fi

if [[ $DO_FS == 1 && -z "${STORY:-}" ]]; then
  if [[ -f data/story.json ]]; then STORY=data
  else
    say "building the sample story (hello-charm)"
    node ../apps/core/bundle.mjs
    node ../apps/core/cli.mjs build ../apps/core/stories/hello-charm.md --out build/hello-charm --q 0.48
    STORY=build/hello-charm
  fi
fi

if [[ $DO_CODE == 1 ]]; then
  say "building the firmware"
  # The build stamp ("fw"): written fresh, because __TIME__ only moves when link.cpp itself is recompiled.
  date +'#define FW_STAMP "%y%m%d%H%M"' > StoryPin/stamp.h
  # WHY the prefix map: source paths end up in the firmware's error strings, home folder and user name included.
  # GOT: the cached core keeps old paths; CLEAN=1 (package.sh) rebuilds it.
  MAP="-ffile-prefix-map=$HOME=~"; EXTRA=(); [[ "${CLEAN:-0}" == 1 ]] && EXTRA=(--clean)
  arduino-cli compile ${EXTRA[@]+"${EXTRA[@]}"} --fqbn "$FQBN" --libraries libraries --output-dir build \
    --build-property "compiler.c.extra_flags=$MAP" --build-property "compiler.cpp.extra_flags=$MAP" \
    --build-property "compiler.S.extra_flags=$MAP" StoryPin
  if [[ $DO_UPLOAD == 0 ]]; then
    say "built build/StoryPin.ino.bin"
    exit 0
  fi
  say "flashing the firmware"
  arduino-cli upload -p "$PORT" --fqbn "$FQBN" --input-dir build StoryPin
fi

if [[ $DO_FS == 1 ]]; then
  [[ -f "$STORY/story.json" ]] || fail "$STORY has no story.json (see the top of this file)"
  say "packing $STORY into a LittleFS image"
  mkdir -p build
  rm -rf build/story-fs-src && cp -R "$STORY" build/story-fs-src   # never write into someone else's build folder
  # The same manifest push.py keeps, so a later Wi-Fi push sends only what changed.
  python3 - <<'PY'
import hashlib
from pathlib import Path
d = Path("build/story-fs-src")
(d / "manifest.txt").write_text("".join(f"/{p.relative_to(d).as_posix()} {hashlib.sha1(p.read_bytes()).hexdigest()}\n"
    for p in sorted(d.rglob("*")) if p.is_file() and not p.name.startswith(".") and p.name != "manifest.txt"))
PY
  # mklittlefs exits 0 even when the story does not fit and leaves the last file empty: read its output instead.
  "$MKLFS" -c build/story-fs-src -p 256 -b 4096 -s "$FS_SIZE" build/story-fs.bin > build/mklittlefs.log 2>&1 || true
  if grep -qiE "error|full" build/mklittlefs.log; then
    grep -iE "error|full" -B1 build/mklittlefs.log >&2
    fail "the story does not fit the $FS_SIZE-byte story partition; nothing was written (build/mklittlefs.log)"
  fi
  sleep 2; PORT=$(port)
  say "writing the story (a few minutes; the board reboots after)"
  "$ESPTOOL" --chip esp32s3 -p "$PORT" -b 921600 write-flash "$FS_OFFSET" build/story-fs.bin
fi

# GOT (2026-12-01): the upload's RTS reset sometimes left the chip in its USB download mode (ROM log "boot:0x23"):
# a black screen no button can start. A watchdog reset always boots the firmware.
if [[ $DO_UPLOAD == 1 || $DO_FS == 1 ]]; then
  sleep 2; PORT=$(port)
  say "starting the firmware"
  "$ESPTOOL" --chip esp32s3 -p "$PORT" --before default-reset --after watchdog-reset chip-id > build/boot-reset.log 2>&1 \
    || say "could not reset it into the firmware (build/boot-reset.log); if the screen stays dark, replug it"
  sleep 2
fi

# The clock: the board has no clock chip, so it keeps this computer's local time while it has power.
if [[ $DO_CLOCK == 1 ]]; then
  say "setting the clock"
  for _ in 1 2 3 4 5 6 7 8; do PORT=$(port); [[ -n "$PORT" ]] && break; sleep 1; done
  [[ -n "$PORT" ]] || fail "the board did not come back on USB; replug it and run ./install.sh --clock"
  sleep 3
  NOW=$(python3 -c 'import time; t = time.time(); print("%d,%d" % (t, time.localtime(t).tm_gmtoff))')
  if [[ "$(uname -s)" == Darwin ]]; then stty -f "$PORT" 115200 2>/dev/null || true
  else stty -F "$PORT" 115200 2>/dev/null || true; fi
  printf 'T%s\n' "$NOW" > "$PORT"
  say "done. The board shows today's chapter (before the first one: the home world and the countdown)."
  say "Settings: hold BOTH side buttons together for 3 seconds. Preview steps through the chapters."
fi
