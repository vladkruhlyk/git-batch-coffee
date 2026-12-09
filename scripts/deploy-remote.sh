#!/usr/bin/env bash
# Runs ON the Hostinger server (piped in by scripts/deploy.sh).
# Builds ~/batch-build/src and publishes it the same way Hostinger's own
# builder does: new folder in hbuilds/versions, flip the `current`
# symlink, touch Passenger's restart.txt. Keeps the 3 newest versions.
set -euo pipefail
export PATH=/opt/alt/alt-nodejs22/root/usr/bin:$PATH
APP=$HOME/domains/batchcoffeeroastery.com/hbuilds
SRC=$HOME/batch-build/src
cd "$SRC"

# Load the env vars set in hPanel (values may contain spaces — no `source`).
while IFS= read -r line || [ -n "$line" ]; do
  [[ -z "$line" || "$line" == \#* || "$line" != *=* ]] && continue
  k=${line%%=*}; v=${line#*=}
  if [[ "$v" == \'*\' ]]; then v=${v:1:${#v}-2}; fi
  if [[ "$v" == \"*\" ]]; then v=${v:1:${#v}-2}; fi
  export "$k=$v"
done < "$APP/config/.env"
export NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
# Shared hosting caps threads per account; the box reports 64 CPUs, so
# Node/V8 would spawn far too many. Keep every pool tiny.
export NODE_OPTIONS="--v8-pool-size=2 --max-old-space-size=2048"
export UV_THREADPOOL_SIZE=2

echo "==> npm ci"
npm ci --no-audit --no-fund --loglevel=error --include=dev
echo "==> build"
npm run build 2>&1 | grep -vE "^\s+[├└│]" || { echo "BUILD FAILED"; exit 1; }
[ -f .next/standalone/server.js ] || { echo "no standalone output"; exit 1; }

ID="ssh-$(date -u +%Y%m%d-%H%M%S)-$(cat .deploy-rev 2>/dev/null || echo manual)"
V="$APP/versions/$ID"
echo "==> publish $ID"
mkdir -p "$V/nodejs/tmp" "$V/public_html"
cp -a .next/standalone/. "$V/nodejs/"
cp -a .next/static "$V/nodejs/.next/static"
cp -a public "$V/nodejs/public"
cp -a "$APP/current/public_html/.htaccess" "$V/public_html/.htaccess"
printf '{"build_id":"%s","node_version":22,"output_dir":".next","build_script":"build","app_type":"next","package_manager":"npm","runtime":"node"}' "$ID" > "$V/.metadata.json"

ln -sfn "versions/$ID" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
touch "$V/nodejs/tmp/restart.txt"
echo "==> live: $(readlink "$APP/current")"

# Prune old versions (keep 3 newest).
ls -1dt "$APP"/versions/*/ | tail -n +4 | xargs -r rm -rf
