import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { AppStoreProvider, useAppStore } from '../persistence/appStore';
import type { AppStoreContextValue } from '../persistence/appStore';
import {
  MAX_BACKUP_BYTES,
  clearScope,
  exportBackup,
  parseBackupJsonText,
  readAndParseBackupFile,
  restoreBackup,
  validateBackupPayload,
} from '../persistence/backupService';
import {
  clearIndexedDbScope,
  deleteEffectConfigFromIndexedDb,
  deleteRoutineFromIndexedDb,
  ensureSchemaVersionMeta,
  isIndexedDbAvailable,
  readIndexedDbSnapshot,
  replaceEffectConfigsInIndexedDb,
  replaceRoutinesInIndexedDb,
  saveEffectConfigToIndexedDb,
  saveRoutineToIndexedDb,
  writeQuickStateToIndexedDb,
} from '../persistence/indexedDbAdapter';
import {
  clearStorageScope,
  normalizeSettings,
  readEffectConfigsMirror,
  readQuickStateFromStorage,
  readRoutinesMirror,
  readSettingsFromStorage,
  writeEffectConfigsMirror,
  writeQuickStateToStorage,
  writeRoutinesMirror,
  writeSettingsToStorage,
} from '../persistence/localStorageAdapter';
import {
  DEFAULT_QUICK_LAUNCH_IDS,
  DEFAULT_SETTINGS,
  IDB_CONFIG,
  STORAGE_KEYS,
} from '../persistence/storageKeys';
import type {
  ApexBackupPayload,
  QuickState,
  RoutineRecord,
  SavedEffectConfig,
} from '../persistence/types';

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

interface MockStoreSchema {
  keyPath: string;
  records: Map<string, unknown>;
}

