#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

echo "Checking Gujarat Yojana project..."

test -f index.html
test -f js/app.js
test -f js/filter.js
test -f data/schemes.json
test -f cloudflare/worker/src.js
test -f cloudflare/worker/wrangler.toml

node --check js/app.js
node --check js/filter.js
node --check cloudflare/worker/src.js

echo "Project files and JavaScript syntax are valid."
echo "No installation or database setup is required."
