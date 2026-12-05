#!/usr/bin/env bash
# Invoke only through drun with the Playwright image. Preview packages stay in /tmp.
set -euo pipefail
npm run typecheck
npm test
npm install --prefix /tmp/memory-bank-preview --no-audit --no-fund playwright@1.58.0
export PLAYWRIGHT_MODULE=/tmp/memory-bank-preview/node_modules/playwright/index.mjs
npm run build
node node_modules/next/dist/bin/next start > /tmp/memory-bank-preview-server.log 2>&1 &
preview_pid=$!
trap 'kill "$preview_pid" 2>/dev/null || true' EXIT
node scripts/preview-check.mjs
