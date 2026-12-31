const CACHE_NAME = 'apex-shell-v1';

function resolveScopeUrl(relativePath) {
  return new URL(relativePath, self.registration.scope).href;
}

function getCoreShellUrls() {
  return [
    resolveScopeUrl('./'),
    resolveScopeUrl('./index.html'),
    resolveScopeUrl('./manifest.webmanifest'),
    resolveScopeUrl('./icons/apple-touch-icon.png'),
    resolveScopeUrl('./icons/icon-192.png'),
    resolveScopeUrl('./icons/icon-512.png'),
    resolveScopeUrl('./icons/icon-512-maskable.png'),
  ];
}

function extractAssetUrlsFromHtml(htmlText, baseHref) {
  const urls = new Set();
  const tagRegex = /<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match = tagRegex.exec(htmlText);

  while (match !== null) {
    const rawRef = match[1];
    if (rawRef && !rawRef.startsWith('data:') && !rawRef.startsWith('blob:')) {
      try {
        const resolved = new URL(rawRef, baseHref);
        if (
          resolved.origin === self.location.origin &&
          (resolved.pathname.includes('/assets/') ||
            rawRef.startsWith('./assets/') ||
            rawRef.startsWith('assets/'))
        ) {
          urls.add(resolved.href);
        }
      } catch {
        // Ignore malformed asset URLs in HTML
      }
    }
    match = tagRegex.exec(htmlText);
  }

  return Array.from(urls);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urlsToCache = new Set(getCoreShellUrls());
      const indexUrl = resolveScopeUrl('./index.html');

      try {
        const indexResponse = await fetch(indexUrl, { cache: 'no-cache' });
        if (indexResponse.ok) {
          const htmlText = await indexResponse.clone().text();
          await cache.put(indexUrl, indexResponse.clone());
          await cache.put(resolveScopeUrl('./'), indexResponse);
          const discoveredAssets = extractAssetUrlsFromHtml(htmlText, self.registration.scope);
          for (const assetUrl of discoveredAssets) {
            urlsToCache.add(assetUrl);
          }
        }
      } catch {
        // Fall back to standard addAll below if direct index fetch fails
      }

      await cache.addAll(Array.from(urlsToCache));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('apex-shell-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') {
    return;
  }

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
    const validUrls = [];
    for (const rawUrl of data.urls) {
      if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
        continue;
      }
      try {
        const parsed = new URL(rawUrl, self.registration.scope);
        if (
          parsed.origin === self.location.origin &&
          (parsed.protocol === 'http:' || parsed.protocol === 'https:')
        ) {
          validUrls.push(parsed.href);
        }
      } catch {
        // Ignore invalid URL entries
      }
    }

    if (validUrls.length === 0) {
      return;
    }

    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        await Promise.all(
          validUrls.map(async (url) => {
            const existing = await cache.match(url, { ignoreVary: true });
            if (!existing) {
              try {
                const response = await fetch(url);
                if (response.ok && response.type === 'basic') {
                  await cache.put(url, response);
                }
              } catch {
                // Ignore transient fetch errors when caching supplemental URLs
              }
            }
          }),
        );
      })(),
    );
  }
});

function isStaticAssetRequest(request, url) {
  if (url.pathname.includes('/assets/')) {
    return true;
  }
  const dest = request.destination;
  if (
    dest === 'script' ||
    dest === 'style' ||
    dest === 'image' ||
    dest === 'manifest' ||
    dest === 'font'
  ) {
    return true;
  }
  return /\.(?:js|mjs|css|png|svg|ico|webp|webmanifest|woff2?)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok) {
            await cache.put(resolveScopeUrl('./index.html'), networkResponse.clone());
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return (
            (await cache.match(request, { ignoreVary: true })) ||
            (await cache.match(resolveScopeUrl('./index.html'), { ignoreVary: true })) ||
            (await cache.match(resolveScopeUrl('./'), { ignoreVary: true })) ||
            new Response('Offline', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }

  if (isStaticAssetRequest(request, url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request, { ignoreVary: true });
        if (cached) {
          return cached;
        }

        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok && networkResponse.type === 'basic') {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return new Response('', {
            status: 504,
            statusText: 'Offline Asset Unavailable',
          });
        }
      })(),
    );
  }
});
