#!/bin/bash
# ClipMD — launch Chrome for Testing with the extension preloaded (test profile)
DIR="$(cd "$(dirname "$0")" && pwd)"
PROFILE="$HOME/.clipmd-chrome-test-profile"
mkdir -p "$PROFILE"
open -na "$HOME/Library/Caches/ms-playwright/chromium-1223/chrome-mac-x64/Google Chrome for Testing.app" --args \
  --user-data-dir="$PROFILE" \
  --load-extension="$DIR/extension" \
  --no-first-run --no-default-browser-check \
  "file://$DIR/test/fixtures/whois-report.html"
