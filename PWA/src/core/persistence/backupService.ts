import {
  clearIndexedDbScope,
  readIndexedDbSnapshot,
  replaceEffectConfigsInIndexedDb,
  replaceRoutinesInIndexedDb,
  writeQuickStateToIndexedDb,
} from './indexedDbAdapter';
import {
  clearStorageScope,
  readEffectConfigsMirror,
  readQuickStateFromStorage,
  readRoutinesMirror,
  readSettingsFromStorage,
  writeEffectConfigsMirror,
  writeQuickStateToStorage,
  writeRoutinesMirror,
  writeSettingsToStorage,
} from './localStorageAdapter';
import { createEmptyQuickState } from './storageKeys';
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

export const MAX_BACKUP_BYTES = 1_048_576;

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findDangerousKey(value: unknown, seen = new Set<unknown>()): string | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  if (seen.has(value)) {
    return null;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findDangerousKey(item, seen);
      if (found) {
        return found;
      }
    }
    return null;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (DANGEROUS_KEYS.has(key)) {
      return key;
    }
    const nested = (value as Record<string, unknown>)[key];
    const found = findDangerousKey(nested, seen);
    if (found) {
      return found;
    }
  }
  return null;
}

export function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function parseBackupJsonText(
  rawText: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (typeof rawText !== 'string') {
    return { ok: false, error: 'Backup input must be a JSON string.' };
  }

  const byteLength = getUtf8ByteLength(rawText);
  if (byteLength > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: `Backup exceeds maximum allowed size of ${MAX_BACKUP_BYTES} bytes.`,
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText, (key, value: unknown) => {
      if (DANGEROUS_KEYS.has(key)) {
        throw new Error(`Unsafe prototype key "${key}" rejected.`);
      }
      return value;
    });
    return { ok: true, value: parsed };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Invalid JSON syntax.';
    return { ok: false, error: message };
  }
}

export async function readAndParseBackupFile(
  file: Pick<File, 'size' | 'text'>,
): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  if (file.size > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: `Backup file exceeds maximum allowed size of ${MAX_BACKUP_BYTES} bytes.`,
    };
  }
  const text = await file.text();
  return parseBackupJsonText(text);
}

function validateSettings(
  raw: unknown,
): { ok: true; data: ApexSettings } | { ok: false; error: string } {
  if (!isPlainRecord(raw)) {
    return { ok: false, error: 'Backup settings must be an object.' };
  }

  if (raw.accent !== 'silver' && raw.accent !== 'violet') {
    return { ok: false, error: 'Invalid settings.accent value.' };
  }
  if (
    raw.dimness !== 'standard' &&
    raw.dimness !== 'low-light' &&
    raw.dimness !== 'ultra-dim'
  ) {
    return { ok: false, error: 'Invalid settings.dimness value.' };
  }
  if (raw.surfaceStyle !== 'glass' && raw.surfaceStyle !== 'solid') {
    return { ok: false, error: 'Invalid settings.surfaceStyle value.' };
  }
  if (typeof raw.hapticEnabled !== 'boolean') {
    return { ok: false, error: 'Invalid settings.hapticEnabled value.' };
  }
  if (typeof raw.soundEnabled !== 'boolean') {
    return { ok: false, error: 'Invalid settings.soundEnabled value.' };
  }
  if (
    raw.defaultPerformanceMode !== 'Close-Up' &&
    raw.defaultPerformanceMode !== 'Parlour' &&
    raw.defaultPerformanceMode !== 'Stage'
  ) {
    return { ok: false, error: 'Invalid settings.defaultPerformanceMode value.' };
  }
  if (
    raw.defaultExploreClassification !== 'all' &&
    raw.defaultExploreClassification !== 'local'
  ) {
    return {
      ok: false,
      error: 'Invalid settings.defaultExploreClassification value.',
    };
  }
  if (raw.defaultRole !== 'performer' && raw.defaultRole !== 'receiver') {
    return { ok: false, error: 'Invalid settings.defaultRole value.' };
  }
  if (typeof raw.receiverKeepDimmed !== 'boolean') {
    return { ok: false, error: 'Invalid settings.receiverKeepDimmed value.' };
  }
  if (
    raw.preferredTransport !== 'auto' &&
    raw.preferredTransport !== 'websocket' &&
    raw.preferredTransport !== 'supabase-realtime' &&
    raw.preferredTransport !== 'webrtc'
  ) {
    return { ok: false, error: 'Invalid settings.preferredTransport value.' };
  }
  if (typeof raw.autoReconnect !== 'boolean') {
    return { ok: false, error: 'Invalid settings.autoReconnect value.' };
  }

  return {
    ok: true,
    data: {
      accent: raw.accent,
      dimness: raw.dimness,
      surfaceStyle: raw.surfaceStyle,
      hapticEnabled: raw.hapticEnabled,
      soundEnabled: raw.soundEnabled,
      defaultPerformanceMode: raw.defaultPerformanceMode,
      defaultExploreClassification: raw.defaultExploreClassification,
      defaultRole: raw.defaultRole,
      receiverKeepDimmed: raw.receiverKeepDimmed,
      preferredTransport: raw.preferredTransport,
      autoReconnect: raw.autoReconnect,
    },
  };
}

