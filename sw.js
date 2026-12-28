// Offline support: app files are served from the saved copy, so it opens with no network.
// Bump VERSION whenever any app file changes, so all files update together.
const VERSION = "church-register-v4";
const SHELL = ["./", "style.css", "store.js", "app.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const FONTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
self.addEventListener("install", e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("church-register-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), mine = url.href.startsWith(self.registration.scope);
  if (e.request.method !== "GET" || !(mine || FONTS.includes(url.hostname))) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request.mode === "navigate" ? "./" : e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (FONTS.includes(url.hostname) && (res.ok || res.type === "opaque")) c.put(e.request, res.clone());
    return res;
  }));
});
