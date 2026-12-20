#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
test -f backend/dist/database/dynamo-store.js
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/backend/scripts" "$stage/frontend/src" "$stage/shared"
cp package{,-lock}.json "$stage/"
for part in backend frontend shared;do cp "$part/package.json" "$stage/$part/";done
cp -r backend/dist "$stage/backend/"
cp backend/scripts/check-dynamo.mjs "$stage/backend/scripts/"
cp frontend/src/{model,scenario}.ts "$stage/frontend/src/"
cd "$stage"
npm ci --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline
host="ubuntu@${EC2_HOST:-52.62.127.83}"
tar -czf - . | ssh -i "${EC2_KEY:-$HOME/.ssh/aws-learning-key.pem}" -o ConnectTimeout=15 -o ServerAliveInterval=10 "$host" '
set -eu
work=$(mktemp -d)
trap '\''rm -rf -- "$work"'\'' EXIT
cd "$work"
tar -xzf -
"$HOME/feastrelay/current/node" backend/scripts/check-dynamo.mjs
'
