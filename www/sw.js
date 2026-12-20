/**
 * Atlas Sísmico — Safe App-Shell Service Worker
 *
 * Security & Scientific Data Integrity Policy:
 * - Caches ONLY same-origin static application shell assets (HTML, CSS, JS,
 *   local icons, vendored Leaflet libraries, and local tectonic GeoJSON overlays).
 * - NEVER caches or intercepts external live seismic APIs (USGS, IPMA, EMSC, GeoNet)
 *   or third-party map tile servers, ensuring old seismic data is NEVER silently
 *   presented as live and respecting OSM/Esri tile caching headers.
 */

const SHELL_CACHE = "atlas-sismico-shell-v1.1.1";

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/app.css",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./data/placas.geojson"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("atlas-sismico-") && key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (live seismic APIs, map tiles, Nominatim).
  // Live seismic feeds must ALWAYS come fresh from the network; offline fallback is
  // handled explicitly in application UI with a visible stale-data warning banner.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Navigation requests: network-first with shell fallback so updates propagate quickly
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((c) => c.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Same-origin static assets (JS, CSS, vendored Leaflet, local GeoJSON, icons):
  // stale-while-revalidate for fast cold starts and full offline shell resilience.
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
