#!/usr/bin/env bash
# EC2 only. Static Vite root plus /api reverse proxy. Same-schema releases only.
set -Eeuo pipefail
umask 077
base=$HOME/feastrelay
old=$(readlink -f "$base/current")
[[ -L $base/current && $old == "$base"/releases/* && -x $old/node ]]
systemctl is-active --quiet feastrelay
systemctl is-active --quiet nginx
[[ $(systemctl show feastrelay -p NeedDaemonReload --value) == no ]]
sudo -n nginx -t
for setting in STORAGE_DRIVER=dynamodb FEAST_NAMESPACE=production DYNAMODB_TABLE_NAME=FeastRelay-Production AWS_REGION=ap-southeast-2 TIMEOUT_SCHEDULER_ENABLED=true; do
  [[ $(grep "^${setting%%=*}=" "$old/runtime.env") == "$setting" ]]
done
# Only accept an existing dedicated FeastRelay web root. Do not change Nginx config.
mapfile -t roots < <(sudo -n nginx -T 2>/dev/null | awk '$1=="root"{sub(/;$/,"",$2);print $2}' | sort -u)
web=
for path in "${roots[@]}"; do
  path=$(realpath -e "$path" 2>/dev/null) || continue
  [[ $path == /var/www/* && -d "$path/assets" && ! -L "$path/assets" ]] || continue
  grep -qi '<title>FeastRelay' "$path/index.html" || continue
  [[ -z $web ]] || { echo "Multiple web roots. Review nginx."; exit 1; }
  web=$path
done
[[ -n $web ]] || { echo 'No dedicated /var/www FeastRelay root. Review sudo nginx -T root directives.'; exit 1; }
[[ $(df -Pk "$base" | awk 'END{print $4}') -gt 524288 ]]
echo "Current release $old, Nginx web root $web, production settings checked"
[[ $1 != --check ]] || exit 0
new=$1
[[ $new == "$base"/releases/ci.* && $new != "$old" && $2 =~ ^[a-f0-9]{64}$ && $3 =~ ^[a-f0-9]{40}$ ]]
exec 9>"$base/cutover.lock"
flock -n 9
[[ $(readlink -f "$base/current") == "$old" ]]
cd "$new"
printf '%s  release.tgz\n' "$2" | sha256sum -c -
tar --no-same-owner -xzf release.tgz
[[ $(cat revision.txt) == "$3" && $(cat node-major) == "$("$old/node" -p 'process.versions.node.split(".")[0]')" ]] || { echo 'Revision or Node major mismatch'; exit 1; }
[[ -f frontend/dist/index.html && -d frontend/dist/assets && ! -L frontend/dist ]]
[[ -z $(find frontend/dist -mindepth 1 ! -type f ! -type d -print -quit) ]]
[[ -z $(find frontend/dist -mindepth 1 -maxdepth 1 ! -name assets ! -name index.html -print -quit) ]]
cp "$old/node" ./node
install -m 600 "$old/runtime.env" runtime.env
cp "$web/index.html" previous-index.html
printf '%s\n' "$old" >previous-release
probe=
switched=no
publish(){
  sudo -n install -m 644 "$1" "$web/.feast-${new##*/}.tmp" &&
  sudo -n mv -Tf "$web/.feast-${new##*/}.tmp" "$web/index.html"
}
link_release(){
  ln -s "$1" "$new/$2" && mv -Tf "$new/$2" "$base/current"
}
health(){
  local port=$1
  for n in {1..20}; do
    if curl -fsS --max-time 2 "http://127.0.0.1:$port/api/health" 2>/dev/null | grep -q FeastRelay; then
      curl -fsS --max-time 10 "http://127.0.0.1:$port/api/v1/donations" | python3 -c 'import json,sys; x=json.load(sys.stdin);sys.exit(0 if x.get("success") is True and isinstance(x.get("data"),list) else 1)' || return 1
      return 0
    fi
    sleep 1
  done
  return 1
}
finish(){
  rc=$?
  trap - EXIT
  set +e
  if [[ -n $probe ]]; then kill "$probe" 2>/dev/null; wait "$probe"; fi
  if [[ $switched == yes ]]; then
    echo "Release check failed. Restoring $old"
    link_release "$old" undo && sudo -n systemctl restart feastrelay && health 3080 && echo 'Previous service healthy' || echo 'URGENT: check service rollback'
    publish previous-index.html || echo 'URGENT: check index rollback'
  fi
  exit "$rc"
}
trap finish EXIT
trap 'exit 1' INT TERM HUP
listeners=$(ss -H -ltn 'sport = :3081')
[[ -z $listeners ]]
PORT=3081 TIMEOUT_SCHEDULER_ENABLED=false ./node --env-file=runtime.env backend/dist/server.js >probe.log 2>&1 &
probe=$!
health 3081
kill -0 "$probe"
curl -fsS --max-time 5 http://127.0.0.1:3081/ | cmp - frontend/dist/index.html
kill -TERM "$probe"
wait "$probe"
probe=
# Stage immutable assets first. Keep previous assets for cached pages and rollback.
shopt -s nullglob
assets=(frontend/dist/assets/*)
(( ${#assets[@]} > 0 ))
for file in "${assets[@]}"; do
  [[ -f $file && ${file##*/} =~ ^[a-zA-Z0-9_.-]+$ ]]
  target="$web/assets/${file##*/}"
  [[ ! -L $target ]]
  if [[ -e $target ]]; then cmp "$file" "$target"; else sudo -n install -m 644 "$file" "$target"; fi
done
[[ $(readlink -f "$base/current") == "$old" ]]
switched=yes
link_release "$new" next
sudo -n systemctl restart feastrelay
health 3080
pid=$(systemctl show feastrelay -p MainPID --value)
[[ $(readlink -f "/proc/$pid/cwd") == "$new" ]]
for s in STORAGE_DRIVER=dynamodb FEAST_NAMESPACE=production TIMEOUT_SCHEDULER_ENABLED=true; do grep -Fzx "$s" "/proc/$pid/environ" >/dev/null; done
publish frontend/dist/index.html
public_ip=$4
[[ $public_ip =~ ^[0-9.]+$ ]]
curl --max-time 8 -fsS --connect-to "$public_ip:443:127.0.0.1:443" "https://$public_ip/" | cmp - frontend/dist/index.html
switched=no
echo "Deployed $3"
