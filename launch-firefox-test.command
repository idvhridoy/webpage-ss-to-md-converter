#!/bin/bash
# ClipMD — launch Firefox with the extension loaded (temporary, via web-ext)
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR/dist-firefox"
if ! command -v web-ext >/dev/null 2>&1; then
  echo "web-ext not found — installing globally (one time)..."
  npm install -g web-ext
fi
web-ext run --firefox=/Applications/Firefox.app/Contents/MacOS/firefox \
  --start-url "file://$DIR/test/fixtures/whois-report.html" \
  --browser-console
