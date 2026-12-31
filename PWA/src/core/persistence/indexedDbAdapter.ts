import {
  normalizeRoutinesList,
  normalizeSavedEffectConfig,
} from './localStorageAdapter';
import { IDB_CONFIG, createEmptyQuickState } from './storageKeys';
import type {
  DataScope,
  PersistenceSnapshot,
  QuickState,
  RecentActivityEntry,
  RoutineRecord,
  SavedEffectConfig,
} from './types';

interface MetaRow {
  readonly key: string;
  readonly value: unknown;
}

function resolveIdbFactory(override?: IDBFactory | null): IDBFactory | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB) {
    return window.indexedDB;
  }
  if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  return null;
}

export function isIndexedDbAvailable(override?: IDBFactory | null): boolean {
  return resolveIdbFactory(override) !== null;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function openApexDatabase(
  idbFactory?: IDBFactory | null,
): Promise<IDBDatabase | null> {
  const factory = resolveIdbFactory(idbFactory);
  if (!factory) {
    return null;
  }

  return new Promise<IDBDatabase | null>((resolve) => {
    try {
      const openReq = factory.open(IDB_CONFIG.DB_NAME, IDB_CONFIG.DB_VERSION);

      openReq.onupgradeneeded = () => {
        const db = openReq.result;
        if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.ROUTINES)) {
          db.createObjectStore(IDB_CONFIG.STORES.ROUTINES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.EFFECT_CONFIGS)) {
          db.createObjectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS, {
            keyPath: 'effectId',
          });
        }
        if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.ACTIVITY)) {
          db.createObjectStore(IDB_CONFIG.STORES.ACTIVITY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.META)) {
          db.createObjectStore(IDB_CONFIG.STORES.META, { keyPath: 'key' });
        }
      };

      openReq.onsuccess = () => {
        const db = openReq.result;
        resolve(db);
      };

      openReq.onerror = () => {
        resolve(null);
      };

      openReq.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

async function withDb<T>(
  idbFactory: IDBFactory | null | undefined,
  fn: (db: IDBDatabase) => Promise<T>,
  fallback: T,
): Promise<T> {
  const db = await openApexDatabase(idbFactory);
  if (!db) {
    return fallback;
  }
  try {
    return await fn(db);
  } catch {
    return fallback;
  } finally {
    db.close();
  }
}

export async function ensureSchemaVersionMeta(
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.META, 'readwrite');
      const store = tx.objectStore(IDB_CONFIG.STORES.META);
      store.put({
        key: IDB_CONFIG.META_KEYS.SCHEMA_VERSION,
        value: IDB_CONFIG.DB_VERSION,
      } satisfies MetaRow);
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function readIndexedDbSnapshot(
  idbFactory?: IDBFactory | null,
): Promise<PersistenceSnapshot | null> {
  return withDb<PersistenceSnapshot | null>(
    idbFactory,
    async (db) => {
      const tx = db.transaction(
        [
          IDB_CONFIG.STORES.META,
          IDB_CONFIG.STORES.ROUTINES,
          IDB_CONFIG.STORES.EFFECT_CONFIGS,
          IDB_CONFIG.STORES.ACTIVITY,
        ],
        'readwrite',
      );

      const metaStore = tx.objectStore(IDB_CONFIG.STORES.META);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.SCHEMA_VERSION,
        value: IDB_CONFIG.DB_VERSION,
      } satisfies MetaRow);

      const [metaRows, routines, configsList, activityRows] = await Promise.all([
        requestToPromise(metaStore.getAll() as IDBRequest<MetaRow[]>),
        requestToPromise(
          tx
            .objectStore(IDB_CONFIG.STORES.ROUTINES)
            .getAll() as IDBRequest<RoutineRecord[]>,
        ),
        requestToPromise(
          tx
            .objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS)
            .getAll() as IDBRequest<SavedEffectConfig[]>,
        ),
        requestToPromise(
          tx
            .objectStore(IDB_CONFIG.STORES.ACTIVITY)
            .getAll() as IDBRequest<RecentActivityEntry[]>,
        ),
      ]);

      await transactionDone(tx);

      const metaMap = new Map<string, unknown>(
        metaRows.map((row) => [row.key, row.value]),
      );

      const initializedVal = metaMap.get(IDB_CONFIG.META_KEYS.INITIALIZED);
      const initialized =
        typeof initializedVal === 'boolean' ? initializedVal : null;

      const rawQuickState = metaMap.get(IDB_CONFIG.META_KEYS.QUICK_STATE) as
        | QuickState
        | undefined;

      const sortedActivity = [...activityRows]
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 30);

      const quickState: QuickState | null = rawQuickState
        ? {
            initialized: rawQuickState.initialized || initialized === true,
            favourites: Array.isArray(rawQuickState.favourites)
              ? rawQuickState.favourites
              : [],
            quickLaunchIds: Array.isArray(rawQuickState.quickLaunchIds)
              ? rawQuickState.quickLaunchIds
              : [],
            recentActivity:
              sortedActivity.length > 0
                ? sortedActivity
                : Array.isArray(rawQuickState.recentActivity)
                  ? rawQuickState.recentActivity
                  : [],
          }
        : null;

      const effectConfigs: Record<string, SavedEffectConfig> = {};
      for (const cfg of configsList) {
        const normalizedCfg = normalizeSavedEffectConfig(cfg);
        if (normalizedCfg) {
          effectConfigs[normalizedCfg.effectId] = normalizedCfg;
        }
      }

      const sortedRoutines = normalizeRoutinesList(routines).sort(
        (a, b) => b.updatedAt - a.updatedAt,
      );

      return {
        initialized,
        quickState,
        routines: sortedRoutines,
        effectConfigs,
        recentActivity: sortedActivity,
      };
    },
    null,
  );
}

