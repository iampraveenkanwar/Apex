import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  clearScope,
  exportBackup,
  restoreBackup,
} from './backupService';
import {
  deleteEffectConfigFromIndexedDb,
  deleteRoutineFromIndexedDb,
  readIndexedDbSnapshot,
  replaceRoutinesInIndexedDb,
  saveEffectConfigToIndexedDb,
  saveRoutineToIndexedDb,
  writeQuickStateToIndexedDb,
} from './indexedDbAdapter';
import {
  normalizeSettings,
  readEffectConfigsMirror,
  readQuickStateFromStorage,
  readRoutinesMirror,
  readSettingsFromStorage,
  writeEffectConfigsMirror,
  writeQuickStateToStorage,
  writeRoutinesMirror,
  writeSettingsToStorage,
} from './localStorageAdapter';
import {
  DEFAULT_QUICK_LAUNCH_IDS,
  DEFAULT_SETTINGS,
  createEmptyQuickState,
} from './storageKeys';
import type {
  ApexBackupPayload,
  ApexSettings,
  DataScope,
  PersistenceOptions,
  QuickState,
  RecentActivityAction,
  RecentActivityEntry,
  RoutineRecord,
  RoutineStep,
  RoutineTriggerType,
  RoutineVenue,
  SavedEffectConfig,
} from './types';
import type { EffectConfigPrimitive } from '../registry/types';

export interface CreateRoutineInput {
  readonly name: string;
  readonly venue: RoutineVenue;
  readonly targetMinutes: number;
  readonly notes: string;
  readonly initialEffectId?: string;
}

