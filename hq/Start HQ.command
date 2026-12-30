#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null; then
  echo "HQ needs Node.js, a free program. Install the LTS version from the page that opens, then start HQ again."
  open https://nodejs.org/en/download
  exit 1
fi
if [ ! -d node_modules/qrcode-generator ]; then
  echo "First-time setup, about a minute..."
  npm install --omit=dev --no-audit --no-fund || { echo "Setup failed. Check your internet connection and try again."; exit 1; }
fi
node launch.js
