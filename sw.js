const CACHE_NAME = 'kolekt-cache-v7';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/components.css',
  './css/modals.css',
  './css/responsive.css',
  './css/carte.css',
  './js/state.js',
  './js/shelf.js',
  './js/modals.js',
  './js/supabase.js',
  './js/scanner.js',
  './js/ui.js',
  './js/main.js',
  './js/render/cards.js',
  './js/render/list.js',
  './js/modals/dialogs.js',
  './js/modals/itemForm.js',
  './js/modals/quickSheet.js',
  './js/modals/settings.js',
  './js/carte/carteData.js',
  './js/carte/carteProviders.js',
  './js/carte/carteModals.js',
  './js/carte/carteView.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