export interface AppStoreContextValue {
  readonly hydrated: boolean;
  readonly settings: ApexSettings;
  readonly favourites: readonly string[];
  readonly quickLaunchIds: readonly string[];
  readonly recentActivity: readonly RecentActivityEntry[];
  readonly routines: readonly RoutineRecord[];
  readonly effectConfigs: Readonly<Record<string, SavedEffectConfig>>;
  updateSettings: (patch: Partial<ApexSettings>) => void;
  toggleFavourite: (effectId: string) => void;
  toggleQuickLaunch: (effectId: string) => void;
  recordActivity: (effectId: string, action: RecentActivityAction) => void;
  saveEffectConfig: (
    effectId: string,
    values: Record<string, EffectConfigPrimitive>,
    performerCueNote: string,
  ) => void;
  resetEffectConfig: (effectId: string) => void;
  createRoutine: (input: CreateRoutineInput) => RoutineRecord;
  updateRoutine: (
    routineId: string,
    patch: Partial<Omit<RoutineRecord, 'id' | 'updatedAt'>>,
  ) => void;
  deleteRoutine: (routineId: string) => void;
  duplicateRoutine: (routineId: string) => RoutineRecord | null;
  addEffectToRoutine: (
    routineId: string,
    effectId: string,
    cueNote?: string,
    triggerType?: RoutineTriggerType,
    delaySeconds?: number,
  ) => void;
  removeStepFromRoutine: (routineId: string, stepId: string) => void;
  moveRoutineStep: (
    routineId: string,
    stepId: string,
    direction: 'up' | 'down',
  ) => void;
  updateRoutineStepCue: (
    routineId: string,
    stepId: string,
    cueNote: string,
  ) => void;
  updateRoutineStepMeta: (
    routineId: string,
    stepId: string,
    patch: { triggerType?: RoutineTriggerType; delaySeconds?: number },
  ) => void;
  loadSampleRoutines: () => void;
  exportBackupData: () => Promise<ApexBackupPayload>;
  restoreFromBackup: (
    rawTextOrObj: string | unknown,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  clearDataScope: (scope: DataScope) => Promise<void>;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function applySettingsToDom(settings: ApexSettings): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.setAttribute('data-accent', settings.accent);
  root.setAttribute('data-dimness', settings.dimness);
  root.setAttribute('data-surface', settings.surfaceStyle);
}

function createSampleRoutines(now: number): RoutineRecord[] {
  return [
    {
      id: createId('rtn'),
      name: 'Close-Up Opener Set',
      venue: 'Close-Up',
      targetMinutes: 12,
      notes: 'Table-hopping three-phase mentalism opener. Keep Phone dimness on Low-Light.',
      updatedAt: now,
      steps: [
        {
          id: createId('step'),
          effectId: 'cipher-calc',
          cueNote: 'Open with spectator birthday sum on Cipher Calc.',
        },
        {
          id: createId('step'),
          effectId: 'phantom-notes',
          cueNote: 'Transition to pre-typed note prediction.',
        },
        {
          id: createId('step'),
          effectId: 'phantom-deck',
          cueNote: 'Close with named card at number.',
        },
      ],
    },
    {
      id: createId('rtn'),
      name: 'Parlour Mind-Reading Trio',
      venue: 'Parlour',
      targetMinutes: 18,
      notes: 'Standing parlour set with rehearsal timer running silently backstage.',
      updatedAt: now - 1000,
      steps: [
        {
          id: createId('step'),
          effectId: 'stage-cue-rehearsal-timer',
          cueNote: 'Start 18-minute cue timer before walking out.',
        },
        {
          id: createId('step'),
          effectId: 'lexicon-force',
          cueNote: 'City thought-of word reveal.',
        },
        {
          id: createId('step'),
          effectId: 'apex-number-matrix',
          cueNote: '4x4 magic square finale on easel.',
        },
      ],
    },
  ];
}

interface SliceRevisions {
  settings: number;
  quickState: number;
  routines: number;
  effectConfigs: number;
}

export interface AppStoreProviderProps {
  readonly children: React.ReactNode;
  readonly persistenceOptions?: PersistenceOptions;
}

export function AppStoreProvider({
  children,
  persistenceOptions,
}: AppStoreProviderProps): React.ReactElement {
  const optionsRef = useRef<PersistenceOptions>(persistenceOptions ?? {});
  optionsRef.current = persistenceOptions ?? {};

  const revisionsRef = useRef<SliceRevisions>({
    settings: 0,
    quickState: 0,
    routines: 0,
    effectConfigs: 0,
  });

  const [settings, setSettings] = useState<ApexSettings>(() => {
    const initial = readSettingsFromStorage(optionsRef.current.storage);
    applySettingsToDom(initial);
    return initial;
  });
  const settingsRef = useRef<ApexSettings>(settings);
  settingsRef.current = settings;

  const [quickState, setQuickState] = useState<QuickState>(() => {
    const stored = readQuickStateFromStorage(optionsRef.current.storage);
    if (stored) {
      return stored;
    }
    // Provisional first-boot view; persisted only after IDB initialization check
    return {
      initialized: false,
      favourites: [],
      quickLaunchIds: [...DEFAULT_QUICK_LAUNCH_IDS],
      recentActivity: [],
    };
  });
  const quickStateRef = useRef<QuickState>(quickState);
  quickStateRef.current = quickState;

  const [routines, setRoutines] = useState<readonly RoutineRecord[]>(() =>
    readRoutinesMirror(optionsRef.current.storage),
  );
  const routinesRef = useRef<readonly RoutineRecord[]>(routines);
  routinesRef.current = routines;

  const [effectConfigs, setEffectConfigs] = useState<
    Readonly<Record<string, SavedEffectConfig>>
  >(() => readEffectConfigsMirror(optionsRef.current.storage));
  const effectConfigsRef = useRef<Readonly<Record<string, SavedEffectConfig>>>(
    effectConfigs,
  );
  effectConfigsRef.current = effectConfigs;

  const [hydrated, setHydrated] = useState(false);

  // Keep DOM attributes synchronized with appearance settings
  useEffect(() => {
    applySettingsToDom(settings);
  }, [settings]);

  // Async IndexedDB hydration with per-slice revision guard and one-time seeding invariant
  useEffect(() => {
    let active = true;
    const bootRevisions: SliceRevisions = { ...revisionsRef.current };

    const hydrate = async (): Promise<void> => {
      const opts = optionsRef.current;
      const snapshot = await readIndexedDbSnapshot(opts.idbFactory);
      if (!active) {
        return;
      }

      const storageQuick = readQuickStateFromStorage(opts.storage);

      if (snapshot && revisionsRef.current.routines === bootRevisions.routines) {
        routinesRef.current = snapshot.routines;
        setRoutines(snapshot.routines);
        writeRoutinesMirror(snapshot.routines, opts.storage);
      }

      if (
        snapshot &&
        revisionsRef.current.effectConfigs === bootRevisions.effectConfigs
      ) {
        effectConfigsRef.current = snapshot.effectConfigs;
        setEffectConfigs(snapshot.effectConfigs);
        writeEffectConfigsMirror(snapshot.effectConfigs, opts.storage);
      }

      if (revisionsRef.current.quickState === bootRevisions.quickState) {
        const idbInitialized =
          snapshot?.initialized === true ||
          snapshot?.quickState?.initialized === true;
        const storageInitialized = storageQuick?.initialized === true;

        if (idbInitialized) {
          const resolvedQuick =
            snapshot?.quickState ??
            (storageInitialized ? storageQuick : createEmptyQuickState(true));
          const normalized: QuickState = { ...resolvedQuick, initialized: true };
          quickStateRef.current = normalized;
          setQuickState(normalized);
          writeQuickStateToStorage(normalized, opts.storage);
        } else if (storageInitialized && storageQuick) {
          const normalized: QuickState = { ...storageQuick, initialized: true };
          quickStateRef.current = normalized;
          setQuickState(normalized);
          await writeQuickStateToIndexedDb(normalized, opts.idbFactory);
        } else {
          // Very first install: neither IDB nor LocalStorage has initialized: true
          const seeded: QuickState = {
            initialized: true,
            favourites: [],
            quickLaunchIds: [...DEFAULT_QUICK_LAUNCH_IDS],
            recentActivity: [],
          };
          quickStateRef.current = seeded;
          setQuickState(seeded);
          writeQuickStateToStorage(seeded, opts.storage);
          await writeQuickStateToIndexedDb(seeded, opts.idbFactory);
        }
      }

      if (active) {
        setHydrated(true);
      }
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<ApexSettings>) => {
    revisionsRef.current.settings += 1;
    const next = normalizeSettings({ ...settingsRef.current, ...patch });
    settingsRef.current = next;
    setSettings(next);
    writeSettingsToStorage(next, optionsRef.current.storage);
    applySettingsToDom(next);
  }, []);

  const commitQuickState = useCallback(
    (updater: (prev: QuickState) => QuickState) => {
      revisionsRef.current.quickState += 1;
      const updated = updater(quickStateRef.current);
      const next: QuickState = { ...updated, initialized: true };
      quickStateRef.current = next;
      setQuickState(next);
      writeQuickStateToStorage(next, optionsRef.current.storage);
      void writeQuickStateToIndexedDb(next, optionsRef.current.idbFactory);
    },
    [],
  );

  const toggleFavourite = useCallback(
    (effectId: string) => {
      commitQuickState((prev) => {
        const exists = prev.favourites.includes(effectId);
        const favourites = exists
          ? prev.favourites.filter((id) => id !== effectId)
          : [...prev.favourites, effectId];
        return { ...prev, favourites };
      });
    },
    [commitQuickState],
  );

  const toggleQuickLaunch = useCallback(
    (effectId: string) => {
      commitQuickState((prev) => {
        const exists = prev.quickLaunchIds.includes(effectId);
        const quickLaunchIds = exists
          ? prev.quickLaunchIds.filter((id) => id !== effectId)
          : [...prev.quickLaunchIds, effectId];
        return { ...prev, quickLaunchIds };
      });
    },
    [commitQuickState],
  );

  const recordActivity = useCallback(
    (effectId: string, action: RecentActivityAction) => {
      commitQuickState((prev) => {
        const entry: RecentActivityEntry = {
          id: createId('act'),
          effectId,
          action,
          timestamp: Date.now(),
        };
        const filtered = prev.recentActivity.filter(
          (item) => !(item.effectId === effectId && item.action === action),
        );
        const recentActivity = [entry, ...filtered].slice(0, 30);
        return { ...prev, recentActivity };
      });
    },
    [commitQuickState],
  );

  const saveEffectConfig = useCallback(
    (
      effectId: string,
      values: Record<string, EffectConfigPrimitive>,
      performerCueNote: string,
    ) => {
      revisionsRef.current.effectConfigs += 1;
      const saved: SavedEffectConfig = {
        effectId,
        values: { ...values },
        performerCueNote: performerCueNote.slice(0, 1000),
        updatedAt: Date.now(),
      };
      const next = { ...effectConfigsRef.current, [effectId]: saved };
      effectConfigsRef.current = next;
      setEffectConfigs(next);
      writeEffectConfigsMirror(next, optionsRef.current.storage);
      void saveEffectConfigToIndexedDb(saved, optionsRef.current.idbFactory);
      recordActivity(effectId, 'Configured');
    },
    [recordActivity],
  );

  const resetEffectConfig = useCallback((effectId: string) => {
    revisionsRef.current.effectConfigs += 1;
    const next = { ...effectConfigsRef.current };
    delete next[effectId];
    effectConfigsRef.current = next;
    setEffectConfigs(next);
    writeEffectConfigsMirror(next, optionsRef.current.storage);
    void deleteEffectConfigFromIndexedDb(effectId, optionsRef.current.idbFactory);
  }, []);

  const createRoutine = useCallback(
    (input: CreateRoutineInput): RoutineRecord => {
      revisionsRef.current.routines += 1;
      const trimmedName = input.name.trim().slice(0, 80) || 'Untitled Routine';
      const clampedMinutes = Math.min(
        240,
        Math.max(1, Math.round(Number.isFinite(input.targetMinutes) ? input.targetMinutes : 10)),
      );
      const steps: RoutineStep[] = input.initialEffectId
        ? [
            {
              id: createId('step'),
              effectId: input.initialEffectId,
              cueNote: '',
            },
          ]
        : [];

      const record: RoutineRecord = {
        id: createId('rtn'),
        name: trimmedName,
        venue: input.venue,
        targetMinutes: clampedMinutes,
        notes: input.notes.slice(0, 1000),
        updatedAt: Date.now(),
        steps,
      };

      const next = [record, ...routinesRef.current];
      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      void saveRoutineToIndexedDb(record, optionsRef.current.idbFactory);
      return record;
    },
    [],
  );

  const updateRoutine = useCallback(
    (
      routineId: string,
      patch: Partial<Omit<RoutineRecord, 'id' | 'updatedAt'>>,
    ) => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        const nextName =
          patch.name !== undefined
            ? patch.name.trim().slice(0, 80) || routine.name
            : routine.name;
        const nextMinutes =
          patch.targetMinutes !== undefined && Number.isFinite(patch.targetMinutes)
            ? Math.min(240, Math.max(1, Math.round(patch.targetMinutes)))
            : routine.targetMinutes;
        updatedRecord = {
          ...routine,
          ...patch,
          name: nextName,
          targetMinutes: nextMinutes,
          notes:
            patch.notes !== undefined
              ? patch.notes.slice(0, 1000)
              : routine.notes,
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const deleteRoutine = useCallback((routineId: string) => {
    revisionsRef.current.routines += 1;
    const next = routinesRef.current.filter((item) => item.id !== routineId);
    routinesRef.current = next;
    setRoutines(next);
    writeRoutinesMirror(next, optionsRef.current.storage);
    void deleteRoutineFromIndexedDb(routineId, optionsRef.current.idbFactory);
  }, []);

  const duplicateRoutine = useCallback(
    (routineId: string): RoutineRecord | null => {
      const source = routinesRef.current.find((item) => item.id === routineId);
      if (!source) {
        return null;
      }
      revisionsRef.current.routines += 1;
      const copyName = `${source.name.slice(0, 72)} (Copy)`.slice(0, 80);
      const copy: RoutineRecord = {
        ...source,
        id: createId('rtn'),
        name: copyName,
        updatedAt: Date.now(),
        steps: source.steps.map((s) => ({
          ...s,
          id: createId('step'),
        })),
      };
      const next = [copy, ...routinesRef.current];
      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      void saveRoutineToIndexedDb(copy, optionsRef.current.idbFactory);
      return copy;
    },
    [],
  );

  const addEffectToRoutine = useCallback(
    (
      routineId: string,
      effectId: string,
      cueNote = '',
      triggerType?: RoutineTriggerType,
      delaySeconds?: number,
    ) => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        const safeDelay =
          delaySeconds !== undefined && Number.isFinite(delaySeconds)
            ? Math.min(600, Math.max(0, Math.round(delaySeconds)))
            : undefined;
        const step: RoutineStep = {
          id: createId('step'),
          effectId,
          cueNote: cueNote.slice(0, 240),
          ...(triggerType ? { triggerType } : {}),
          ...(safeDelay !== undefined ? { delaySeconds: safeDelay } : {}),
        };
        updatedRecord = {
          ...routine,
          steps: [...routine.steps, step],
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const removeStepFromRoutine = useCallback(
    (routineId: string, stepId: string) => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        updatedRecord = {
          ...routine,
          steps: routine.steps.filter((s) => s.id !== stepId),
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const moveRoutineStep = useCallback(
    (routineId: string, stepId: string, direction: 'up' | 'down') => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        const index = routine.steps.findIndex((s) => s.id === stepId);
        if (index < 0) {
          return routine;
        }
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= routine.steps.length) {
          return routine;
        }
        const nextSteps = [...routine.steps];
        const [moved] = nextSteps.splice(index, 1);
        nextSteps.splice(targetIndex, 0, moved);
        updatedRecord = {
          ...routine,
          steps: nextSteps,
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const updateRoutineStepCue = useCallback(
    (routineId: string, stepId: string, cueNote: string) => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        updatedRecord = {
          ...routine,
          steps: routine.steps.map((s) =>
            s.id === stepId ? { ...s, cueNote: cueNote.slice(0, 240) } : s,
          ),
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const updateRoutineStepMeta = useCallback(
    (
      routineId: string,
      stepId: string,
      patch: { triggerType?: RoutineTriggerType; delaySeconds?: number },
    ) => {
      revisionsRef.current.routines += 1;
      let updatedRecord: RoutineRecord | null = null;

      const next = routinesRef.current.map((routine) => {
        if (routine.id !== routineId) {
          return routine;
        }
        updatedRecord = {
          ...routine,
          steps: routine.steps.map((s) => {
            if (s.id !== stepId) return s;
            const nextDelay =
              patch.delaySeconds !== undefined && Number.isFinite(patch.delaySeconds)
                ? Math.min(600, Math.max(0, Math.round(patch.delaySeconds)))
                : s.delaySeconds;
            return {
              ...s,
              ...(patch.triggerType !== undefined ? { triggerType: patch.triggerType } : {}),
              ...(nextDelay !== undefined ? { delaySeconds: nextDelay } : {}),
            };
          }),
          updatedAt: Date.now(),
        };
        return updatedRecord;
      });

      routinesRef.current = next;
      setRoutines(next);
      writeRoutinesMirror(next, optionsRef.current.storage);
      if (updatedRecord) {
        void saveRoutineToIndexedDb(updatedRecord, optionsRef.current.idbFactory);
      }
    },
    [],
  );

  const loadSampleRoutines = useCallback(() => {
    revisionsRef.current.routines += 1;
    const samples = createSampleRoutines(Date.now());
    const next = [...samples, ...routinesRef.current];
    routinesRef.current = next;
    setRoutines(next);
    writeRoutinesMirror(next, optionsRef.current.storage);
    void replaceRoutinesInIndexedDb(next, optionsRef.current.idbFactory);
  }, []);

  const exportBackupData = useCallback(async (): Promise<ApexBackupPayload> => {
    return exportBackup(optionsRef.current);
  }, []);

  const restoreFromBackup = useCallback(
    async (
      rawTextOrObj: string | unknown,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const result = await restoreBackup(rawTextOrObj, optionsRef.current);
      if (!result.ok) {
        return result;
      }

      const payload = result.data;
      revisionsRef.current.settings += 1;
      revisionsRef.current.quickState += 1;
      revisionsRef.current.routines += 1;
      revisionsRef.current.effectConfigs += 1;

      const nextQuick: QuickState = {
        initialized: true,
        favourites: [...payload.favourites],
        quickLaunchIds: [...payload.quickLaunchIds],
        recentActivity: [...payload.recentActivity],
      };
      const nextRoutines = [...payload.routines];
      const nextConfigs = { ...payload.effectConfigs };

      settingsRef.current = payload.settings;
      quickStateRef.current = nextQuick;
      routinesRef.current = nextRoutines;
      effectConfigsRef.current = nextConfigs;

      setSettings(payload.settings);
      applySettingsToDom(payload.settings);
      setQuickState(nextQuick);
      setRoutines(nextRoutines);
      setEffectConfigs(nextConfigs);

      return { ok: true };
    },
    [],
  );

  const clearDataScope = useCallback(async (scope: DataScope): Promise<void> => {
    await clearScope(scope, optionsRef.current);

    if (scope === 'recents') {
      revisionsRef.current.quickState += 1;
      const nextQuick: QuickState = {
        ...quickStateRef.current,
        initialized: true,
        recentActivity: [],
      };
      quickStateRef.current = nextQuick;
      setQuickState(nextQuick);
      return;
    }

    if (scope === 'configs') {
      revisionsRef.current.effectConfigs += 1;
      effectConfigsRef.current = {};
      setEffectConfigs({});
      return;
    }

    if (scope === 'routines') {
      revisionsRef.current.routines += 1;
      routinesRef.current = [];
      setRoutines([]);
      return;
    }

    // scope === 'all': preserve initialized: true so defaults do not re-seed on reload
    revisionsRef.current.settings += 1;
    revisionsRef.current.quickState += 1;
    revisionsRef.current.routines += 1;
    revisionsRef.current.effectConfigs += 1;

    const resetSettings = { ...DEFAULT_SETTINGS };
    const resetQuick = createEmptyQuickState(true);
    settingsRef.current = resetSettings;
    quickStateRef.current = resetQuick;
    routinesRef.current = [];
    effectConfigsRef.current = {};

    setSettings(resetSettings);
    applySettingsToDom(resetSettings);
    setQuickState(resetQuick);
    setRoutines([]);
    setEffectConfigs({});
  }, []);

  const value = useMemo<AppStoreContextValue>(
    () => ({
      hydrated,
      settings,
      favourites: quickState.favourites,
      quickLaunchIds: quickState.quickLaunchIds,
      recentActivity: quickState.recentActivity,
      routines,
      effectConfigs,
      updateSettings,
      toggleFavourite,
      toggleQuickLaunch,
      recordActivity,
      saveEffectConfig,
      resetEffectConfig,
      createRoutine,
      updateRoutine,
      deleteRoutine,
      duplicateRoutine,
      addEffectToRoutine,
      removeStepFromRoutine,
      moveRoutineStep,
      updateRoutineStepCue,
      updateRoutineStepMeta,
      loadSampleRoutines,
      exportBackupData,
      restoreFromBackup,
      clearDataScope,
    }),
    [
      hydrated,
      settings,
      quickState.favourites,
      quickState.quickLaunchIds,
      quickState.recentActivity,
      routines,
      effectConfigs,
      updateSettings,
      toggleFavourite,
      toggleQuickLaunch,
      recordActivity,
      saveEffectConfig,
      resetEffectConfig,
      createRoutine,
      updateRoutine,
      deleteRoutine,
      duplicateRoutine,
      addEffectToRoutine,
      removeStepFromRoutine,
      moveRoutineStep,
      updateRoutineStepCue,
      updateRoutineStepMeta,
      loadSampleRoutines,
      exportBackupData,
      restoreFromBackup,
      clearDataScope,
    ],
  );

  return (
    <AppStoreContext.Provider value={value}>
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppStoreProvider');
  }
  return ctx;
}
