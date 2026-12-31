/// <reference types="vite/client" />
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import swSource from '../../../public/sw.js?raw';
import { validatePairingInput } from '../connectivity/transportRegistry';
import { AppStoreProvider } from '../persistence/appStore';
import {
  MAX_BACKUP_BYTES,
  parseBackupJsonText,
  validateBackupPayload,
} from '../persistence/backupService';
import {
  readEffectConfigsMirror,
  readRoutinesMirror,
} from '../persistence/localStorageAdapter';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../persistence/storageKeys';
import { HomeView } from '../../features/home/HomeView';
import { RoutinesView } from '../../features/routines/RoutinesView';
import { EffectDetailSheet } from '../../ui/components/EffectDetailSheet';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number): string | null {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
  };
}

describe('Challenger Regression — Bug 1: Service Worker Vary: Origin offline cache miss', () => {
  it('serves precached ./assets/* Vite bundles offline even when server sent Vary: Origin and request carries Origin', async () => {
    const listeners = new Map<string, (event: unknown) => void>();

    interface StoredEntry {
      url: string;
      originHeader: string | null;
      varyHeader: string | null;
      status: number;
      body: string;
    }

    const store = new Map<string, StoredEntry>();

    const makeResponseObj = (entry: StoredEntry) => ({
      ok: entry.status >= 200 && entry.status < 300,
      status: entry.status,
      type: 'basic',
      headers: {
        get: (h: string) =>
          h.toLowerCase() === 'vary' ? entry.varyHeader : null,
      },
      clone() {
        return makeResponseObj(entry);
      },
      async text() {
        return entry.body;
      },
    });

    const mockCache = {
      async put(reqOrUrl: string | { url: string; headers?: { get: (k: string) => string | null } }, resp: ReturnType<typeof makeResponseObj>) {
        const url = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        const originHeader =
          typeof reqOrUrl === 'string'
            ? null
            : reqOrUrl.headers?.get('origin') ?? null;
        const body = await resp.text();
        store.set(url, {
          url,
          originHeader,
          varyHeader: resp.headers.get('vary'),
          status: resp.status,
          body,
        });
      },
      async addAll(urls: string[]) {
        for (const u of urls) {
          const resp = await mockFetch(u);
          await mockCache.put(u, resp);
        }
      },
      async match(
        reqOrUrl:
          | string
          | { url: string; headers?: { get: (k: string) => string | null } },
        options?: { ignoreVary?: boolean },
      ) {
        const url = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        const entry = store.get(url);
        if (!entry) {
          return undefined;
        }
        // Emulate Fetch/Cache API Vary: Origin header check when ignoreVary is not enabled
        if (
          typeof reqOrUrl !== 'string' &&
          !options?.ignoreVary &&
          entry.varyHeader &&
          entry.varyHeader.toLowerCase().includes('origin')
        ) {
          const reqOrigin = reqOrUrl.headers?.get('origin') ?? null;
          if (reqOrigin !== entry.originHeader) {
            return undefined;
          }
        }
        return makeResponseObj(entry);
      },
    };

    const mockCaches = {
      async open() {
        return mockCache;
      },
      async keys() {
        return ['apex-shell-v1'];
      },
      async delete() {
        return true;
      },
    };

    let offline = false;
    const mockFetch = async (urlOrReq: string | { url: string }) => {
      if (offline) {
        throw new TypeError('Failed to fetch (offline)');
      }
      const url = typeof urlOrReq === 'string' ? urlOrReq : urlOrReq.url;
      if (url.endsWith('/') || url.endsWith('/index.html')) {
        return makeResponseObj({
          url,
          originHeader: null,
          varyHeader: 'Origin',
          status: 200,
          body: '<script type="module" crossorigin src="./assets/index-CUuJnraQ.js"></script><link rel="stylesheet" crossorigin href="./assets/index-BihGsPkz.css">',
        });
      }
      return makeResponseObj({
        url,
        originHeader: null,
        varyHeader: 'Origin',
        status: 200,
        body: '/* asset */',
      });
    };

    const mockSelf = {
      location: { origin: 'http://localhost:4174' },
      registration: { scope: 'http://localhost:4174/' },
      clients: { claim: async () => undefined },
      skipWaiting: async () => undefined,
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners.set(type, fn);
      },
    };

    class MockResponse {
      public readonly status: number;
      public readonly statusText: string;
      public readonly bodyText: string;
      public constructor(
        body = '',
        init: { status?: number; statusText?: string } = {},
      ) {
        this.bodyText = body;
        this.status = init.status ?? 200;
        this.statusText = init.statusText ?? 'OK';
      }
    }

    const runner = new Function(
      'self',
      'caches',
      'fetch',
      'Response',
      swSource,
    ) as (
      selfArg: unknown,
      cachesArg: unknown,
      fetchArg: unknown,
      responseArg: unknown,
    ) => void;

    runner(mockSelf, mockCaches, mockFetch, MockResponse);

    // Run SW install
    const installHandler = listeners.get('install');
    expect(installHandler).toBeDefined();
    let installPromise: Promise<unknown> = Promise.resolve();
    installHandler?.({
      waitUntil: (p: Promise<unknown>) => {
        installPromise = p;
      },
    });
    await installPromise;

    // Switch offline and simulate browser requesting <script type="module" crossorigin>
    offline = true;
    const fetchHandler = listeners.get('fetch');
    expect(fetchHandler).toBeDefined();

    let respondedWith: Promise<{ status: number }> = Promise.resolve({
      status: 500,
    });
    fetchHandler?.({
      request: {
        method: 'GET',
        url: 'http://localhost:4174/assets/index-CUuJnraQ.js',
        mode: 'cors',
        destination: 'script',
        headers: {
          get: (h: string) =>
            h.toLowerCase() === 'origin' ? 'http://localhost:4174' : null,
        },
      },
      respondWith: (p: Promise<{ status: number }>) => {
        respondedWith = p;
      },
    });

    const assetResponse = await respondedWith;
    expect(assetResponse.status).toBe(200);
  });
});

