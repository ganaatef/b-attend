#!/bin/bash
# Builds the staff app for iPhone (added to the Home Screen from /app) into
# public/app of the site. Run it, then commit public/app, with every app release.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf build/web
flutter build web --release --no-web-resources-cdn --no-source-maps --base-href /app/
out=build/web
kit="canvaskit-$(sha256sum $out/canvaskit/canvaskit.wasm | cut -c1-10)"
# Only the full CanvasKit is used (see index.html).
mkdir "$out/$kit"
mv $out/canvaskit/canvaskit.js $out/canvaskit/canvaskit.wasm "$out/$kit/"
rm -rf $out/canvaskit $out/flutter_service_worker.js $out/flutter_bootstrap.js $out/flutter.js $out/flutter.js.map $out/.last_build_id $out/version.json
sed -i "s/__CANVASKIT__/$kit/" $out/index.html
rm -rf ../public/app
cp -r $out ../public/app
du -sh ../public/app
