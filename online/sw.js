"use strict";
/* Lets the page open without internet: the newest copy when there is a connection, else the kept one. */
const KEPT = "viewer-VERSION";
const FILES = ["./", "style.css", "language.js", "symbols.js", "russian.js", "scene.js", "ground.js", "shots.js", "online.js", "app.js", "worker.js", "viewer.wasm", "examples.zip", "yapplay.webp", "manifest.webmanifest", "icon-192.png"];
addEventListener("install", (e) => { e.waitUntil(caches.open(KEPT).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: f === "examples.zip" ? "default" : "reload" }))))); skipWaiting(); });
addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("viewer-") && k !== KEPT) await caches.delete(k);
  await clients.claim();
})()));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