export async function writeQuickStateToIndexedDb(
  quickState: QuickState,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(
        [IDB_CONFIG.STORES.META, IDB_CONFIG.STORES.ACTIVITY],
        'readwrite',
      );
      const metaStore = tx.objectStore(IDB_CONFIG.STORES.META);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.SCHEMA_VERSION,
        value: IDB_CONFIG.DB_VERSION,
      } satisfies MetaRow);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.INITIALIZED,
        value: quickState.initialized,
      } satisfies MetaRow);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.QUICK_STATE,
        value: quickState,
      } satisfies MetaRow);

      const activityStore = tx.objectStore(IDB_CONFIG.STORES.ACTIVITY);
      activityStore.clear();
      for (const entry of quickState.recentActivity) {
        activityStore.put(entry);
      }

      await transactionDone(tx);
    },
    undefined,
  );
}

export async function saveRoutineToIndexedDb(
  routine: RoutineRecord,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.ROUTINES, 'readwrite');
      tx.objectStore(IDB_CONFIG.STORES.ROUTINES).put(routine);
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function deleteRoutineFromIndexedDb(
  routineId: string,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.ROUTINES, 'readwrite');
      tx.objectStore(IDB_CONFIG.STORES.ROUTINES).delete(routineId);
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function replaceRoutinesInIndexedDb(
  routines: readonly RoutineRecord[],
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.ROUTINES, 'readwrite');
      const store = tx.objectStore(IDB_CONFIG.STORES.ROUTINES);
      store.clear();
      for (const routine of routines) {
        store.put(routine);
      }
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function saveEffectConfigToIndexedDb(
  config: SavedEffectConfig,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.EFFECT_CONFIGS, 'readwrite');
      tx.objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS).put(config);
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function deleteEffectConfigFromIndexedDb(
  effectId: string,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.EFFECT_CONFIGS, 'readwrite');
      tx.objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS).delete(effectId);
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function replaceEffectConfigsInIndexedDb(
  configs: Readonly<Record<string, SavedEffectConfig>>,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      const tx = db.transaction(IDB_CONFIG.STORES.EFFECT_CONFIGS, 'readwrite');
      const store = tx.objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS);
      store.clear();
      for (const config of Object.values(configs)) {
        store.put(config);
      }
      await transactionDone(tx);
    },
    undefined,
  );
}

export async function clearIndexedDbScope(
  scope: DataScope,
  nextQuickState?: QuickState,
  idbFactory?: IDBFactory | null,
): Promise<void> {
  await withDb(
    idbFactory,
    async (db) => {
      if (scope === 'recents') {
        const tx = db.transaction(
          [IDB_CONFIG.STORES.ACTIVITY, IDB_CONFIG.STORES.META],
          'readwrite',
        );
        tx.objectStore(IDB_CONFIG.STORES.ACTIVITY).clear();
        if (nextQuickState) {
          tx.objectStore(IDB_CONFIG.STORES.META).put({
            key: IDB_CONFIG.META_KEYS.QUICK_STATE,
            value: { ...nextQuickState, recentActivity: [] },
          } satisfies MetaRow);
        }
        await transactionDone(tx);
        return;
      }

      if (scope === 'configs') {
        const tx = db.transaction(IDB_CONFIG.STORES.EFFECT_CONFIGS, 'readwrite');
        tx.objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS).clear();
        await transactionDone(tx);
        return;
      }

      if (scope === 'routines') {
        const tx = db.transaction(IDB_CONFIG.STORES.ROUTINES, 'readwrite');
        tx.objectStore(IDB_CONFIG.STORES.ROUTINES).clear();
        await transactionDone(tx);
        return;
      }

      // scope === 'all': clear user stores and retain initialized: true + schemaVersion: 1
      const tx = db.transaction(
        [
          IDB_CONFIG.STORES.ROUTINES,
          IDB_CONFIG.STORES.EFFECT_CONFIGS,
          IDB_CONFIG.STORES.ACTIVITY,
          IDB_CONFIG.STORES.META,
        ],
        'readwrite',
      );
      tx.objectStore(IDB_CONFIG.STORES.ROUTINES).clear();
      tx.objectStore(IDB_CONFIG.STORES.EFFECT_CONFIGS).clear();
      tx.objectStore(IDB_CONFIG.STORES.ACTIVITY).clear();

      const metaStore = tx.objectStore(IDB_CONFIG.STORES.META);
      metaStore.clear();
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.SCHEMA_VERSION,
        value: IDB_CONFIG.DB_VERSION,
      } satisfies MetaRow);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.INITIALIZED,
        value: true,
      } satisfies MetaRow);
      metaStore.put({
        key: IDB_CONFIG.META_KEYS.QUICK_STATE,
        value: createEmptyQuickState(true),
      } satisfies MetaRow);

      await transactionDone(tx);
    },
    undefined,
  );
}
