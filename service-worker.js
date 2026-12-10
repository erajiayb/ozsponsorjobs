/* VisaMigrate / OZ Sponsor Jobs — service worker
 *
 * Caching strategy (safe for a job board):
 * - HTML / navigation: network-first, so job listings are never served
 *   stale as if fresh. Falls back to the cached page, then offline.html.
 * - Same-origin static assets (css/js/icons/images/fonts):
 *   stale-while-revalidate.
 * - Everything else (Google Analytics, ads, any cross-origin request,
 *   non-GET requests): never intercepted for caching — passed straight
 *   to the network.
 *
 * Bump CACHE_VERSION whenever this file's precache list changes so old
 * caches are cleaned up on activate.
 */
'use strict';

var CACHE_VERSION = 'v1';
var STATIC_CACHE = 'visamigrate-static-' + CACHE_VERSION;
var PAGES_CACHE = 'visamigrate-pages-' + CACHE_VERSION;

var PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(function (cache) { return cache.addAll(PRECACHE_URLS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  var keep = [STATIC_CACHE, PAGES_CACHE];
  event.waitUntil(
    caches.keys()
      .then(function (names) {
        return Promise.all(names.map(function (name) {
          if (keep.indexOf(name) === -1) return caches.delete(name);
          return undefined;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function isStaticAsset(url) {
  return /\.(?:css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf)$/i.test(url.pathname);
}

self.addEventListener('fetch', function (event) {
  var request = event.request;

  // Only handle GET requests to our own origin. Analytics, ads and any
  // other cross-origin traffic go straight to the network, uncached.
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page navigations and HTML: network-first.
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          if (response && response.ok) {
            var copy = response.clone();
            caches.open(PAGES_CACHE).then(function (cache) {
              cache.put(request, copy);
            });
          }
          return response;
        })
        .catch(function () {
          return caches.match(request).then(function (cached) {
            return cached || caches.match('/offline.html');
          });
        })
    );
    return;
  }

  // Same-origin static assets: stale-while-revalidate.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(function (cached) {
        var network = fetch(request)
          .then(function (response) {
            if (response && response.ok) {
              var copy = response.clone();
              caches.open(STATIC_CACHE).then(function (cache) {
                cache.put(request, copy);
              });
            }
            return response;
          })
          .catch(function () { return cached; });
        return cached || network;
      })
    );
    return;
  }

  // Anything else same-origin (JSON, feeds, etc.): network only,
  // so job data is never served stale.
});
