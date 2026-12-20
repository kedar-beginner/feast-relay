#!/usr/bin/env bash
# Run from the repo root in WSL. No push or merge.
set -euo pipefail
repo=kedar-beginner/feast-relay
host=${EC2_HOST:?Set EC2_HOST to the current EC2 public IPv4 address}
key=${EC2_KEY:-$HOME/.ssh/aws-learning-key.pem}
[[ $host =~ ^[0-9.]+$ && -r $key ]]
[[ ${1:-} == --deploy || ${1:-} == --preview ]] || { echo 'Choose --preview or --deploy'; exit 1; }
git fetch origin main
sha=$(git rev-parse origin/main)
[[ $(git rev-parse HEAD) == "$sha" ]] && git diff --quiet HEAD -- ops .github/workflows || { echo 'Use the clean reviewed main revision'; exit 1; }
[[ $(gh api "repos/$repo/commits/main" --jq .sha) == "$sha" ]]
run=$(gh run list -R "$repo" --workflow feastrelay.yml --branch main --commit "$sha" --status success --limit 30 --json databaseId,event --jq '[.[] | select(.event=="push" or .event=="workflow_dispatch")][0].databaseId // empty')
[[ $run =~ ^[0-9]+$ ]] || { echo 'No successful main build for this commit.'; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
gh run download "$run" -R "$repo" -n "feastrelay-$sha" -D "$work"
cd "$work"
digest=$(sha256sum release.tgz | cut -d' ' -f1)
[[ $(cat release.sha256) == "$digest  release.tgz" && $(tar -xzOf release.tgz revision.txt) == "$sha" ]]
opts=(-i "$key" -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=15)
remote=(ssh "${opts[@]}" "ubuntu@$host")
echo "Run $run, commit $sha, release $digest"
cd - >/dev/null
"${remote[@]}" 'bash -s -- --check' <ops/activate.sh
[[ $1 == --deploy ]] || { echo 'Preview only. No host changes.'; exit 0; }
dest=$("${remote[@]}" 'mktemp -d "$HOME/feastrelay/releases/ci.XXXXXXXX"')
[[ $dest =~ ^/home/ubuntu/feastrelay/releases/ci\.[a-zA-Z0-9]{8}$ ]]
echo "Staging $dest"
scp "${opts[@]}" "$work/release.tgz" ops/activate.sh "ubuntu@$host:$dest/"
unit=feastrelay-ci-${dest##*.}
echo "If disconnected check on EC2: sudo journalctl -u $unit --no-pager -n 60"
"${remote[@]}" "sudo -n systemd-run --wait --collect --unit=$unit --uid=ubuntu --setenv=HOME=/home/ubuntu /bin/bash '$dest/activate.sh' '$dest' '$digest' '$sha' '$host' || { sudo journalctl -u $unit --no-pager -n 40; exit 1; }"
curl --max-time 15 -fsS "https://$host/" | cmp - <(tar -xzOf "$work/release.tgz" frontend/dist/index.html)
echo 'Release active and public index verified'
