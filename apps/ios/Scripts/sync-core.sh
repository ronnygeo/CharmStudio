#!/bin/sh
# Copies the studio core into Resources/core: the real apps/core/dist when it exists, else the stub.
# Resources/core/SOURCE says which. Runs before every build.
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$HERE/../core/dist"
OUT="$HERE/Resources/core"
if [ -f "$DIST/index.html" ] && [ -f "$DIST/charm-core.js" ] && [ -z "$CHARM_STUB_CORE" ]; then SRC="$DIST"; NAME=real; else SRC="$HERE/Tests/Fixtures/stub-core"; NAME=stub; fi
mkdir -p "$OUT"
rsync -a --delete --exclude SOURCE "$SRC/" "$OUT/"
echo "$NAME" > "$OUT/SOURCE"
# The story prompt: the core's file when it exists, else ours.
if [ -f "$HERE/../core/STORY-PROMPT.md" ]; then cp "$HERE/../core/STORY-PROMPT.md" "$HERE/Resources/STORY-PROMPT.md"; fi