function cloneRecord<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMemoryIdbFactory(): IDBFactory {
  const databases = new Map<
    string,
    { version: number; stores: Map<string, MockStoreSchema> }
  >();

  return {
    open(name: string, version = 1): IDBOpenDBRequest {
      let existing = databases.get(name);
      const needsUpgrade = !existing || existing.version < version;
      if (!existing) {
        existing = { version: 0, stores: new Map() };
        databases.set(name, existing);
      }
      const dbState = existing;

      const makeStoreNamesList = (): DOMStringList => {
        const names = Array.from(dbState.stores.keys());
        return {
          length: names.length,
          contains(storeName: string): boolean {
            return dbState.stores.has(storeName);
          },
          item(index: number): string | null {
            return names[index] ?? null;
          },
          [Symbol.iterator](): IterableIterator<string> {
            return names[Symbol.iterator]();
          },
        } as unknown as DOMStringList;
      };

      const dbInstance = {
        name,
        get version(): number {
          return dbState.version;
        },
        get objectStoreNames(): DOMStringList {
          return makeStoreNamesList();
        },
        createObjectStore(
          storeName: string,
          options?: IDBObjectStoreParameters,
        ): IDBObjectStore {
          const keyPath =
            typeof options?.keyPath === 'string' ? options.keyPath : 'id';
          if (!dbState.stores.has(storeName)) {
            dbState.stores.set(storeName, {
              keyPath,
              records: new Map<string, unknown>(),
            });
          }
          return {} as IDBObjectStore;
        },
        transaction(
          _storeNames: string | string[],
          _mode?: IDBTransactionMode,
        ): IDBTransaction {
          let pending = 0;
          let completed = false;

          const tx: {
            oncomplete: ((ev: Event) => void) | null;
            onerror: ((ev: Event) => void) | null;
            onabort: ((ev: Event) => void) | null;
            error: DOMException | null;
            objectStore: (storeName: string) => IDBObjectStore;
          } = {
            oncomplete: null,
            onerror: null,
            onabort: null,
            error: null,
            objectStore(storeName: string): IDBObjectStore {
              const store = dbState.stores.get(storeName);
              if (!store) {
                throw new Error(`Missing object store "${storeName}"`);
              }

              const scheduleOp = <T>(exec: () => T): IDBRequest<T> => {
                pending += 1;
                const req: {
                  result: T | undefined;
                  error: DOMException | null;
                  onsuccess: ((ev: Event) => void) | null;
                  onerror: ((ev: Event) => void) | null;
                } = {
                  result: undefined,
                  error: null,
                  onsuccess: null,
                  onerror: null,
                };

                const result = exec();
                req.result = result;

                queueMicrotask(() => {
                  pending -= 1;
                  req.onsuccess?.(new Event('success'));
                  if (pending === 0 && !completed) {
                    setTimeout(() => {
                      if (pending === 0 && !completed) {
                        completed = true;
                        tx.oncomplete?.(new Event('complete'));
                      }
                    }, 0);
                  }
                });

                return req as unknown as IDBRequest<T>;
              };

              return {
                put(value: unknown): IDBRequest<IDBValidKey> {
                  return scheduleOp<IDBValidKey>(() => {
                    const rec = cloneRecord(value) as Record<string, unknown>;
                    const key = String(rec[store.keyPath]);
                    store.records.set(key, rec);
                    return key;
                  });
                },
                getAll(): IDBRequest<unknown[]> {
                  return scheduleOp(() =>
                    Array.from(store.records.values()).map((v) => cloneRecord(v)),
                  );
                },
                delete(key: IDBValidKey): IDBRequest<undefined> {
                  return scheduleOp(() => {
                    store.records.delete(String(key));
                    return undefined;
                  });
                },
                clear(): IDBRequest<undefined> {
                  return scheduleOp(() => {
                    store.records.clear();
                    return undefined;
                  });
                },
              } as unknown as IDBObjectStore;
            },
          };

          setTimeout(() => {
            if (pending === 0 && !completed) {
              completed = true;
              tx.oncomplete?.(new Event('complete'));
            }
          }, 0);

          return tx as unknown as IDBTransaction;
        },
        close(): void {
          // No-op for in-memory mock
        },
      } as unknown as IDBDatabase;

      const openReq: {
        result: IDBDatabase;
        error: DOMException | null;
        onupgradeneeded: ((ev: IDBVersionChangeEvent) => void) | null;
        onsuccess: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
        onblocked: ((ev: Event) => void) | null;
      } = {
        result: dbInstance,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        if (needsUpgrade) {
          dbState.version = version;
          openReq.onupgradeneeded?.(new Event('upgradeneeded') as IDBVersionChangeEvent);
        }
        openReq.onsuccess?.(new Event('success'));
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

function makeSampleRoutine(id = 'rtn-1'): RoutineRecord {
  return {
    id,
    name: 'Midnight Mentalism',
    venue: 'Parlour',
    targetMinutes: 15,
    notes: 'Keep pace deliberate.',
    updatedAt: 1_700_000_000_000,
    steps: [
      { id: 'step-1', effectId: 'cipher-calc', cueNote: 'Open with 1089.' },
      { id: 'step-2', effectId: 'lexicon-force', cueNote: 'Force KYOTO.' },
    ],
  };
}

function makeSampleConfig(effectId = 'cipher-calc'): SavedEffectConfig {
  return {
    effectId,
    values: { targetNumber: 2048, armTrigger: 'hold-percent', lockDecimals: false },
    performerCueNote: 'Reset before table 2.',
    updatedAt: 1_700_000_005_000,
  };
}

describe('LocalStorage Persistence Adapter', () => {
  it('reads, writes, and normalizes settings, quickState, routines, and effectConfigs', () => {
    const storage = createMemoryStorage();

    expect(readSettingsFromStorage(storage)).toEqual(DEFAULT_SETTINGS);
    expect(readQuickStateFromStorage(storage)).toBeNull();
    expect(readRoutinesMirror(storage)).toEqual([]);
    expect(readEffectConfigsMirror(storage)).toEqual({});

    const customSettings = normalizeSettings({
      accent: 'violet',
      dimness: 'ultra-dim',
      surfaceStyle: 'solid',
      hapticEnabled: false,
      soundEnabled: true,
      defaultPerformanceMode: 'Stage',
      defaultExploreClassification: 'local',
      defaultRole: 'receiver',
      receiverKeepDimmed: false,
      preferredTransport: 'websocket',
      autoReconnect: true,
    });
    writeSettingsToStorage(customSettings, storage);
    expect(readSettingsFromStorage(storage)).toEqual(customSettings);

    expect(normalizeSettings({ accent: 'neon', dimness: 'broken' })).toEqual(
      DEFAULT_SETTINGS,
    );

    const quickState: QuickState = {
      initialized: true,
      favourites: ['cipher-calc', 'cipher-calc', ' ', 'phantom-notes'],
      quickLaunchIds: ['lexicon-force'],
      recentActivity: [
        {
          id: 'act-1',
          effectId: 'cipher-calc',
          action: 'Configured',
          timestamp: 1000,
        },
        {
          id: 'act-2',
          effectId: 'phantom-notes',
          action: 'Prepped',
          timestamp: 2000,
        },
      ],
    };
    writeQuickStateToStorage(quickState, storage);
    const readQuick = readQuickStateFromStorage(storage);
    expect(readQuick).toEqual({
      initialized: true,
      favourites: ['cipher-calc', 'phantom-notes'],
      quickLaunchIds: ['lexicon-force'],
      recentActivity: [
        {
          id: 'act-2',
          effectId: 'phantom-notes',
          action: 'Prepped',
          timestamp: 2000,
        },
        {
          id: 'act-1',
          effectId: 'cipher-calc',
          action: 'Configured',
          timestamp: 1000,
        },
      ],
    });

    const routines = [makeSampleRoutine()];
    writeRoutinesMirror(routines, storage);
    expect(readRoutinesMirror(storage)).toEqual(routines);

    const configs = { 'cipher-calc': makeSampleConfig() };
    writeEffectConfigsMirror(configs, storage);
    expect(readEffectConfigsMirror(storage)).toEqual(configs);
  });

  it('survives corrupted JSON and strips prototype-pollution keys gracefully', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEYS.SETTINGS, '{corrupted json');
    storage.setItem(STORAGE_KEYS.QUICK_STATE, 'not-json');
    storage.setItem(STORAGE_KEYS.ROUTINES, '{"not":"an-array"}');
    storage.setItem(STORAGE_KEYS.EFFECT_CONFIGS, '[1,2,3]');

    expect(readSettingsFromStorage(storage)).toEqual(DEFAULT_SETTINGS);
    expect(readQuickStateFromStorage(storage)).toBeNull();
    expect(readRoutinesMirror(storage)).toEqual([]);
    expect(readEffectConfigsMirror(storage)).toEqual({});

    storage.setItem(
      STORAGE_KEYS.SETTINGS,
      '{"accent":"violet","__proto__":{"polluted":true},"constructor":{"x":1}}',
    );
    const settings = readSettingsFromStorage(storage);
    expect(settings.accent).toBe('violet');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('clears individual scopes and preserves initialized: true on clear all', () => {
    const storage = createMemoryStorage();
    writeSettingsToStorage({ ...DEFAULT_SETTINGS, accent: 'violet' }, storage);
    writeQuickStateToStorage(
      {
        initialized: true,
        favourites: ['cipher-calc'],
        quickLaunchIds: ['phantom-notes'],
        recentActivity: [
          {
            id: 'act-1',
            effectId: 'cipher-calc',
            action: 'Inspected',
            timestamp: 1234,
          },
        ],
      },
      storage,
    );
    writeRoutinesMirror([makeSampleRoutine()], storage);
    writeEffectConfigsMirror({ 'cipher-calc': makeSampleConfig() }, storage);

    clearStorageScope('recents', storage);
    expect(readQuickStateFromStorage(storage)?.recentActivity).toEqual([]);
    expect(readQuickStateFromStorage(storage)?.favourites).toEqual(['cipher-calc']);

    clearStorageScope('configs', storage);
    expect(readEffectConfigsMirror(storage)).toEqual({});

    clearStorageScope('routines', storage);
    expect(readRoutinesMirror(storage)).toEqual([]);

    clearStorageScope('all', storage);
    expect(readSettingsFromStorage(storage)).toEqual(DEFAULT_SETTINGS);
    expect(readQuickStateFromStorage(storage)).toEqual({
      initialized: true,
      favourites: [],
      quickLaunchIds: [],
      recentActivity: [],
    });
  });
});

describe('IndexedDB Persistence Adapter', () => {
  it('handles unavailable IndexedDB gracefully without throwing', async () => {
    expect(isIndexedDbAvailable(null)).toBe(false);
    expect(await readIndexedDbSnapshot(null)).toBeNull();
    await expect(ensureSchemaVersionMeta(null)).resolves.toBeUndefined();
    await expect(
      saveRoutineToIndexedDb(makeSampleRoutine(), null),
    ).resolves.toBeUndefined();
    await expect(
      deleteRoutineFromIndexedDb('rtn-1', null),
    ).resolves.toBeUndefined();
    await expect(
      replaceRoutinesInIndexedDb([], null),
    ).resolves.toBeUndefined();
    await expect(
      saveEffectConfigToIndexedDb(makeSampleConfig(), null),
    ).resolves.toBeUndefined();
    await expect(
      deleteEffectConfigFromIndexedDb('cipher-calc', null),
    ).resolves.toBeUndefined();
    await expect(
      replaceEffectConfigsInIndexedDb({}, null),
    ).resolves.toBeUndefined();
    await expect(clearIndexedDbScope('all', undefined, null)).resolves.toBeUndefined();
  });

  it('performs full read/write/delete/replace/clear against deterministic IDBFactory mock', async () => {
    const idb = createMemoryIdbFactory();
    expect(isIndexedDbAvailable(idb)).toBe(true);

    await ensureSchemaVersionMeta(idb);

    const quick: QuickState = {
      initialized: true,
      favourites: ['cipher-calc'],
      quickLaunchIds: ['phantom-notes'],
      recentActivity: [
        {
          id: 'act-1',
          effectId: 'cipher-calc',
          action: 'Configured',
          timestamp: 5000,
        },
      ],
    };
    await writeQuickStateToIndexedDb(quick, idb);

    const r1 = makeSampleRoutine('rtn-1');
    const r2 = { ...makeSampleRoutine('rtn-2'), updatedAt: 1_700_000_009_000 };
    await saveRoutineToIndexedDb(r1, idb);
    await saveRoutineToIndexedDb(r2, idb);

    const c1 = makeSampleConfig('cipher-calc');
    const c2 = makeSampleConfig('phantom-notes');
    await saveEffectConfigToIndexedDb(c1, idb);
    await saveEffectConfigToIndexedDb(c2, idb);

    let snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.initialized).toBe(true);
    expect(snapshot?.quickState).toEqual(quick);
    expect(snapshot?.routines.map((r) => r.id)).toEqual(['rtn-2', 'rtn-1']);
    expect(Object.keys(snapshot?.effectConfigs ?? {}).sort()).toEqual([
      'cipher-calc',
      'phantom-notes',
    ]);

    await deleteRoutineFromIndexedDb('rtn-1', idb);
    await deleteEffectConfigFromIndexedDb('phantom-notes', idb);
    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.routines.map((r) => r.id)).toEqual(['rtn-2']);
    expect(Object.keys(snapshot?.effectConfigs ?? {})).toEqual(['cipher-calc']);

    await replaceRoutinesInIndexedDb([r1], idb);
    await replaceEffectConfigsInIndexedDb({ 'phantom-notes': c2 }, idb);
    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.routines.map((r) => r.id)).toEqual(['rtn-1']);
    expect(Object.keys(snapshot?.effectConfigs ?? {})).toEqual(['phantom-notes']);

    await clearIndexedDbScope('recents', quick, idb);
    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.recentActivity).toEqual([]);
    expect(snapshot?.quickState?.recentActivity).toEqual([]);

    await clearIndexedDbScope('configs', undefined, idb);
    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.effectConfigs).toEqual({});

    await clearIndexedDbScope('routines', undefined, idb);
    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.routines).toEqual([]);

    await writeQuickStateToIndexedDb(quick, idb);
    await saveRoutineToIndexedDb(r1, idb);
    await saveEffectConfigToIndexedDb(c1, idb);
    await clearIndexedDbScope('all', undefined, idb);

    snapshot = await readIndexedDbSnapshot(idb);
    expect(snapshot?.initialized).toBe(true);
    expect(snapshot?.routines).toEqual([]);
    expect(snapshot?.effectConfigs).toEqual({});
    expect(snapshot?.recentActivity).toEqual([]);
    expect(snapshot?.quickState).toEqual({
      initialized: true,
      favourites: [],
      quickLaunchIds: [],
      recentActivity: [],
    });

    // Verify schemaVersion meta key is retained
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = idb.open(IDB_CONFIG.DB_NAME, IDB_CONFIG.DB_VERSION);
      req.onsuccess = () => resolve(req.result);
    });
    const metaRows = await new Promise<Array<{ key: string; value: unknown }>>(
      (resolve) => {
        const tx = db.transaction(IDB_CONFIG.STORES.META, 'readonly');
        const req = tx.objectStore(IDB_CONFIG.STORES.META).getAll();
        req.onsuccess = () =>
          resolve(req.result as Array<{ key: string; value: unknown }>);
      },
    );
    db.close();
    const metaMap = new Map(metaRows.map((row) => [row.key, row.value]));
    expect(metaMap.get(IDB_CONFIG.META_KEYS.SCHEMA_VERSION)).toBe(1);
    expect(metaMap.get(IDB_CONFIG.META_KEYS.INITIALIZED)).toBe(true);
  });
});

