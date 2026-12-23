#!/bin/sh
# Build the Claude artifact into dist/. Prefer npm run build:claude.
set -e
cd "$(dirname "$0")/.."
node scripts/build.mjs claude
