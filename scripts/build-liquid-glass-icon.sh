#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ICON_BUNDLE="$ROOT_DIR/apps/desktop/src-tauri/icons/AppIcon.icon"
OUT_DIR="$ROOT_DIR/apps/desktop/src-tauri/resources"
ASSETS_CAR="$OUT_DIR/Assets.car"
TAURI_CONF="$ROOT_DIR/apps/desktop/src-tauri/tauri.conf.json"
INFO_PLIST="$ROOT_DIR/apps/desktop/src-tauri/Info.plist"

if ! xcrun --find actool >/dev/null 2>&1; then
  cat >&2 <<'EOF'
Error: Xcode's `actool` was not found (only Command Line Tools are installed).

To compile macOS Liquid Glass icons (AppIcon.icon -> Assets.car):
  1. Install Xcode 26+ from the Mac App Store (or Apple Developer).
  2. Point xcode-select at Xcode:
       sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
  3. Re-run:
       bun run icon:liquid-glass
EOF
  exit 1
fi

mkdir -p "$OUT_DIR"

xcrun actool "$ICON_BUNDLE" \
  --compile "$OUT_DIR" \
  --platform macosx \
  --minimum-deployment-target 26.0 \
  --app-icon AppIcon \
  --output-format human-readable-text \
  --output-partial-info-plist /dev/null \
  --include-all-app-icons

if [[ ! -f "$ASSETS_CAR" ]]; then
  echo "Error: actool completed but $ASSETS_CAR was not created." >&2
  exit 1
fi

echo "Compiled Liquid Glass icon catalog: $ASSETS_CAR"

if ! grep -q "Resources/Assets.car" "$TAURI_CONF"; then
  echo ""
  echo "Next step — add to apps/desktop/src-tauri/tauri.conf.json under \"bundle\":"
  echo '  "macOS": { "files": { "Resources/Assets.car": "resources/Assets.car" } }'
fi

if ! grep -q "CFBundleIconName" "$INFO_PLIST"; then
  echo ""
  echo "Next step — add to apps/desktop/src-tauri/Info.plist inside <dict>:"
  echo "  <key>CFBundleIconName</key>"
  echo "  <string>AppIcon</string>"
fi
