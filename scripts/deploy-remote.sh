#!/usr/bin/env bash
# Runs ON the Hostinger server (piped in by scripts/deploy.sh) after the
# locally built bundle was unpacked into ~/batch-build/nodejs.
# Publishes it the same way Hostinger's own builder does: new folder in
# hbuilds/versions, flip the `current` symlink, touch Passenger's
# restart.txt. Keeps the 3 newest versions for rollback.
set -euo pipefail
APP=$HOME/domains/batchcoffeeroastery.com/hbuilds
NEW=$HOME/batch-build/nodejs
ID="ssh-$(date -u +%Y%m%d-%H%M%S)-$(cat "$NEW/.deploy-rev")"
V="$APP/versions/$ID"
CUR=$(readlink -f "$APP/current")

mkdir -p "$V/public_html"
mv "$NEW" "$V/nodejs"
mkdir -p "$V/nodejs/tmp"
# Linux build of sharp (image optimisation) — the bundle was built on
# macOS, so reuse the linux binaries from the running version.
rm -rf "$V/nodejs/node_modules/@img" "$V/nodejs/node_modules/sharp"
cp -a "$CUR/nodejs/node_modules/@img" "$CUR/nodejs/node_modules/sharp" "$V/nodejs/node_modules/"
cp -a "$CUR/public_html/.htaccess" "$V/public_html/.htaccess"
printf '{"build_id":"%s","node_version":22,"output_dir":".next","build_script":"build","app_type":"next","package_manager":"npm","runtime":"node"}' "$ID" > "$V/.metadata.json"

ln -sfn "versions/$ID" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
touch "$V/nodejs/tmp/restart.txt"
echo "==> live: $ID"

ls -1dt "$APP"/versions/*/ | tail -n +4 | xargs -r rm -rf
