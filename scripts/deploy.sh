#!/usr/bin/env bash
# Deploy the committed HEAD to Hostinger over SSH.
#   scripts/deploy.sh
# Needs the deploy key ~/.ssh/hostinger_batch (added in hPanel → SSH).
set -euo pipefail
cd "$(dirname "$0")/.."
SSH=(ssh -p 65002 -i "$HOME/.ssh/hostinger_batch" -o BatchMode=yes -o IdentitiesOnly=yes u350957943@45.84.206.46)
[ -z "$(git status --porcelain -- src public package.json package-lock.json next.config.ts)" ] \
  || { echo "Commit your changes first."; exit 1; }
REV=$(git rev-parse --short HEAD)
echo "==> upload $REV"
"${SSH[@]}" 'rm -rf ~/batch-build/src && mkdir -p ~/batch-build/src'
git archive HEAD | "${SSH[@]}" "tar -x -C ~/batch-build/src && echo $REV > ~/batch-build/src/.deploy-rev"
"${SSH[@]}" 'bash -s' < scripts/deploy-remote.sh
echo "==> check"
sleep 3
curl -s -o /dev/null -w "https://batchcoffeeroastery.com → %{http_code}\n" https://batchcoffeeroastery.com/