describe('Backup Service — Export, Validation, Restore & Clear', () => {
  function createValidPayload(): ApexBackupPayload {
    return {
      app: 'apex',
      schemaVersion: 1,
      exportedAt: '2026-12-29T21:00:00.000Z',
      settings: { ...DEFAULT_SETTINGS, accent: 'violet', soundEnabled: true },
      favourites: ['cipher-calc', 'lexicon-force'],
      quickLaunchIds: ['stage-cue-rehearsal-timer'],
      recentActivity: [
        {
          id: 'act-9',
          effectId: 'cipher-calc',
          action: 'Prepped',
          timestamp: 1_700_000_001_000,
        },
      ],
      routines: [makeSampleRoutine('rtn-export')],
      effectConfigs: { 'cipher-calc': makeSampleConfig('cipher-calc') },
    };
  }

  it('rejects backups exceeding MAX_BACKUP_BYTES before JSON.parse', async () => {
    const oversizedInvalidJson = '{' + 'x'.repeat(MAX_BACKUP_BYTES + 10);
    const parsed = parseBackupJsonText(oversizedInvalidJson);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error).toContain(String(MAX_BACKUP_BYTES));
    }

    let textCalled = false;
    const oversizedFile = {
      size: MAX_BACKUP_BYTES + 1,
      text: async () => {
        textCalled = true;
        return '{}';
      },
    };
    const fileRes = await readAndParseBackupFile(oversizedFile);
    expect(fileRes.ok).toBe(false);
    expect(textCalled).toBe(false);
  });

  it('rejects prototype-pollution keys (__proto__, constructor, prototype)', () => {
    const protoText = '{"app":"apex","__proto__":{"admin":true}}';
    expect(parseBackupJsonText(protoText).ok).toBe(false);

    const constructorText = '{"app":"apex","constructor":{"x":1}}';
    expect(parseBackupJsonText(constructorText).ok).toBe(false);

    const prototypeText = '{"app":"apex","prototype":{"x":1}}';
    expect(parseBackupJsonText(prototypeText).ok).toBe(false);

    const objWithProto = JSON.parse('{"app":"apex","nested":{"prototype":{}}}');
    const validationRes = validateBackupPayload(objWithProto);
    expect(validationRes.ok).toBe(false);
    if (!validationRes.ok) {
      expect(validationRes.error).toMatch(/prototype/i);
    }
  });

  it('rejects malformed favourites, routines, steps, and effectConfigs', () => {
    const base = createValidPayload();

    expect(
      validateBackupPayload({ ...base, app: 'other' }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({ ...base, schemaVersion: 99 }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({ ...base, favourites: [123] }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({
        ...base,
        favourites: ['   '],
      }).ok,
    ).toBe(false);

    // Malformed routine
    expect(
      validateBackupPayload({
        ...base,
        routines: [{ ...makeSampleRoutine(), venue: 'Stadium' }],
      }).ok,
    ).toBe(false);
    expect(
      validateBackupPayload({
        ...base,
        routines: [{ ...makeSampleRoutine(), targetMinutes: 999 }],
      }).ok,
    ).toBe(false);

    // Malformed routine step
    expect(
      validateBackupPayload({
        ...base,
        routines: [
          {
            ...makeSampleRoutine(),
            steps: [{ id: 's1', effectId: '', cueNote: 'ok' }],
          },
        ],
      }).ok,
    ).toBe(false);

    // Malformed effectConfigs (nested object inside values or mismatched key)
    expect(
      validateBackupPayload({
        ...base,
        effectConfigs: {
          'cipher-calc': {
            ...makeSampleConfig('cipher-calc'),
            effectId: 'wrong-id',
          },
        },
      }).ok,
    ).toBe(false);

    expect(
      validateBackupPayload({
        ...base,
        effectConfigs: {
          'cipher-calc': {
            ...makeSampleConfig('cipher-calc'),
            values: { nested: { bad: true } },
          },
        },
      }).ok,
    ).toBe(false);
  });

  it('round-trips exportBackup, restoreBackup, and clearScope across IDB + Storage', async () => {
    const idb = createMemoryIdbFactory();
    const storage = createMemoryStorage();
    const payload = createValidPayload();

    const restoreResult = await restoreBackup(JSON.stringify(payload), {
      idbFactory: idb,
      storage,
    });
    expect(restoreResult.ok).toBe(true);

    const exported = await exportBackup({ idbFactory: idb, storage });
    expect(exported.app).toBe('apex');
    expect(exported.schemaVersion).toBe(1);
    expect(exported.settings).toEqual(payload.settings);
    expect(exported.favourites).toEqual(payload.favourites);
    expect(exported.quickLaunchIds).toEqual(payload.quickLaunchIds);
    expect(exported.recentActivity).toEqual(payload.recentActivity);
    expect(exported.routines).toEqual(payload.routines);
    expect(exported.effectConfigs).toEqual(payload.effectConfigs);

    // Verify storage fallback export works when IDB is unavailable
    const fallbackExport = await exportBackup({ idbFactory: null, storage });
    expect(fallbackExport.routines).toEqual(payload.routines);
    expect(fallbackExport.effectConfigs).toEqual(payload.effectConfigs);

    // Scoped clears
    await clearScope('recents', { idbFactory: idb, storage });
    expect((await exportBackup({ idbFactory: idb, storage })).recentActivity).toEqual([]);

    await clearScope('configs', { idbFactory: idb, storage });
    expect((await exportBackup({ idbFactory: idb, storage })).effectConfigs).toEqual({});

    await clearScope('routines', { idbFactory: idb, storage });
    expect((await exportBackup({ idbFactory: idb, storage })).routines).toEqual([]);

    await clearScope('all', { idbFactory: idb, storage });
    const afterAll = await exportBackup({ idbFactory: idb, storage });
    expect(afterAll.settings).toEqual(DEFAULT_SETTINGS);
    expect(afterAll.favourites).toEqual([]);
    expect(afterAll.quickLaunchIds).toEqual([]);
    expect(afterAll.routines).toEqual([]);
    expect(afterAll.effectConfigs).toEqual({});
    expect(readQuickStateFromStorage(storage)?.initialized).toBe(true);
    expect((await readIndexedDbSnapshot(idb))?.initialized).toBe(true);
  });
});

describe('AppStoreProvider Integration — One-Time Seeding & Clear Invariant', () => {
  it('seeds defaults only on first install and never re-seeds after clearDataScope("all")', async () => {
    const prevActEnv = (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    const idb = createMemoryIdbFactory();
    const storage = createMemoryStorage();
    const storeRef: { current: AppStoreContextValue | null } = { current: null };

    function Probe(): React.ReactElement | null {
      storeRef.current = useAppStore();
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);

    const waitForHydration = async (): Promise<void> => {
      for (let i = 0; i < 20; i += 1) {
        if (storeRef.current?.hydrated) {
          return;
        }
        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });
      }
    };

    const mountAndWaitHydration = async (): Promise<void> => {
      const root = createRoot(container);
      await act(async () => {
        root.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: idb, storage },
            children: React.createElement(Probe),
          }),
        );
      });
      await waitForHydration();
      expect(storeRef.current?.hydrated).toBe(true);
      await act(async () => {
        root.unmount();
      });
    };

    try {
      const root1 = createRoot(container);
      await act(async () => {
        root1.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: idb, storage },
            children: React.createElement(Probe),
          }),
        );
      });
      await waitForHydration();

      expect(storeRef.current?.hydrated).toBe(true);
      expect(storeRef.current?.quickLaunchIds).toEqual(DEFAULT_QUICK_LAUNCH_IDS);

      await act(async () => {
        storeRef.current?.toggleFavourite('cipher-calc');
        storeRef.current?.saveEffectConfig(
          'cipher-calc',
          { targetNumber: 1234, armTrigger: 'double-ac', lockDecimals: true },
          'Cue note',
        );
        storeRef.current?.createRoutine({
          name: 'Club Set',
          venue: 'Close-Up',
          targetMinutes: 10,
          notes: 'Test set',
        });
      });

      expect(storeRef.current?.favourites).toEqual(['cipher-calc']);
      expect(storeRef.current?.routines).toHaveLength(1);
      expect(storeRef.current?.effectConfigs['cipher-calc']?.values.targetNumber).toBe(
        1234,
      );

      await act(async () => {
        await storeRef.current?.clearDataScope('all');
      });

      expect(storeRef.current?.quickLaunchIds).toEqual([]);
      expect(storeRef.current?.favourites).toEqual([]);
      expect(storeRef.current?.routines).toEqual([]);
      expect(storeRef.current?.effectConfigs).toEqual({});

      await act(async () => {
        root1.unmount();
      });

      // Remount against same IDB & Storage — must stay empty and NOT re-seed defaults
      await mountAndWaitHydration();
      expect(storeRef.current?.quickLaunchIds).toEqual([]);
      expect(storeRef.current?.favourites).toEqual([]);
      expect(storeRef.current?.routines).toEqual([]);
    } finally {
      container.remove();
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });

  it('persists routine step additions, reordering, and cue updates to IndexedDB across React 18 batching', async () => {
    const prevActEnv = (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    const idb = createMemoryIdbFactory();
    const storage = createMemoryStorage();
    const storeRef: { current: AppStoreContextValue | null } = { current: null };

    function Probe(): React.ReactElement | null {
      storeRef.current = useAppStore();
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);

    const waitForHydration = async (): Promise<void> => {
      for (let i = 0; i < 20; i += 1) {
        if (storeRef.current?.hydrated) {
          return;
        }
        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });
      }
    };

    try {
      const root1 = createRoot(container);
      await act(async () => {
        root1.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: idb, storage },
            children: React.createElement(Probe),
          }),
        );
      });
      await waitForHydration();
      expect(storeRef.current?.hydrated).toBe(true);

      let routineId = '';
      await act(async () => {
        const created = storeRef.current?.createRoutine({
          name: 'Stage Opener',
          venue: 'Stage',
          targetMinutes: 20,
          notes: 'Original notes',
        });
        routineId = created?.id ?? '';
      });
      expect(routineId).not.toBe('');

      await act(async () => {
        storeRef.current?.addEffectToRoutine(routineId, 'cipher-calc', 'First cue');
      });
      await act(async () => {
        storeRef.current?.addEffectToRoutine(
          routineId,
          'lexicon-force',
          'Second cue',
        );
      });

      const currentSteps = storeRef.current?.routines[0]?.steps ?? [];
      expect(currentSteps.map((s) => s.effectId)).toEqual([
        'cipher-calc',
        'lexicon-force',
      ]);
      const step1Id = currentSteps[0].id;
      const step2Id = currentSteps[1].id;

      await act(async () => {
        storeRef.current?.moveRoutineStep(routineId, step2Id, 'up');
      });
      await act(async () => {
        storeRef.current?.updateRoutineStepCue(
          routineId,
          step2Id,
          'Updated opener cue',
        );
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      await act(async () => {
        root1.unmount();
      });

      // Clear LocalStorage mirror so remount must recover routine steps solely from IndexedDB
      storage.clear();
      storeRef.current = null;
      const readStore = (): AppStoreContextValue | null => storeRef.current;

      const root2 = createRoot(container);
      await act(async () => {
        root2.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { idbFactory: idb, storage },
            children: React.createElement(Probe),
          }),
        );
      });
      await waitForHydration();
      const hydratedStore = readStore();
      expect(hydratedStore?.hydrated).toBe(true);

      const hydratedRoutine = hydratedStore?.routines.find(
        (r) => r.id === routineId,
      );
      expect(hydratedRoutine).toBeDefined();
      expect(hydratedRoutine?.name).toBe('Stage Opener');
      expect(hydratedRoutine?.steps.map((s) => s.effectId)).toEqual([
        'lexicon-force',
        'cipher-calc',
      ]);
      expect(hydratedRoutine?.steps[0]).toEqual({
        id: step2Id,
        effectId: 'lexicon-force',
        cueNote: 'Updated opener cue',
      });
      expect(hydratedRoutine?.steps[1]).toEqual({
        id: step1Id,
        effectId: 'cipher-calc',
        cueNote: 'First cue',
      });

      await act(async () => {
        root2.unmount();
      });
    } finally {
      container.remove();
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
  });
});
