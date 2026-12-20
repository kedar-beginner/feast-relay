#!/usr/bin/env bash
set -euo pipefail
for f in ops/*.sh; do bash -n "$f"; done
export STORAGE_DRIVER=memory
npm ci --no-audit --no-fund
npm run build --workspace=backend
npm test --workspace=backend
node --test backend/scripts/*.test.mjs
npm run build --workspace=frontend
npm test --workspace=frontend
npm run test:api --workspace=frontend
