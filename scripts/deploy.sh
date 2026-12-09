#!/usr/bin/env bash
# Deploy the committed HEAD to Hostinger over SSH.
#   scripts/deploy.sh            build locally + publish
#   scripts/deploy.sh rollback   switch back to the previous version
# Needs the deploy key ~/.ssh/hostinger_batch (added in hPanel → SSH) and
# .env.local with production values (NEXT_PUBLIC_* are baked in at build).
#
# Building happens here because the shared-hosting account's thread limit
# makes `next build` fail on the server (EAGAIN).
set -euo pipefail
cd "$(dirname "$0")/.."
SSH=(ssh -p 65002 -i "$HOME/.ssh/hostinger_batch" -o BatchMode=yes -o IdentitiesOnly=yes u350957943@45.84.206.46)

if [ "${1:-}" = "rollback" ]; then
  "${SSH[@]}" 'APP=~/domains/batchcoffeeroastery.com/hbuilds; PREV=$(ls -1dt $APP/versions/*/ | sed -n 2p); [ -n "$PREV" ] || exit 1; ln -sfn "versions/$(basename $PREV)" $APP/current.new && mv -Tf $APP/current.new $APP/current && touch $PREV/nodejs/tmp/restart.txt && echo "rolled back to $(basename $PREV)"'
  exit 0
fi

[ -z "$(git status --porcelain -- src public package.json package-lock.json next.config.ts)" ] \
  || { echo "Commit your changes first."; exit 1; }
grep -q '^NEXT_PUBLIC_SITE_URL=https://batchcoffeeroastery.com' .env.local \
  || { echo ".env.local must have production NEXT_PUBLIC_SITE_URL"; exit 1; }
REV=$(git rev-parse --short HEAD)

echo "==> build $REV"
rm -rf .next
NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 npm run build >/tmp/batch-build.log 2>&1 \
  || { tail -30 /tmp/batch-build.log; exit 1; }

OUT=deploy/out
rm -rf "$OUT" && mkdir -p "$OUT"
cp -a .next/standalone/. "$OUT/"
cp -a .next/static "$OUT/.next/static"
cp -a public "$OUT/public"
rm -f "$OUT"/.env*            # runtime env comes from hPanel
echo "$REV" > "$OUT/.deploy-rev"

echo "==> upload"
"${SSH[@]}" 'rm -rf ~/batch-build && mkdir -p ~/batch-build/nodejs'
COPYFILE_DISABLE=1 tar --no-xattrs -C "$OUT" -czf - . | "${SSH[@]}" 'tar -xzf - -C ~/batch-build/nodejs'
"${SSH[@]}" 'bash -s' < scripts/deploy-remote.sh

echo "==> check"
sleep 4
for p in / /shop /api/catalog; do
  curl -s -o /dev/null -w "  $p → %{http_code}\n" "https://batchcoffeeroastery.com$p"
done
