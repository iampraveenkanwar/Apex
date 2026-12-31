import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  createEmptyQuickState,
} from './storageKeys';
import type {
  ApexSettings,
  DataScope,
  QuickState,
  RecentActivityEntry,
  RoutineRecord,
  RoutineStep,
  RoutineVenue,
  SavedEffectConfig,
} from './types';
import type { EffectConfigPrimitive } from '../registry/types';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function resolveStorage(override?: Storage | null): Storage | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value: unknown) => {
    if (DANGEROUS_KEYS.has(key)) {
      return undefined;
    }
    return value;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeSettings(raw: unknown): ApexSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    accent: raw.accent === 'violet' ? 'violet' : 'silver',
    dimness:
      raw.dimness === 'low-light' || raw.dimness === 'ultra-dim'
        ? raw.dimness
        : 'standard',
    surfaceStyle: raw.surfaceStyle === 'solid' ? 'solid' : 'glass',
    hapticEnabled:
      typeof raw.hapticEnabled === 'boolean'
        ? raw.hapticEnabled
        : DEFAULT_SETTINGS.hapticEnabled,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean'
        ? raw.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    defaultPerformanceMode:
      raw.defaultPerformanceMode === 'Parlour' ||
      raw.defaultPerformanceMode === 'Stage'
        ? raw.defaultPerformanceMode
        : 'Close-Up',
    defaultExploreClassification:
      raw.defaultExploreClassification === 'local' ? 'local' : 'all',
    defaultRole: raw.defaultRole === 'receiver' ? 'receiver' : 'performer',
    receiverKeepDimmed:
      typeof raw.receiverKeepDimmed === 'boolean'
        ? raw.receiverKeepDimmed
        : DEFAULT_SETTINGS.receiverKeepDimmed,
    preferredTransport:
      raw.preferredTransport === 'websocket' ||
      raw.preferredTransport === 'supabase-realtime' ||
      raw.preferredTransport === 'webrtc'
        ? raw.preferredTransport
        : 'auto',
    autoReconnect:
      typeof raw.autoReconnect === 'boolean'
        ? raw.autoReconnect
        : DEFAULT_SETTINGS.autoReconnect,
  };
}

function normalizeStringArray(raw: unknown, maxLen = 200): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && trimmed.length <= 80 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
        if (out.length >= maxLen) {
          break;
        }
      }
    }
  }
  return out;
}

function normalizeRecentActivity(raw: unknown): RecentActivityEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: RecentActivityEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const effectId = typeof item.effectId === 'string' ? item.effectId.trim() : '';
    const action = item.action;
    const timestamp =
      typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
        ? item.timestamp
        : 0;
    if (
      id &&
      effectId &&
      (action === 'Inspected' || action === 'Configured' || action === 'Prepped') &&
      timestamp > 0
    ) {
      out.push({ id, effectId, action, timestamp });
    }
  }
  return out.sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);
}

function normalizeRoutineStep(raw: unknown): RoutineStep | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const effectId = typeof raw.effectId === 'string' ? raw.effectId.trim() : '';
  if (!id || id.length > 80 || !effectId || effectId.length > 80) {
    return null;
  }
  const cueNote =
    typeof raw.cueNote === 'string' ? raw.cueNote.slice(0, 240) : '';
  return { id, effectId, cueNote };
}

export function normalizeRoutineRecord(raw: unknown): RoutineRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || id.length > 80 || !name || name.length > 80) {
    return null;
  }
  if (!Array.isArray(raw.steps)) {
    return null;
  }

  const venue: RoutineVenue =
    raw.venue === 'Parlour' || raw.venue === 'Stage' ? raw.venue : 'Close-Up';

  const targetMinutes =
    typeof raw.targetMinutes === 'number' && Number.isFinite(raw.targetMinutes)
      ? Math.min(240, Math.max(1, Math.round(raw.targetMinutes)))
      : 10;

  const notes = typeof raw.notes === 'string' ? raw.notes.slice(0, 1000) : '';

  const updatedAt =
    typeof raw.updatedAt === 'number' &&
    Number.isFinite(raw.updatedAt) &&
    raw.updatedAt >= 0
      ? raw.updatedAt
      : 0;

  const steps: RoutineStep[] = [];
  for (const rawStep of raw.steps) {
    const normalizedStep = normalizeRoutineStep(rawStep);
    if (normalizedStep) {
      steps.push(normalizedStep);
      if (steps.length >= 100) {
        break;
      }
    }
  }

  return {
    id,
    name,
    venue,
    targetMinutes,
    notes,
    updatedAt,
    steps,
  };
}

export function normalizeRoutinesList(raw: unknown): RoutineRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: RoutineRecord[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    const normalized = normalizeRoutineRecord(item);
    if (normalized && !seenIds.has(normalized.id)) {
      seenIds.add(normalized.id);
      out.push(normalized);
      if (out.length >= 200) {
        break;
      }
    }
  }
  return out;
}

