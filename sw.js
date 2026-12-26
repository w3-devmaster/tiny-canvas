/* TinyCanvas service worker. Generated from scripts/sw.template.js by scripts/build-sw.mjs. */
const VERSION = "a62663d9a95fe00e";
/** "" at the domain root, otherwise e.g. "/tiny-canvas". */
const BASE = "/tiny-canvas";
const PRECACHE = [
  "/tiny-canvas/_next/static/Itk7ZbWBl2dXtMfYDSTCv/_buildManifest.js",
  "/tiny-canvas/_next/static/Itk7ZbWBl2dXtMfYDSTCv/_clientMiddlewareManifest.js",
  "/tiny-canvas/_next/static/Itk7ZbWBl2dXtMfYDSTCv/_ssgManifest.js",
  "/tiny-canvas/_next/static/chunks/0cz1d0mv5g_q7.js",
  "/tiny-canvas/_next/static/chunks/1t09y8k7xqne6.js",
  "/tiny-canvas/_next/static/chunks/2-v1hgrzj6e_l.js",
  "/tiny-canvas/_next/static/chunks/2k5g7sr0vz0p9.js",
  "/tiny-canvas/_next/static/chunks/2lc9yrywpgdfa.js",
  "/tiny-canvas/_next/static/chunks/2o45rkvu2f6q4.js",
  "/tiny-canvas/_next/static/chunks/2v-eknqpy3qx0.js",
  "/tiny-canvas/_next/static/chunks/3m6ygv8vhf3gs.js",
  "/tiny-canvas/_next/static/chunks/3rdpsvm-v3epy.css",
  "/tiny-canvas/_next/static/chunks/turbopack-02jokjrv2w_en.js",
  "/tiny-canvas/_next/static/media/mali-latin-500-normal.1kmbt5drd025i.woff2",
  "/tiny-canvas/_next/static/media/mali-latin-700-normal.163sm6v5v9oxd.woff2",
  "/tiny-canvas/_next/static/media/mali-thai-500-normal.3e7h2donbnjqj.woff2",
  "/tiny-canvas/_next/static/media/mali-thai-700-normal.1cxe8zadh6xr2.woff2",
  "/tiny-canvas/favicon.ico",
  "/tiny-canvas/icons/apple-touch-icon.png",
  "/tiny-canvas/icons/favicon.png",
  "/tiny-canvas/icons/icon-192.png",
  "/tiny-canvas/icons/icon-512.png",
  "/tiny-canvas/icons/maskable-512.png",
  "/tiny-canvas/",
  "/tiny-canvas/manifest.webmanifest"
];

const CACHE_PREFIX = "tiny-canvas-";
const CACHE = CACHE_PREFIX + VERSION;
const PRECACHED = new Set(PRECACHE);
/** Detailed pages are too many to precache; each is kept once seen. Outlives versions, hence outside CACHE_PREFIX. */
const ART_CACHE = "tinycanvas-art";

/** Some hosts redirect; browsers refuse a redirected response for a navigation, so unwrap it. */
async function fetchForPrecache(url) {
  const response = await fetch(new Request(url, { cache: "reload", credentials: "same-origin" }));
  if (!response.ok) throw new Error(`Precache failed: ${response.status} ${url}`);
  if (!response.redirected) return response;
  return new Response(await response.blob(), { status: 200, headers: response.headers });
}

/** All or nothing: if any file fails, installation fails and the previous version stays in charge. */
async function install() {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(PRECACHE.map(async (url) => cache.put(url, await fetchForPrecache(url))));
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

/**
 * Deletes caches of older versions, unless more than `maxWindows` tabs are open: a tab still
 * running the previous version (with a drawing we must not interrupt) may yet lazy-load a chunk
 * that only its own cache has. While another worker is installing or waiting, its newer cache is
 * indistinguishable from an old one, so cleaning is left to that worker.
 */
async function deleteOldCaches(maxWindows) {
  if (self.registration.installing || self.registration.waiting) return;
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (windows.length > maxWindows) return;
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE).map((name) => caches.delete(name)),
  );
}

self.addEventListener("install", (event) => {
  // No skipWaiting(): an update waits until the page asks for it or every tab is closed.
  event.waitUntil(install());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await deleteOldCaches(0);
      // Makes the very first visit offline capable. The page ignores this unless it asked to update.
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
  // Sent by a freshly loaded page, which is therefore running the current version.
  if (event.data?.type === "CLEAN_UP") event.waitUntil(deleteOldCaches(1));
});

/** This version first, then caches kept for tabs that still run an older version. */
async function matchAsset(pathname) {
  const current = await (await caches.open(CACHE)).match(pathname, { ignoreVary: true });
  return current ?? caches.match(pathname, { ignoreVary: true });
}

async function handleNavigation(request, pathname) {
  // Cache first, so the HTML always matches the cached scripts it refers to.
  const known = [pathname, `${pathname}.html`, `${pathname.replace(/\/$/, "")}/index.html`].find((path) =>
    PRECACHED.has(path),
  );
  const cache = await caches.open(CACHE);
  const key = pathname === `${BASE}/index.html` ? `${BASE}/` : known;
  const cached = key && (await cache.match(key, { ignoreVary: true }));
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch (error) {
    const shell = await cache.match(`${BASE}/`, { ignoreVary: true });
    if (shell) return shell;
    throw error;
  }
}

async function handleAsset(request, pathname) {
  return (await matchAsset(pathname)) ?? fetch(request);
}

/** Cache first: the "?v=" in the address changes whenever the pictures do. */
async function handleArt(request, pathname) {
  const cache = await caches.open(ART_CACHE).catch(() => undefined);
  const cached = await cache?.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (cache && response.ok) {
    const copy = response.clone();
    // Best effort: a full disk must not keep the picture from opening.
    await cache.delete(pathname, { ignoreSearch: true }).then(() => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === `${BASE}/sw.js`) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url.pathname));
    return;
  }
  if (url.pathname.startsWith(`${BASE}/art/`)) {
    event.respondWith(handleArt(request, url.pathname));
    return;
  }
  // Query strings are ignored only for files: "/?_rsc=..." is not the HTML page.
  const isFile = /\.[^/]+$/.test(url.pathname);
  if (isFile && (PRECACHED.has(url.pathname) || url.pathname.startsWith(`${BASE}/_next/static/`))) {
    event.respondWith(handleAsset(request, url.pathname));
  }
});
