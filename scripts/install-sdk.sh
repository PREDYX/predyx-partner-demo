#!/usr/bin/env bash
# Until @predyx/partner-sdk is published: build it from a checkout next to this repo, pack it,
# and install the tarball like a partner would (a real copy in node_modules, no symlink).
# Usage: scripts/install-sdk.sh [path-to-partner-sdk]   (default ../partner-sdk)
set -euo pipefail
SDK_DIR="${1:-../partner-sdk}"
(cd "$SDK_DIR" && npm ci --no-audit --no-fund && npm run build && npm pack --pack-destination "$OLDPWD" >/dev/null)
TARBALL="$(ls -t predyx-partner-sdk-*.tgz | head -1)"
npm ci --no-audit --no-fund
npm install --no-save --no-audit --no-fund "./$TARBALL"
node -e "import('@predyx/partner-sdk').then(m => { if (!m.PredyxClient) process.exit(1); console.log('sdk installed from $TARBALL') })"