function validateIdList(
  raw: unknown,
  fieldName: string,
): { ok: true; data: string[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${fieldName} must be an array.` };
  }
  if (raw.length > 200) {
    return { ok: false, error: `${fieldName} exceeds maximum of 200 entries.` };
  }
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { ok: false, error: `${fieldName} must contain only strings.` };
    }
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > 80) {
      return {
        ok: false,
        error: `${fieldName} entries must be 1–80 characters.`,
      };
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return { ok: true, data: result };
}

function validateRecentActivity(
  raw: unknown,
): { ok: true; data: RecentActivityEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'recentActivity must be an array.' };
  }
  if (raw.length > 200) {
    return { ok: false, error: 'recentActivity exceeds maximum of 200 entries.' };
  }
  const validActions = new Set<RecentActivityAction>([
    'Inspected',
    'Configured',
    'Prepped',
  ]);
  const out: RecentActivityEntry[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) {
      return { ok: false, error: 'Each recentActivity item must be an object.' };
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0 || item.id.length > 80) {
      return { ok: false, error: 'Invalid recentActivity.id.' };
    }
    if (
      typeof item.effectId !== 'string' ||
      item.effectId.trim().length === 0 ||
      item.effectId.length > 80
    ) {
      return { ok: false, error: 'Invalid recentActivity.effectId.' };
    }
    if (
      typeof item.action !== 'string' ||
      !validActions.has(item.action as RecentActivityAction)
    ) {
      return { ok: false, error: 'Invalid recentActivity.action.' };
    }
    if (typeof item.timestamp !== 'number' || !Number.isFinite(item.timestamp) || item.timestamp <= 0) {
      return { ok: false, error: 'Invalid recentActivity.timestamp.' };
    }
    out.push({
      id: item.id.trim(),
      effectId: item.effectId.trim(),
      action: item.action as RecentActivityAction,
      timestamp: item.timestamp,
    });
  }
  return { ok: true, data: out.sort((a, b) => b.timestamp - a.timestamp).slice(0, 30) };
}

function validateRoutines(
  raw: unknown,
): { ok: true; data: RoutineRecord[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'routines must be an array.' };
  }
  if (raw.length > 200) {
    return { ok: false, error: 'routines exceeds maximum of 200 entries.' };
  }

  const validVenues = new Set<RoutineVenue>(['Close-Up', 'Parlour', 'Stage']);
  const out: RoutineRecord[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) {
      return { ok: false, error: 'Each routine must be an object.' };
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0 || item.id.length > 80) {
      return { ok: false, error: 'Invalid routine.id.' };
    }
    if (
      typeof item.name !== 'string' ||
      item.name.trim().length < 1 ||
      item.name.trim().length > 80
    ) {
      return { ok: false, error: 'Routine name must be 1–80 characters.' };
    }
    if (typeof item.venue !== 'string' || !validVenues.has(item.venue as RoutineVenue)) {
      return { ok: false, error: 'Invalid routine.venue.' };
    }
    if (
      typeof item.targetMinutes !== 'number' ||
      !Number.isFinite(item.targetMinutes) ||
      item.targetMinutes < 1 ||
      item.targetMinutes > 240
    ) {
      return { ok: false, error: 'Routine targetMinutes must be 1–240.' };
    }
    if (typeof item.notes !== 'string' || item.notes.length > 1000) {
      return { ok: false, error: 'Routine notes must be <= 1000 characters.' };
    }
    if (typeof item.updatedAt !== 'number' || !Number.isFinite(item.updatedAt) || item.updatedAt < 0) {
      return { ok: false, error: 'Invalid routine.updatedAt.' };
    }
    if (!Array.isArray(item.steps) || item.steps.length > 100) {
      return { ok: false, error: 'Routine steps must be an array of <= 100 steps.' };
    }

    const steps: RoutineStep[] = [];
    for (const rawStep of item.steps) {
      if (!isPlainRecord(rawStep)) {
        return { ok: false, error: 'Each routine step must be an object.' };
      }
      if (
        typeof rawStep.id !== 'string' ||
        rawStep.id.trim().length === 0 ||
        rawStep.id.length > 80
      ) {
        return { ok: false, error: 'Invalid routine step.id.' };
      }
      if (
        typeof rawStep.effectId !== 'string' ||
        rawStep.effectId.trim().length === 0 ||
        rawStep.effectId.length > 80
      ) {
        return { ok: false, error: 'Invalid routine step.effectId.' };
      }
      if (typeof rawStep.cueNote !== 'string' || rawStep.cueNote.length > 240) {
        return { ok: false, error: 'Routine step cueNote must be <= 240 characters.' };
      }
      let triggerType: RoutineTriggerType | undefined;
      if (rawStep.triggerType !== undefined) {
        if (
          rawStep.triggerType !== 'manual' &&
          rawStep.triggerType !== 'timer' &&
          rawStep.triggerType !== 'covert-gesture' &&
          rawStep.triggerType !== 'remote'
        ) {
          return { ok: false, error: 'Invalid routine step triggerType.' };
        }
        triggerType = rawStep.triggerType;
      }
      let delaySeconds: number | undefined;
      if (rawStep.delaySeconds !== undefined) {
        if (
          typeof rawStep.delaySeconds !== 'number' ||
          !Number.isFinite(rawStep.delaySeconds) ||
          rawStep.delaySeconds < 0 ||
          rawStep.delaySeconds > 600
        ) {
          return { ok: false, error: 'Routine step delaySeconds must be 0–600.' };
        }
        delaySeconds = Math.round(rawStep.delaySeconds);
      }
      steps.push({
        id: rawStep.id.trim(),
        effectId: rawStep.effectId.trim(),
        cueNote: rawStep.cueNote,
        ...(triggerType ? { triggerType } : {}),
        ...(delaySeconds !== undefined ? { delaySeconds } : {}),
      });
    }

    out.push({
      id: item.id.trim(),
      name: item.name.trim(),
      venue: item.venue as RoutineVenue,
      targetMinutes: Math.round(item.targetMinutes),
      notes: item.notes,
      updatedAt: item.updatedAt,
      steps,
    });
  }

  return { ok: true, data: out };
}

function validateEffectConfigs(
  raw: unknown,
): { ok: true; data: Record<string, SavedEffectConfig> } | { ok: false; error: string } {
  if (!isPlainRecord(raw)) {
    return { ok: false, error: 'effectConfigs must be an object map.' };
  }

  const out: Record<string, SavedEffectConfig> = {};
  const keys = Object.keys(raw);
  if (keys.length > 200) {
    return { ok: false, error: 'effectConfigs exceeds maximum of 200 entries.' };
  }

  for (const key of keys) {
    if (DANGEROUS_KEYS.has(key) || key.trim().length === 0 || key.length > 80) {
      return { ok: false, error: 'Invalid effectConfigs key.' };
    }
    const entry = raw[key];
    if (!isPlainRecord(entry)) {
      return { ok: false, error: `Invalid config entry for "${key}".` };
    }
    if (entry.effectId !== key) {
      return {
        ok: false,
        error: `Config entry effectId must match key "${key}".`,
      };
    }
    if (typeof entry.performerCueNote !== 'string' || entry.performerCueNote.length > 1000) {
      return { ok: false, error: `Invalid performerCueNote for "${key}".` };
    }
    if (typeof entry.updatedAt !== 'number' || !Number.isFinite(entry.updatedAt) || entry.updatedAt < 0) {
      return { ok: false, error: `Invalid updatedAt for "${key}".` };
    }
    if (!isPlainRecord(entry.values)) {
      return { ok: false, error: `Invalid values map for "${key}".` };
    }

    const cleanValues: Record<string, EffectConfigPrimitive> = {};
    for (const valKey of Object.keys(entry.values)) {
      if (DANGEROUS_KEYS.has(valKey) || valKey.length === 0 || valKey.length > 80) {
        return { ok: false, error: `Invalid config field key "${valKey}".` };
      }
      const fieldVal = entry.values[valKey];
      if (
        typeof fieldVal === 'string' ||
        (typeof fieldVal === 'number' && Number.isFinite(fieldVal)) ||
        typeof fieldVal === 'boolean'
      ) {
        if (typeof fieldVal === 'string' && fieldVal.length > 500) {
          return { ok: false, error: `Config string value "${valKey}" exceeds 500 chars.` };
        }
        cleanValues[valKey] = fieldVal;
      } else {
        return {
          ok: false,
          error: `Config field "${valKey}" must be a primitive string, finite number, or boolean.`,
        };
      }
    }

    out[key] = {
      effectId: key,
      values: cleanValues,
      performerCueNote: entry.performerCueNote,
      updatedAt: entry.updatedAt,
    };
  }

  return { ok: true, data: out };
}

export function validateBackupPayload(
  raw: unknown,
): { ok: true; data: ApexBackupPayload } | { ok: false; error: string } {
  const dangerous = findDangerousKey(raw);
  if (dangerous) {
    return {
      ok: false,
      error: `Unsafe prototype key "${dangerous}" detected in backup payload.`,
    };
  }

  if (!isPlainRecord(raw)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  if (raw.app !== 'apex') {
    return { ok: false, error: 'Backup app identifier must be "apex".' };
  }

  if (raw.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported backup schemaVersion.' };
  }

  const exportedAt =
    typeof raw.exportedAt === 'string' && raw.exportedAt.length > 0 && raw.exportedAt.length <= 64
      ? raw.exportedAt
      : new Date().toISOString();

  const settingsRes = validateSettings(raw.settings);
  if (!settingsRes.ok) {
    return settingsRes;
  }

  const favRes = validateIdList(raw.favourites, 'favourites');
  if (!favRes.ok) {
    return favRes;
  }

  const quickRes = validateIdList(raw.quickLaunchIds, 'quickLaunchIds');
  if (!quickRes.ok) {
    return quickRes;
  }

  const activityRes = validateRecentActivity(raw.recentActivity);
  if (!activityRes.ok) {
    return activityRes;
  }

  const routinesRes = validateRoutines(raw.routines);
  if (!routinesRes.ok) {
    return routinesRes;
  }

  const configsRes = validateEffectConfigs(raw.effectConfigs);
  if (!configsRes.ok) {
    return configsRes;
  }

  return {
    ok: true,
    data: {
      app: 'apex',
      schemaVersion: 1,
      exportedAt,
      settings: settingsRes.data,
      favourites: favRes.data,
      quickLaunchIds: quickRes.data,
      recentActivity: activityRes.data,
      routines: routinesRes.data,
      effectConfigs: configsRes.data,
    },
  };
}

export async function exportBackup(
  options: PersistenceOptions = {},
): Promise<ApexBackupPayload> {
  const settings = readSettingsFromStorage(options.storage);
  const storageQuick = readQuickStateFromStorage(options.storage);
  const idbSnapshot = await readIndexedDbSnapshot(options.idbFactory);

  const quick =
    idbSnapshot?.quickState ?? storageQuick ?? createEmptyQuickState(true);
  const routines = idbSnapshot
    ? idbSnapshot.routines
    : readRoutinesMirror(options.storage);
  const effectConfigs = idbSnapshot
    ? idbSnapshot.effectConfigs
    : readEffectConfigsMirror(options.storage);

  return {
    app: 'apex',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    favourites: [...quick.favourites],
    quickLaunchIds: [...quick.quickLaunchIds],
    recentActivity: [...quick.recentActivity],
    routines: [...routines],
    effectConfigs: { ...effectConfigs },
  };
}

export async function restoreBackup(
  raw: unknown,
  options: PersistenceOptions = {},
): Promise<{ ok: true; data: ApexBackupPayload } | { ok: false; error: string }> {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    const parsed = parseBackupJsonText(raw);
    if (!parsed.ok) {
      return parsed;
    }
    candidate = parsed.value;
  }

  const validated = validateBackupPayload(candidate);
  if (!validated.ok) {
    return validated;
  }

  const payload = validated.data;
  const nextQuickState: QuickState = {
    initialized: true,
    favourites: [...payload.favourites],
    quickLaunchIds: [...payload.quickLaunchIds],
    recentActivity: [...payload.recentActivity],
  };

  writeSettingsToStorage(payload.settings, options.storage);
  writeQuickStateToStorage(nextQuickState, options.storage);
  writeRoutinesMirror(payload.routines, options.storage);
  writeEffectConfigsMirror(payload.effectConfigs, options.storage);

  await Promise.all([
    writeQuickStateToIndexedDb(nextQuickState, options.idbFactory),
    replaceRoutinesInIndexedDb(payload.routines, options.idbFactory),
    replaceEffectConfigsInIndexedDb(payload.effectConfigs, options.idbFactory),
  ]);

  return { ok: true, data: payload };
}

export async function clearScope(
  scope: DataScope,
  options: PersistenceOptions = {},
): Promise<void> {
  let baseQuick = readQuickStateFromStorage(options.storage);
  if (!baseQuick && scope === 'recents') {
    const snapshot = await readIndexedDbSnapshot(options.idbFactory);
    baseQuick = snapshot?.quickState ?? null;
  }
  const currentQuick = baseQuick ?? createEmptyQuickState(true);
  clearStorageScope(scope, options.storage);
  await clearIndexedDbScope(scope, currentQuick, options.idbFactory);
}
