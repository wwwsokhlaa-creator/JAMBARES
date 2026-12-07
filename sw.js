
const CACHE_NAME = "jambare-v5";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./app.js?v=3",
  "./config.js",
  "./auth.js",
  "./admin.js",
  "./library.js",
  "./library.js?v=8",
  "./manifest.webmanifest",

  // Assistant AKD IA
  "./akd.js",
  "./akd-ui.js",
  "./akd.css",
  "./akd-plans.js",
  "./akd-plans.css",

  // Identite visuelle JAMBARE
  "./jambare-logo.png",
  "./jambare-icon-192.png",
  "./jambare-portrait.jpg"
];

const ALLOWED_URLS = new Set(
  FILES_TO_CACHE.map(file =>
    new URL(file, self.registration.scope).href
  )
);

// INSTALLATION

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache =>
        cache.addAll(
          FILES_TO_CACHE.map(file =>
            new Request(file, {
              cache: "reload"
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// SUPPRESSION DES ANCIENS CACHES

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key =>
              /^jambare-v\d+$/.test(key) &&
              key !== CACHE_NAME
            )
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// GESTION DES RESSOURCES

self.addEventListener("fetch", event => {

  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  if (!url.pathname.startsWith(
    new URL(self.registration.scope).pathname
  )) return;

  const isNavigation =
    event.request.mode === "navigate";

  const isAllowed =
    ALLOWED_URLS.has(url.href);

  if (!isNavigation && !isAllowed) return;

  event.respondWith(
    fetch(event.request, {
      cache: "no-cache"
    })
      .then(async response => {

        if (
          response.ok &&
          isAllowed &&
          !isNavigation &&
          response.type === "basic"
        ) {
          try {
            const cache =
              await caches.open(CACHE_NAME);

            await cache.put(
              event.request,
              response.clone()
            );
          } catch (error) {
            console.warn(
              "Cache indisponible :", error
            );
          }
        }

        return response;
      })

      .catch(async () => {

        const cache =
          await caches.open(CACHE_NAME);

        if (isAllowed) {
          const cached =
            await cache.match(event.request);

          if (cached) return cached;
        }

        if (isNavigation) {
          const page =
            await cache.match("./index.html");

          if (page) return page;
        }

        return Response.error();
      })
  );
});
