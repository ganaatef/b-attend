// TeamLano on iPhone: opens without internet and shows notifications.
// tool/build_web.sh fills in the build's files and its version.
const VERSION = "3ac77f6a0c34", FILES = ["/app", "/logo.svg", "/app/assets/AssetManifest.bin", "/app/assets/AssetManifest.bin.json", "/app/assets/FontManifest.json", "/app/assets/assets/fonts/IBMPlexSansArabic-Bold.ttf", "/app/assets/assets/fonts/IBMPlexSansArabic-Medium.ttf", "/app/assets/assets/fonts/IBMPlexSansArabic-Regular.ttf", "/app/assets/assets/fonts/IBMPlexSansArabic-SemiBold.ttf", "/app/assets/fonts/MaterialIcons-Regular.otf", "/app/assets/fonts/fallback/Roboto-Regular.ttf", "/app/assets/packages/material_ui/shaders/ink_sparkle.frag", "/app/assets/shaders/ink_sparkle.frag", "/app/assets/shaders/stretch_effect.frag", "/app/canvaskit-f3c2ff164f/canvaskit.js", "/app/canvaskit-f3c2ff164f/canvaskit.wasm", "/app/icons/icon-180.png", "/app/icons/icon-192.png", "/app/main.dart.js", "/app/manifest.json"];
const CACHE = "teamlano-" + VERSION;

self.addEventListener("install", (event) => {
  // The whole build or none of it: never half of one version.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: "no-cache" })))));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith("teamlano-") && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => {
  if (event.data === "update") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const path = url.pathname === "/app/" ? "/app" : url.pathname;
  if (!FILES.includes(path)) return; // The server's answers are never kept here.
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(path)).then((hit) => hit || fetch(event.request)));
});

// What to say at each time is written by the app on this phone; the server
// only sends the time.
function saved() {
  return new Promise((resolve) => {
    const open = indexedDB.open("teamlano", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onerror = () => resolve([]);
    open.onsuccess = () => {
      const get = open.result.transaction("kv").objectStore("kv").get("alerts");
      get.onsuccess = () => { open.result.close(); resolve(get.result || []); };
      get.onerror = () => { open.result.close(); resolve([]); };
    };
  });
}
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* Shown below as an update. */ }
  event.waitUntil((async () => {
    const show = (title, body, tag, route) => self.registration.showNotification(title, {
      body, tag, renotify: !!tag, icon: "/app/icons/icon-192.png", badge: "/app/icons/icon-192.png", data: { route },
    });
    if (typeof data.at === "number") {
      const due = (await saved()).filter((a) => a.at === data.at);
      // iPhone withdraws the permission when a push shows nothing.
      if (due.length === 0) return show("TeamLano", "راجع مواعيدك في التطبيق.", "check", "");
      for (const a of due) await show(a.title, a.body, a.tag, "");
      return;
    }
    await show(data.title || "TeamLano", data.body || "لديك تحديث جديد. افتح التطبيق للاطلاع عليه.", undefined, data.route || "updates");
  })());
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const route = (event.notification.data || {}).route || "";
  event.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).pathname.startsWith("/app"));
    if (!open) return self.clients.openWindow("/app" + (route ? "?open=" + route : ""));
    if (route) open.postMessage({ open: route });
    return open.focus();
  })());
});