describe('Challenger Regression — Bug 2: Corrupted localStorage routine & effectConfig shapes', () => {
  it('sanitizes malformed routine elements and step entries in readRoutinesMirror', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      STORAGE_KEYS.ROUTINES,
      JSON.stringify([
        null,
        { id: 'broken-missing-steps', name: 'Broken' },
        {
          id: 'broken-step-null',
          name: 'Has Null Step',
          venue: 'Close-Up',
          targetMinutes: 10,
          notes: '',
          updatedAt: 1,
          steps: [null],
        },
      ]),
    );

    const routines = readRoutinesMirror(storage);
    for (const r of routines) {
      expect(r).not.toBeNull();
      expect(typeof r.id).toBe('string');
      expect(typeof r.name).toBe('string');
      expect(Array.isArray(r.steps)).toBe(true);
      for (const s of r.steps) {
        expect(s).not.toBeNull();
        expect(typeof s.effectId).toBe('string');
      }
    }
  });

  it('sanitizes malformed effectConfig entries in readEffectConfigsMirror', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      STORAGE_KEYS.EFFECT_CONFIGS,
      JSON.stringify({
        'cipher-calc': {
          effectId: 'cipher-calc',
          values: 'not-an-object',
          performerCueNote: '',
          updatedAt: 1,
        },
        'phantom-notes': 'primitive-string',
      }),
    );

    const configs = readEffectConfigsMirror(storage);
    for (const entry of Object.values(configs)) {
      expect(typeof entry).toBe('object');
      expect(entry).not.toBeNull();
      expect(typeof entry.values).toBe('object');
      expect(entry.values).not.toBeNull();
      expect(Array.isArray(entry.values)).toBe(false);
    }
  });

  it('renders HomeView, RoutinesView, and EffectDetailSheet safely when localStorage has corrupted element types', async () => {
    const prevActEnv = (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    const storage = createMemoryStorage();
    storage.setItem(
      STORAGE_KEYS.ROUTINES,
      JSON.stringify([null, { id: 'r1', name: 'Broken' }]),
    );
    storage.setItem(
      STORAGE_KEYS.EFFECT_CONFIGS,
      JSON.stringify({
        'cipher-calc': {
          effectId: 'cipher-calc',
          values: 'bad',
          performerCueNote: '',
          updatedAt: 1,
        },
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: null, storage },
            children: React.createElement(
              React.Fragment,
              null,
              React.createElement(HomeView, {
                onNavigate: () => undefined,
                onOpenEffect: () => undefined,
              }),
              React.createElement(RoutinesView, {
                navigationIntent: null,
                onOpenEffect: () => undefined,
              }),
              React.createElement(EffectDetailSheet, {
                effectId: 'cipher-calc',
                onClose: () => undefined,
                onNavigate: () => undefined,
              }),
            ),
          }),
        );
      });

      expect(container.textContent).toContain('MY PERFORMANCE TOOLS');
      expect(container.textContent).toContain('Cipher Calc');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });
});

