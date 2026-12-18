/*
 * CareAtHome service worker.
 * - Pages and care data always come from the network (never cached), with a calm offline screen as fallback.
 * - The app's own built files (/_next/static/, content-hashed and never changed) are kept after first use, so
 *   the app opens fast and does not re-download them on every visit or on a slow connection.
 * - Icons, pictures and fonts are served from the cache at once and refreshed in the background.
 * Nothing personal is ever stored: no pages, no API answers, no uploads, no photos of people.
 */
const VERSION = "v7";
const OFFLINE = "careathome-offline-" + VERSION;
const BUILT = "careathome-built-" + VERSION;
const PUBLIC = "careathome-public-" + VERSION;
const OFFLINE_FILES = ["/offline.html", "/icons/app-192.png"];
const BUILT_LIMIT = 300;
const FAST = new URL(self.location.href).searchParams.get("fast") === "1";
const PUBLIC_LIMIT = 80;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE)
      .then((cache) => cache.addAll(OFFLINE_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = [OFFLINE, BUILT, PUBLIC];
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("careathome-") && !keep.includes(key))
          .map((key) => caches.delete(key)),
      );
      // Start loading the page while the worker wakes up: removes the start-up delay on every navigation.
      if (self.registration.navigationPreload)
        await self.registration.navigationPreload.enable().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

/** Keep a cache from growing without end: drop the oldest entries past the limit. */
async function trim(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i]);
}

/** Built files: from the cache when there, else the network (and keep a copy). */
async function builtFile(request) {
  const cache = await caches.open(BUILT);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    trim(BUILT, BUILT_LIMIT);
  }
  return response;
}

/** Public pictures and fonts: answer from the cache at once, refresh the copy in the background. */
async function publicFile(event) {
  const cache = await caches.open(PUBLIC);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok && response.type === "basic") {
        await cache.put(event.request, response.clone());
        trim(PUBLIC, PUBLIC_LIMIT);
      }
      return response;
    })
    .catch(() => hit || Response.error());
  if (hit) {
    event.waitUntil(fresh.catch(() => {}));
    return hit;
  }
  return fresh;
}

async function page(event) {
  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) return preloaded;
    return await fetch(event.request, { cache: "no-store" });
  } catch {
    return (
      (await caches.match("/offline.html")) ||
      new Response("Connect to the internet and try again.", {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(page(event));
  } else if (FAST && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(builtFile(request));
  } else if (
    !url.search &&
    (url.pathname.startsWith("/icons/") ||
      url.pathname.startsWith("/images/") ||
      url.pathname === "/offline.html" ||
      /\.(woff2?|ttf|otf)$/.test(url.pathname))
  ) {
    event.respondWith(publicFile(event));
  }
  // Everything else (API answers, uploads, photos of people, server actions) goes straight to the network.
});

/* Phone notifications (SRS FR-076): show the title only, and open the visit or notifications page. */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const url = typeof data.url === "string" && data.url.startsWith("/dashboard") ? data.url : "/dashboard/notifications";
  event.waitUntil(
    self.registration.showNotification(String(data.title || "CareAtHome"), {
      body: String(data.body || "Open CareAtHome to see the details."),
      icon: "/icons/app-192.png",
      badge: "/icons/app-192.png",
      data: { url },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/dashboard/notifications", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.location.origin));
      return open ? open.navigate(url).then((w) => (w || open).focus()) : self.clients.openWindow(url);
    }),
  );
});
