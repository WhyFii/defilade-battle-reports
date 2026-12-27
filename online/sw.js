"use strict";
/* Lets the page open without internet: the newest copy when there is a connection, else the kept one. */
const KEPT = "viewer-VERSION", OPENED = "examples-opened"; // the second outlives a new version
const FILES = ["./", "style.css", "language.js", "symbols.js", "russian.js", "scene.js", "ground.js", "shots.js", "moments.js", "armies.js", "online.js", "app.js", "worker.js", "viewer.wasm", "examples.json", "yapplay.webp", "manifest.webmanifest", "icon-192.png"];
addEventListener("install", (e) => { e.waitUntil(caches.open(KEPT).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))); skipWaiting(); });
addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("viewer-") && k !== KEPT) await caches.delete(k);
  await clients.claim();
})()));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // An example never changes, so one that was opened is not downloaded again.
  if (new URL(e.request.url).pathname.includes("/examples/")) return e.respondWith((async () => {
    const kept = await caches.match(e.request);
    if (kept) return kept;
    const r = await fetch(e.request);
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(OPENED).then((c) => c.put(e.request, copy)).catch(() => {})); }
    return r;
  })());
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
