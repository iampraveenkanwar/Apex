function collectSameOriginRuntimeUrls(): string[] {
  if (typeof window === 'undefined' || typeof performance === 'undefined') {
    return [];
  }

  const origin = window.location.origin;
  const urls = new Set<string>([window.location.href]);

  if (typeof performance.getEntriesByType === 'function') {
    const resources = performance.getEntriesByType('resource');
    for (const entry of resources) {
      if (entry.name && entry.name.startsWith(origin)) {
        urls.add(entry.name);
      }
    }
  }

  return Array.from(urls);
}

function postRuntimeUrlsToWorker(worker: ServiceWorker | null): void {
  if (!worker) {
    return;
  }
  const urls = collectSameOriginRuntimeUrls();
  if (urls.length > 0) {
    worker.postMessage({
      type: 'CACHE_URLS',
      urls,
    });
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    });

    if (registration.active) {
      postRuntimeUrlsToWorker(registration.active);
    }

    const trackInstallingWorker = (worker: ServiceWorker | null): void => {
      if (!worker) {
        return;
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') {
          postRuntimeUrlsToWorker(worker);
        }
      });
    };

    trackInstallingWorker(registration.installing);
    trackInstallingWorker(registration.waiting);

    registration.addEventListener('updatefound', () => {
      trackInstallingWorker(registration.installing);
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      postRuntimeUrlsToWorker(navigator.serviceWorker.controller);
    });

    return registration;
  } catch {
    return null;
  }
}
