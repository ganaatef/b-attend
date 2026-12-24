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
python3 - "$out" <<'PY'
# The files the app needs to open without internet, and a version from their content.
import hashlib, json, pathlib, sys
out = pathlib.Path(sys.argv[1])
skip = {"index.html", "sw.js", "assets/NOTICES", "icons/icon-512.png"}
files = sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file())
digest = hashlib.sha256()
for name in files:
    digest.update(name.encode() + (out / name).read_bytes())
sw = out / "sw.js"
listed = ["/app", "/logo.svg"] + ["/app/" + f for f in files if f not in skip]
sw.write_text(sw.read_text().replace("__VERSION__", digest.hexdigest()[:12]).replace("__FILES__", json.dumps(listed)))
PY
rm -rf ../public/app
cp -r $out ../public/app
du -sh ../public/app
