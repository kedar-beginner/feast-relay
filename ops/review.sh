#!/usr/bin/env bash
# WSL. Read only. Never displays credentials or donor records.
set -euo pipefail
host=${EC2_HOST:?Set EC2_HOST to the current public IPv4 address}
[[ $host =~ ^[0-9.]+$ ]]
key=${EC2_KEY:-$HOME/.ssh/aws-learning-key.pem}
base="https://$host"
failed=0
check(){
  local code
  code=$(curl -sS --max-time 12 -o /dev/null -w '%{http_code}' "$1") || code=000
  echo "$1 returned $code, expected $2"
  if [[ ! $code =~ ^($2)$ ]]; then failed=1; fi
}
check "http://$host/" '301|308'
check "$base/" 200
check "$base/api/v1/donations" 401
check "$base/api/health" 403
curl -fsS --max-time 12 "$base/" | grep -qi '<title>FeastRelay' || failed=1
ssh -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15 -i "$key" "ubuntu@$host" 'bash -se' <<'REMOTE'
set -euo pipefail
cd "$HOME/feastrelay/current"
readlink -f .
for unit in nginx feastrelay snap.certbot.renew.timer; do
  printf '%s ' "$unit"; systemctl is-active "$unit" || echo "Review $unit"
done
ss -H -ltn | awk '$4 ~ /:(22|80|443|3080|3081|5173|3000)$/ {print "Listener",$4}'
df -h /
du -sh "$HOME"/feastrelay/{releases,uploads,backups}
sudo -n openssl x509 -in /etc/letsencrypt/live/feastrelay/fullchain.pem -noout -enddate
curl -fsS --max-time 8 http://127.0.0.1:3080/api/health | grep -q FeastRelay
./node --env-file=runtime.env --input-type=module <<'JS'
import {openStore} from './backend/dist/database/dynamo-store.js';
import assert from 'node:assert/strict';
assert.equal(process.env.STORAGE_DRIVER,'dynamodb');
assert.equal(process.env.FEAST_NAMESPACE,'production');
assert.equal(process.env.DYNAMODB_TABLE_NAME,'FeastRelay-Production');
assert.equal(process.env.AWS_REGION,'ap-southeast-2');
const store=openStore(), rev=await store.revision();
assert(rev>0);
const rows=await store.read();
const live=await (await fetch('http://127.0.0.1:3080/api/v1/donations',{signal:AbortSignal.timeout(8000)})).json();
assert(live.success && Array.isArray(live.data));
assert.equal(await store.revision(),rev,'Concurrent update. Run review again.');
const donations=[...rows].filter(([k])=>k.startsWith('donations#')).map(([,v])=>JSON.parse(v));
const ids=a=>a.map(x=>x.id).sort();
if(JSON.stringify(ids(live.data))!==JSON.stringify(ids(donations))) throw Error('Donation IDs differ');
console.log('DynamoDB revision',rev,'records',rows.size,'matching donation IDs',donations.length);
console.log('KK Foods in production table', donations.some(x=>x.donorName?.trim().toLowerCase()==='kk foods'));
JS
REMOTE
if ((failed)); then echo "Review HTTP results before deployment"; exit 1; fi
echo "HTTP checks passed. Review listeners, service states, expiry and AWS account settings separately."