describe('Challenger Regression — Bug 3: EffectDetailSheet wipes feedbackNotice after Save Config', () => {
  it('keeps "Configuration saved locally." and "Defaults restored." visible after saving/resetting config', async () => {
    const prevActEnv = (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    const storage = createMemoryStorage();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: null, storage },
            children: React.createElement(EffectDetailSheet, {
              effectId: 'cipher-calc',
              onClose: () => undefined,
              onNavigate: () => undefined,
            }),
          }),
        );
      });

      const form = container.querySelector('form');
      expect(form).not.toBeNull();

      await act(async () => {
        form?.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      });

      expect(container.textContent).toContain('Configuration saved locally.');

      const resetBtn = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.includes('Reset Defaults'),
      );
      expect(resetBtn).toBeDefined();

      await act(async () => {
        resetBtn?.click();
      });

      expect(container.textContent).toContain('Defaults restored.');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });
});

describe('Challenger Security & Boundary Probes (Regression Lock)', () => {
  it('enforces UTF-8 byte length (>1MB multi-byte) and exact routine/cue boundary lengths', () => {
    // 600,000 two-byte UTF-8 chars = 1,200,000 bytes > MAX_BACKUP_BYTES (1,048,576)
    const multiByteOversized = `{"app":"apex","pad":"${'é'.repeat(600_000)}"}`;
    expect(multiByteOversized.length).toBeLessThan(MAX_BACKUP_BYTES);
    expect(parseBackupJsonText(multiByteOversized).ok).toBe(false);

    const validBase = {
      app: 'apex',
      schemaVersion: 1,
      exportedAt: '2026-12-29T21:00:00.000Z',
      settings: { ...DEFAULT_SETTINGS },
      favourites: [],
      quickLaunchIds: [],
      recentActivity: [],
      routines: [
        {
          id: 'rtn-boundary',
          name: 'A'.repeat(80),
          venue: 'Stage',
          targetMinutes: 240,
          notes: 'B'.repeat(1000),
          updatedAt: 1,
          steps: [
            {
              id: 's1',
              effectId: 'cipher-calc',
              cueNote: 'C'.repeat(240),
            },
          ],
        },
      ],
      effectConfigs: {},
    };
    expect(validateBackupPayload(validBase).ok).toBe(true);

    // 81-char name, 1001-char notes, 241-char cueNote, 241 targetMinutes must reject
    expect(
      validateBackupPayload({
        ...validBase,
        routines: [{ ...validBase.routines[0], name: 'A'.repeat(81) }],
      }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({
        ...validBase,
        routines: [{ ...validBase.routines[0], notes: 'B'.repeat(1001) }],
      }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({
        ...validBase,
        routines: [
          {
            ...validBase.routines[0],
            steps: [
              { id: 's1', effectId: 'cipher-calc', cueNote: 'C'.repeat(241) },
            ],
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({
        ...validBase,
        routines: [{ ...validBase.routines[0], targetMinutes: 241 }],
      }).ok,
    ).toBe(false);
  });

  it('rejects XSS payloads and non-allowlisted URI schemes in validatePairingInput', () => {
    expect(validatePairingInput('<script>alert(1)</script>').valid).toBe(false);
    expect(
      validatePairingInput('apex://pair?room=<img src=x onerror=alert(1)>').valid,
    ).toBe(false);
    expect(validatePairingInput('data:text/html,<script>alert(1)</script>').valid).toBe(
      false,
    );
    expect(validatePairingInput('javascript:alert(document.cookie)').valid).toBe(
      false,
    );
    expect(validatePairingInput('A'.repeat(256)).valid).toBe(false);
    expect(validatePairingInput('A'.repeat(257)).valid).toBe(false);
  });
});
