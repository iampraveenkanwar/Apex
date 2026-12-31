import type { EffectConfigPrimitive } from '../registry/types';

export type AccentTheme = 'silver' | 'violet';
export type StageDimness = 'standard' | 'low-light' | 'ultra-dim';
export type SurfaceStyle = 'glass' | 'solid';
export type PerformanceMode = 'Close-Up' | 'Parlour' | 'Stage';
export type ExploreClassificationDefault = 'all' | 'local';
export type DeviceRole = 'performer' | 'receiver';
export type FutureTransportPreference =
  | 'auto'
  | 'websocket'
  | 'supabase-realtime'
  | 'webrtc';

export interface ApexSettings {
  readonly accent: AccentTheme;
  readonly dimness: StageDimness;
  readonly surfaceStyle: SurfaceStyle;
  readonly hapticEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly defaultPerformanceMode: PerformanceMode;
  readonly defaultExploreClassification: ExploreClassificationDefault;
  readonly defaultRole: DeviceRole;
  readonly receiverKeepDimmed: boolean;
  readonly preferredTransport: FutureTransportPreference;
  readonly autoReconnect: boolean;
}

export type RecentActivityAction = 'Inspected' | 'Configured' | 'Prepped';

export interface RecentActivityEntry {
  readonly id: string;
  readonly effectId: string;
  readonly action: RecentActivityAction;
  readonly timestamp: number;
}

export interface QuickState {
  readonly initialized: boolean;
  readonly favourites: readonly string[];
  readonly quickLaunchIds: readonly string[];
  readonly recentActivity: readonly RecentActivityEntry[];
}

export interface SavedEffectConfig {
  readonly effectId: string;
  readonly values: Readonly<Record<string, EffectConfigPrimitive>>;
  readonly performerCueNote: string;
  readonly updatedAt: number;
}

export type RoutineVenue = 'Close-Up' | 'Parlour' | 'Stage';
export type RoutineTriggerType = 'manual' | 'timer' | 'covert-gesture' | 'remote';

export interface RoutineStep {
  readonly id: string;
  readonly effectId: string;
  readonly cueNote: string;
  readonly triggerType?: RoutineTriggerType;
  readonly delaySeconds?: number;
}

export interface RoutineRecord {
  readonly id: string;
  readonly name: string;
  readonly venue: RoutineVenue;
  readonly targetMinutes: number;
  readonly notes: string;
  readonly updatedAt: number;
  readonly steps: readonly RoutineStep[];
}

export interface ApexBackupPayload {
  readonly app: 'apex';
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly settings: ApexSettings;
  readonly favourites: readonly string[];
  readonly quickLaunchIds: readonly string[];
  readonly recentActivity: readonly RecentActivityEntry[];
  readonly routines: readonly RoutineRecord[];
  readonly effectConfigs: Readonly<Record<string, SavedEffectConfig>>;
}

export type DataScope = 'recents' | 'configs' | 'routines' | 'all';

export interface PersistenceOptions {
  readonly idbFactory?: IDBFactory | null;
  readonly storage?: Storage | null;
}

export interface PersistenceSnapshot {
  readonly initialized: boolean | null;
  readonly quickState: QuickState | null;
  readonly routines: readonly RoutineRecord[];
  readonly effectConfigs: Readonly<Record<string, SavedEffectConfig>>;
  readonly recentActivity: readonly RecentActivityEntry[];
}