export function normalizeSavedEffectConfig(
  raw: unknown,
  expectedEffectId?: string,
): SavedEffectConfig | null {
  if (!isRecord(raw)) {
    return null;
  }
  const effectId = typeof raw.effectId === 'string' ? raw.effectId.trim() : '';
  if (
    !effectId ||
    effectId.length > 80 ||
    DANGEROUS_KEYS.has(effectId) ||
    (expectedEffectId !== undefined && effectId !== expectedEffectId)
  ) {
    return null;
  }

  if (!isRecord(raw.values)) {
    return null;
  }

  const values: Record<string, EffectConfigPrimitive> = {};
  for (const key of Object.keys(raw.values)) {
    if (DANGEROUS_KEYS.has(key) || key.length === 0 || key.length > 80) {
      continue;
    }
    const val = raw.values[key];
    if (typeof val === 'string') {
      values[key] = val.slice(0, 500);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      values[key] = val;
    } else if (typeof val === 'boolean') {
      values[key] = val;
    }
  }

  const performerCueNote =
    typeof raw.performerCueNote === 'string'
      ? raw.performerCueNote.slice(0, 1000)
      : '';

  const updatedAt =
    typeof raw.updatedAt === 'number' &&
    Number.isFinite(raw.updatedAt) &&
    raw.updatedAt >= 0
      ? raw.updatedAt
      : 0;

  return {
    effectId,
    values,
    performerCueNote,
    updatedAt,
  };
}

export function normalizeEffectConfigsMap(
  raw: unknown,
): Record<string, SavedEffectConfig> {
  if (!isRecord(raw)) {
    return {};
  }
  const out: Record<string, SavedEffectConfig> = {};
  let count = 0;
  for (const key of Object.keys(raw)) {
    if (DANGEROUS_KEYS.has(key) || key.trim().length === 0 || key.length > 80) {
      continue;
    }
    const normalized = normalizeSavedEffectConfig(raw[key], key);
    if (normalized) {
      out[key] = normalized;
      count += 1;
      if (count >= 200) {
        break;
      }
    }
  }
  return out;
}

export function readSettingsFromStorage(storage?: Storage | null): ApexSettings {
  const target = resolveStorage(storage);
  if (!target) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = target.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    return normalizeSettings(safeJsonParse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettingsToStorage(
  settings: ApexSettings,
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function readQuickStateFromStorage(
  storage?: Storage | null,
): QuickState | null {
  const target = resolveStorage(storage);
  if (!target) {
    return null;
  }
  try {
    const raw = target.getItem(STORAGE_KEYS.QUICK_STATE);
    if (!raw) {
      return null;
    }
    const parsed = safeJsonParse(raw);
    if (!isRecord(parsed)) {
      return null;
    }
    return {
      initialized: parsed.initialized === true,
      favourites: normalizeStringArray(parsed.favourites),
      quickLaunchIds: normalizeStringArray(parsed.quickLaunchIds),
      recentActivity: normalizeRecentActivity(parsed.recentActivity),
    };
  } catch {
    return null;
  }
}

export function writeQuickStateToStorage(
  quickState: QuickState,
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(STORAGE_KEYS.QUICK_STATE, JSON.stringify(quickState));
  } catch {
    // Ignore storage quota errors
  }
}

export function readRoutinesMirror(
  storage?: Storage | null,
): readonly RoutineRecord[] {
  const target = resolveStorage(storage);
  if (!target) {
    return [];
  }
  try {
    const raw = target.getItem(STORAGE_KEYS.ROUTINES);
    if (!raw) {
      return [];
    }
    return normalizeRoutinesList(safeJsonParse(raw));
  } catch {
    return [];
  }
}

export function writeRoutinesMirror(
  routines: readonly RoutineRecord[],
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(STORAGE_KEYS.ROUTINES, JSON.stringify(routines));
  } catch {
    // Ignore storage quota errors
  }
}

export function readEffectConfigsMirror(
  storage?: Storage | null,
): Readonly<Record<string, SavedEffectConfig>> {
  const target = resolveStorage(storage);
  if (!target) {
    return {};
  }
  try {
    const raw = target.getItem(STORAGE_KEYS.EFFECT_CONFIGS);
    if (!raw) {
      return {};
    }
    return normalizeEffectConfigsMap(safeJsonParse(raw));
  } catch {
    return {};
  }
}

export function writeEffectConfigsMirror(
  configs: Readonly<Record<string, SavedEffectConfig>>,
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(STORAGE_KEYS.EFFECT_CONFIGS, JSON.stringify(configs));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStorageScope(
  scope: DataScope,
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }

  if (scope === 'recents') {
    const current = readQuickStateFromStorage(target) ?? createEmptyQuickState(true);
    writeQuickStateToStorage({ ...current, recentActivity: [] }, target);
    return;
  }

  if (scope === 'configs') {
    writeEffectConfigsMirror({}, target);
    return;
  }

  if (scope === 'routines') {
    writeRoutinesMirror([], target);
    return;
  }

  // scope === 'all': preserve initialized: true so defaults do not re-seed on reload
  writeSettingsToStorage({ ...DEFAULT_SETTINGS }, target);
  writeQuickStateToStorage(createEmptyQuickState(true), target);
  writeRoutinesMirror([], target);
  writeEffectConfigsMirror({}, target);
}
