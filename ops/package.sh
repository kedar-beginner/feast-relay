#!/usr/bin/env bash
# Linux x64, from repo root after check.sh. The host provides Node and runtime.env.
set -euo pipefail
root=$PWD
[[ $(node -p 'process.platform+"-"+process.arch') == linux-x64 ]]
dir=$(mktemp -d)
pid=
cleanup(){
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || :; wait "$pid" || :; fi
  rm -rf -- "$dir"
}
trap cleanup EXIT
git rev-parse HEAD > "$dir/revision.txt"
node -p 'process.versions.node.split(".")[0]' > "$dir/node-major"
cp package{,-lock}.json "$dir/"
for w in backend shared frontend; do mkdir "$dir/$w"; cp "$w/package.json" "$dir/$w/"; done
cp -r frontend/dist "$dir/frontend/"
cp -r backend/dist "$dir/backend/"
cd "$dir"
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
python3 - <<'PY'
from pathlib import Path
import re
for name,pattern,patch in [
 ('server',r'app\.listen\(\s*PORT\s*,','app.listen(PORT, "127.0.0.1",'),
 ('app',r'app\.use\(\s*notFound\s*\);','app.disable("x-powered-by");\napp.use(express.static("frontend/dist", {dotfiles:"deny"}));\napp.use(notFound);')]:
    p=Path('backend/dist/'+name+'.js')
    data,n=re.subn(pattern,lambda _:patch,p.read_text())
    if n!=1: raise SystemExit("Review compiled entry point "+name)
    p.write_text(data)
PY
node --input-type=module -e 'await import("./backend/dist/database/dynamo-store.js")'
PORT=32801 NODE_ENV=production STORAGE_DRIVER=memory TIMEOUT_SCHEDULER_ENABLED=false node backend/dist/server.js &
pid=$!
curl -fsS --retry 8 --retry-connrefused --retry-delay 1 --max-time 5 http://127.0.0.1:32801/api/health | grep -q FeastRelay
kill -0 "$pid"
curl -fsS http://127.0.0.1:32801/ | cmp - frontend/dist/index.html
curl -fsS http://127.0.0.1:32801/api/v1/donations | grep -q '"success":true'
kill "$pid"; wait "$pid"; pid=
if find . \( -name '.env*' -o -name '*.pem' -o -name runtime.env -o -name .npmrc \) -print -quit | grep -q .; then exit 1; fi
tar -czf "$root/release.tgz" backend frontend shared node_modules package*.json revision.txt node-major
cd "$root"
sha256sum release.tgz >release.sha256
