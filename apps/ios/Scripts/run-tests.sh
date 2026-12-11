#!/usr/bin/env bash
# Runs the XCTest suite on an iOS Simulator (SIM=<name-or-udid>, else CharmStudioTest if present, else the
# first available iPhone simulator).
# Phase 1 runs mock_charm.py on a local port; phase 2 runs a Range-capable file server.
# CHARM_MODEL_TAR=/path/kokoro-int8-en-v0_19.tar.bz2 enables the synthesis tests.
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
STORY_PIN="$HERE/../.."
WORK="$(mktemp -d)"
cd "$HERE"

if [[ -n "${SIM:-}" ]]; then
  if [[ "$SIM" =~ ^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$ ]]; then DEST="platform=iOS Simulator,id=$SIM"
  else DEST="platform=iOS Simulator,name=$SIM"; fi
elif xcrun simctl list devices available 2>/dev/null | grep -q "CharmStudioTest ("; then
  DEST="platform=iOS Simulator,name=CharmStudioTest"
else
  SIM_ID=$(xcrun simctl list devices available -j 2>/dev/null | python3 -c '
import json, sys
d = json.load(sys.stdin).get("devices", {})
for rt in sorted(d.keys(), reverse=True):
    if "iOS" not in rt: continue
    for dev in d[rt]:
        if dev.get("isAvailable") and "iPhone" in dev.get("name", ""):
            print(dev["udid"]); sys.exit(0)
' 2>/dev/null || true)
  [[ -n "$SIM_ID" ]] || { echo "no available iPhone simulator found in Xcode (install an iOS Simulator runtime in Xcode > Settings > Components)" >&2; exit 1; }
  DEST="platform=iOS Simulator,id=$SIM_ID"
fi

PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')

# Every xcodebuild gets a 20 minute wall clock (perl alarm survives exec).
run() { perl -e 'alarm 1200; exec @ARGV' xcodebuild -project CharmStudio.xcodeproj -scheme CharmStudio -destination "$DEST" \
  CODE_SIGNING_ALLOWED=NO "$@" test; }
export TEST_RUNNER_CHARM_TEST_TOUR="$HERE/../core/stories/hello-charm.md" TEST_RUNNER_CHARM_TEST_KITCHEN="$HERE/../core/stories/christmas-kitchen.md"
# Only when there is a model: an empty value counts as set, and the voice tests would fail instead of skip.
[[ -n "${CHARM_MODEL_TAR:-}" ]] && export TEST_RUNNER_CHARM_TEST_MODEL_TAR="$CHARM_MODEL_TAR"
FILTER='Test Case.*(passed|failed|skipped)|Executed|error:|TEST (SUCC|FAIL)|SynthesisTests:'
FAILED=0   # a failed phase must fail the script: the filter below would hide xcodebuild's exit code

python3 "$STORY_PIN/firmware/tools/mock_charm.py" --port "$PORT" --pin 123456 --store "$WORK/charm-fs" >"$WORK/mock.log" 2>&1 &
MOCK=$!; sleep 1
(export TEST_RUNNER_CHARM_TEST_STORE="$WORK/charm-fs" TEST_RUNNER_CHARM_TEST_MOCK="127.0.0.1:$PORT"; run 2>&1 | tee "$WORK/phase1.log" | grep -E "$FILTER"; exit "${PIPESTATUS[0]}") || FAILED=1
kill $MOCK 2>/dev/null

head -c 5000000 /dev/urandom > "$WORK/blob.bin"
SHA=$(shasum -a 256 "$WORK/blob.bin" | cut -d' ' -f1)
python3 "$HERE/Scripts/range_server.py" "$WORK/blob.bin" "$PORT" "$WORK/range.log" & RS=$!; sleep 1
(export TEST_RUNNER_CHARM_TEST_BLOB_URL="http://127.0.0.1:$PORT/blob" TEST_RUNNER_CHARM_TEST_BLOB_SHA="$SHA" TEST_RUNNER_CHARM_TEST_BLOB_SIZE=5000000 TEST_RUNNER_CHARM_TEST_BLOB_PATH="$WORK/blob.bin" TEST_RUNNER_CHARM_TEST_RANGE_LOG="$WORK/range.log"
 run -only-testing:CharmStudioTests/DownloaderTests 2>&1 | tee "$WORK/phase2.log" | grep -E "$FILTER"; exit "${PIPESTATUS[0]}") || FAILED=1
kill $RS 2>/dev/null
echo "logs in $WORK"
exit "$FAILED"
