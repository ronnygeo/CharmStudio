#!/usr/bin/env bash
# Package the playable demo for a GitHub release: a zip that opens from disk, no server and no setup.
#   demo/package.sh
# Output: out/release/CharmStudio-demo-<version>.zip and .zip.sha256 at the repo root.
set -euo pipefail
cd "$(dirname "$0")/.."
say() { printf '\033[1;35m[demo]\033[0m %s\n' "$*"; }
VERSION=$(sed -nE 's/.*versionName = "([^"]+)".*/\1/p' apps/android/app/build.gradle.kts)
node apps/core/bundle.mjs >/dev/null                 # also writes demo/stories.js

WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
NAME="CharmStudio-demo-$VERSION"; PKG="$WORK/$NAME"
# WHY this layout: index.html loads ../apps/core/dist/charm-core.js, as it does in the repository.
mkdir -p "$PKG/demo" "$PKG/apps/core/dist"
cp demo/index.html demo/*.js "$PKG/demo/"
cp apps/core/dist/charm-core.js "$PKG/apps/core/dist/"
cat > "$PKG/Open the demo.html" <<'HTML'
<!DOCTYPE html><meta charset="utf-8"><title>Story Charm demo</title>
<meta http-equiv="refresh" content="0;url=demo/index.html"><a href="demo/index.html">Open the demo</a>
HTML

OUT=out/release; mkdir -p "$OUT"
ZIP="$PWD/$OUT/$NAME.zip"; rm -f "$ZIP"
(cd "$WORK" && find "$NAME" -exec touch -t 202601010000 {} + && zip -qrX "$ZIP" "$NAME")
if command -v shasum >/dev/null; then (cd "$OUT" && shasum -a 256 "$NAME.zip" > "$NAME.zip.sha256")
else (cd "$OUT" && sha256sum "$NAME.zip" > "$NAME.zip.sha256"); fi
say "done: $ZIP"
