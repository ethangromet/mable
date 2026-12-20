#!/bin/sh
# Concatenate the page script into one function block and copy the styles.
set -e
cd "$(dirname "$0")/.."
mkdir -p dist
{
  printf "(function(){'use strict';\n"
  for f in src/js/*.js; do printf '\n// ---- %s ----\n' "$(basename "$f")"; cat "$f"; done
  printf "\n})();\n"
} > dist/app.js
cp src/app.css dist/app.css
cp src/template.json dist/template.json
cp src/thumb.jpg dist/thumb.jpg
rm -rf dist/demo && cp -R src/demo dist/demo
V=$(date +%s)
sed "s/__V__/$V/g" src/index.html > dist/index.html
node --check dist/app.js
echo "built dist/app.js ($(wc -c < dist/app.js | tr -d ' ') bytes)"
