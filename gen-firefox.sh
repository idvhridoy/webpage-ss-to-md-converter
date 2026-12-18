#!/bin/bash
# Generate dist-firefox/ (Firefox-compatible variant) from extension/
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$DIR/dist-firefox"
cp -R "$DIR/extension" "$DIR/dist-firefox"
python3 - "$DIR/dist-firefox/manifest.json" <<'PY'
import json, sys
p = sys.argv[1]
m = json.load(open(p))
m['background'] = {'scripts': ['background.js']}
m['browser_specific_settings'] = {'gecko': {'id': 'clipmd@hridoythebest.local', 'strict_min_version': '109.0'}}
json.dump(m, open(p, 'w'), indent=2)
print('dist-firefox generated')
PY
