import type { ApexSettings, QuickState } from './types';

export const APP_VERSION = '1.0.0-phase1';

export const STORAGE_KEYS = {
  SETTINGS: 'apex.v1.settings',
  QUICK_STATE: 'apex.v1.quickState',
  ROUTINES: 'apex.v1.routines',
  EFFECT_CONFIGS: 'apex.v1.effectConfigs',
} as const;

export const IDB_CONFIG = {
  DB_NAME: 'apex-db',
  DB_VERSION: 1,
  STORES: {
    ROUTINES: 'routines',
    EFFECT_CONFIGS: 'effectConfigs',
    ACTIVITY: 'activity',
    META: 'meta',
  },
  META_KEYS: {
    SCHEMA_VERSION: 'schemaVersion',
    INITIALIZED: 'initialized',
    QUICK_STATE: 'quickState',
  },
} as const;

export const DEFAULT_QUICK_LAUNCH_IDS: readonly string[] = [
  'stage-cue-rehearsal-timer',
  'cipher-calc',
  'phantom-notes',
  'lexicon-force',
];

export const DEFAULT_SETTINGS: ApexSettings = {
  accent: 'silver',
  dimness: 'standard',
  surfaceStyle: 'glass',
  hapticEnabled: true,
  soundEnabled: false,
  defaultPerformanceMode: 'Close-Up',
  defaultExploreClassification: 'all',
  defaultRole: 'performer',
  receiverKeepDimmed: true,
  preferredTransport: 'auto',
  autoReconnect: false,
};

export function createEmptyQuickState(initialized = false): QuickState {
  return {
    initialized,
    favourites: [],
    quickLaunchIds: [],
    recentActivity: [],
  };
}
