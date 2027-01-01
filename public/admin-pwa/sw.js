// TeamLano Admin is online-only. Never store documents, admin HTML,
// API responses, session data, or credentials in Cache Storage.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;
  if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) return;
  event.respondWith(fetch(event.request, { cache: "no-store" }));
});
