import React, { useEffect, useMemo, useRef, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import {
  formatImplementationStatusLabel,
  getCategoryById,
  getEffectById,
} from '../../core/registry/registryService';
import type {
  EffectConfigField,
  EffectConfigPrimitive,
  EffectDefinition,
} from '../../core/registry/types';
import type { NavigationIntent } from '../../app/navigation';
import { hasLiveModule } from '../../modules/moduleCatalog';
import { ApexIcon } from '../icons/Icons';
import { SheetModal } from './SheetModal';
import { StatusBadge, getEffectStatusTone } from './StatusBadge';

export interface EffectDetailSheetProps {
  readonly effectId: string | null;
  readonly onClose: () => void;
  readonly onNavigate: (intent: NavigationIntent) => void;
  readonly onLaunchPerformance?: (effectId: string) => void;
}

function buildInitialDraft(
  effect: EffectDefinition,
  savedValues?: Readonly<Record<string, EffectConfigPrimitive>>,
): Record<string, EffectConfigPrimitive> {
  const draft: Record<string, EffectConfigPrimitive> = { ...effect.defaultConfig };
  const safeValues =
    savedValues && typeof savedValues === 'object' && !Array.isArray(savedValues)
      ? savedValues
      : null;
  if (safeValues) {
    for (const field of effect.configSchema) {
      if (Object.prototype.hasOwnProperty.call(safeValues, field.key)) {
        draft[field.key] = safeValues[field.key];
      }
    }
  }
  return draft;
}

function sanitizeConfigValues(
  effect: EffectDefinition,
  draft: Record<string, EffectConfigPrimitive>,
): Record<string, EffectConfigPrimitive> {
  const result: Record<string, EffectConfigPrimitive> = {};
  for (const field of effect.configSchema) {
    const raw = draft[field.key] ?? effect.defaultConfig[field.key];
    if (field.type === 'number') {
      const parsed = typeof raw === 'number' ? raw : Number(raw);
      const fallback = Number(effect.defaultConfig[field.key] ?? 0);
      let num = Number.isFinite(parsed) ? parsed : fallback;
      if (field.min !== undefined) {
        num = Math.max(field.min, num);
      }
      if (field.max !== undefined) {
        num = Math.min(field.max, num);
      }
      result[field.key] = num;
    } else if (field.type === 'toggle') {
      result[field.key] = Boolean(raw);
    } else if (field.type === 'select') {
      const str = String(raw ?? '');
      const valid = field.options?.some((opt) => opt.value === str);
      result[field.key] = valid
        ? str
        : String(effect.defaultConfig[field.key] ?? field.options?.[0]?.value ?? '');
    } else {
      const maxLen = field.maxLength ?? 160;
      result[field.key] = String(raw ?? '').slice(0, maxLen);
    }
  }
  return result;
}

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getHonestCapabilityBanner(effect: EffectDefinition): {
  tone: 'ok' | 'attention' | 'neutral';
  text: string;
} {
  if (effect.implementationStatus === 'phase-1-utility') {
    return {
      tone: 'ok',
      text: 'Active in Phase 1 — Live countdown and countup stage rehearsal timer ready for low-light operation.',
    };
  }
  if (effect.implementationStatus === 'live') {
    return {
      tone: 'ok',
      text: 'Live in Phase 2 — Dual Performer/Spectator mode active. Configure defaults below or launch directly.',
    };
  }
  if (effect.capabilityRequirement === 'native-ios') {
    return {
      tone: 'attention',
      text: 'Requires Native iOS Bridge (Phase 5) — iOS Safari does not expose Web Bluetooth or system-level remote hardware hooks. Parameters save locally for future use.',
    };
  }
  if (effect.capabilityRequirement === 'second-device') {
    return {
      tone: 'neutral',
      text: 'Requires Second Device (Phase 4) — Live execution needs a paired Spectator Receiver via Connection Centre. Configure presets and cue notes locally now.',
    };
  }
  if (effect.capabilityRequirement === 'backend') {
    return {
      tone: 'neutral',
      text: 'Requires Backend Relay (Phase 4) — Live spectator URLs require a hosted relay service. Configure presets and cue notes locally now.',
    };
  }
  const targetLabel = effect.targetPhase.replace('phase-', 'Phase ');
  return {
    tone: 'neutral',
    text: `Phase 1 Shell & Config Prep — Your parameters and cue notes save locally. Live interactive trick runtime activates in ${targetLabel}.`,
  };
}

function formatFieldDisplayValue(
  field: EffectConfigField,
  value: EffectConfigPrimitive | undefined,
): string {
  if (value === undefined) {
    return '—';
  }
  if (field.type === 'toggle') {
    return value ? 'Enabled' : 'Off';
  }
  if (field.type === 'select' && field.options) {
    const match = field.options.find((opt) => opt.value === String(value));
    return match ? match.label : String(value);
  }
  return String(value) || '—';
}

export function EffectDetailSheet({
  effectId,
  onClose,
  onNavigate,
  onLaunchPerformance,
}: EffectDetailSheetProps): React.ReactElement | null {
  const {
    settings,
    favourites,
    quickLaunchIds,
    routines,
    effectConfigs,
    toggleFavourite,
    toggleQuickLaunch,
    recordActivity,
    saveEffectConfig,
    resetEffectConfig,
    addEffectToRoutine,
  } = useAppStore();

  const effect = effectId ? getEffectById(effectId) : undefined;
  const category = effect ? getCategoryById(effect.category) : undefined;
  const savedConfig = effect ? effectConfigs[effect.id] : undefined;

  const [mode, setMode] = useState<'details' | 'prep'>('details');
  const [draftValues, setDraftValues] = useState<
    Record<string, EffectConfigPrimitive>
  >({});
  const [draftCueNote, setDraftCueNote] = useState<string>('');
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>('');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [routineNotice, setRoutineNotice] = useState<string | null>(null);

  // Live Rehearsal / Stage Cue Timer State
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [prepTargetMinutes, setPrepTargetMinutes] = useState<number>(5);

  const lastInspectedRef = useRef<string | null>(null);
  const prevAlertRef = useRef<'none' | 'warning' | 'expired'>('none');
  const effectConfigsRef = useRef(effectConfigs);
  effectConfigsRef.current = effectConfigs;
  const recordActivityRef = useRef(recordActivity);
  recordActivityRef.current = recordActivity;

  const activeEffectId = effect?.id ?? null;

  // Reset sheet state only when opening or switching to a different effect
  useEffect(() => {
    const currentEffect = activeEffectId
      ? getEffectById(activeEffectId)
      : undefined;
    if (!currentEffect) {
      lastInspectedRef.current = null;
      setTimerRunning(false);
      return;
    }

    const latestSaved = effectConfigsRef.current[currentEffect.id];
    const latestValues =
      latestSaved && typeof latestSaved.values === 'object'
        ? latestSaved.values
        : undefined;

    setMode('details');
    setFeedbackNotice(null);
    setRoutineNotice(null);
    setTimerRunning(false);
    setElapsedSeconds(0);
    prevAlertRef.current = 'none';

    const initialDraft = buildInitialDraft(currentEffect, latestValues);
    setDraftValues(initialDraft);
    setDraftCueNote(latestSaved?.performerCueNote ?? '');

    const rawMinutes = Number(
      initialDraft.targetMinutes ?? currentEffect.defaultConfig.targetMinutes ?? 5,
    );
    setPrepTargetMinutes(
      Number.isFinite(rawMinutes) ? Math.min(120, Math.max(1, rawMinutes)) : 5,
    );

    if (lastInspectedRef.current !== currentEffect.id) {
      lastInspectedRef.current = currentEffect.id;
      recordActivityRef.current(currentEffect.id, 'Inspected');
    }
  }, [activeEffectId]);

  // Keep default routine selector synchronized when routines list changes
  useEffect(() => {
    if (routines.length === 0) {
      setSelectedRoutineId('');
      return;
    }
    const stillExists = routines.some((r) => r.id === selectedRoutineId);
    if (!stillExists) {
      setSelectedRoutineId(routines[0].id);
    }
  }, [routines, selectedRoutineId]);

  const isStageTimer = effect?.id === 'stage-cue-rehearsal-timer';
  const countDirection =
    isStageTimer && draftValues.countDirection === 'countup'
      ? 'countup'
      : 'countdown';
  const warningThresholdSec = useMemo(() => {
    if (!isStageTimer) {
      return 0;
    }
    const val = Number(
      draftValues.warningSecondsRemaining ??
        effect?.defaultConfig.warningSecondsRemaining ??
        60,
    );
    return Number.isFinite(val) ? Math.min(300, Math.max(10, val)) : 60;
  }, [isStageTimer, draftValues.warningSecondsRemaining, effect]);

  const totalTargetSec = prepTargetMinutes * 60;
  const remainingSec = Math.max(0, totalTargetSec - elapsedSeconds);

  const timerAlertState: 'none' | 'warning' | 'expired' = useMemo(() => {
    if (!isStageTimer) {
      return 'none';
    }
    if (countDirection === 'countdown') {
      if (remainingSec === 0) {
        return 'expired';
      }
      if (remainingSec <= warningThresholdSec) {
        return 'warning';
      }
      return 'none';
    }
    if (elapsedSeconds >= totalTargetSec) {
      return 'expired';
    }
    if (totalTargetSec - elapsedSeconds <= warningThresholdSec) {
      return 'warning';
    }
    return 'none';
  }, [
    isStageTimer,
    countDirection,
    remainingSec,
    warningThresholdSec,
    elapsedSeconds,
    totalTargetSec,
  ]);

  // Live interval for Prep View rehearsal stopwatch / stage timer
  useEffect(() => {
    if (!timerRunning || mode !== 'prep' || !effect) {
      return;
    }

    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (isStageTimer && countDirection === 'countdown' && next >= totalTargetSec) {
          setTimerRunning(false);
          return totalTargetSec;
        }
        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(id);
    };
  }, [timerRunning, mode, effect, isStageTimer, countDirection, totalTargetSec]);

  // Subtle cue pulse feedback when crossing warning/expired thresholds
  useEffect(() => {
    if (mode !== 'prep' || !isStageTimer) {
      prevAlertRef.current = 'none';
      return;
    }
    if (
      timerAlertState !== 'none' &&
      timerAlertState !== prevAlertRef.current &&
      timerRunning
    ) {
      triggerFeedback('warning', settings);
    }
    prevAlertRef.current = timerAlertState;
  }, [timerAlertState, timerRunning, mode, isStageTimer, settings]);

  if (!effect) {
    return null;
  }

  const isFavourite = favourites.includes(effect.id);
  const isPinned = quickLaunchIds.includes(effect.id);
  const statusLabel = formatImplementationStatusLabel(
    effect.implementationStatus,
    effect.targetPhase,
    effect.capabilityRequirement,
  );
  const statusTone = getEffectStatusTone(
    effect.implementationStatus,
    effect.capabilityRequirement,
  );
  const honestyBanner = getHonestCapabilityBanner(effect);

  const handleFieldChange = (
    key: string,
    value: EffectConfigPrimitive,
  ): void => {
    setDraftValues((prev) => ({ ...prev, [key]: value }));
    if (isStageTimer && key === 'targetMinutes') {
      const n = Number(value);
      if (Number.isFinite(n)) {
        setPrepTargetMinutes(Math.min(120, Math.max(1, Math.round(n))));
      }
    }
    setFeedbackNotice(null);
  };

  const handleSaveConfig = (event: React.FormEvent): void => {
    event.preventDefault();
    const sanitized = sanitizeConfigValues(effect, draftValues);
    setDraftValues(sanitized);
    saveEffectConfig(effect.id, sanitized, draftCueNote);
    triggerFeedback('confirm', settings);
    setFeedbackNotice('Configuration saved locally.');
  };

  const handleResetDefaults = (): void => {
    resetEffectConfig(effect.id);
    const defaults = { ...effect.defaultConfig };
    setDraftValues(defaults);
    setDraftCueNote('');
    if (isStageTimer) {
      const defaultMin = Number(defaults.targetMinutes ?? 5);
      setPrepTargetMinutes(
        Number.isFinite(defaultMin) ? Math.min(120, Math.max(1, defaultMin)) : 5,
      );
    }
    triggerFeedback('tap', settings);
    setFeedbackNotice('Defaults restored.');
  };

  const handleAddToRoutine = (): void => {
    const targetRoutine = routines.find((r) => r.id === selectedRoutineId);
    if (!targetRoutine) {
      return;
    }
    addEffectToRoutine(targetRoutine.id, effect.id, draftCueNote);
    triggerFeedback('confirm', settings);
    setRoutineNotice(`Added to "${targetRoutine.name}".`);
  };

  const handleCreateRoutineWithEffect = (): void => {
    triggerFeedback('tap', settings);
    onClose();
    onNavigate({
      tab: 'routines',
      createNew: true,
      initialEffectId: effect.id,
    });
  };

  const handleLaunchPrep = (): void => {
    triggerFeedback('tap', settings);
    recordActivity(effect.id, 'Prepped');
    setElapsedSeconds(0);
    setTimerRunning(false);
    setMode('prep');
  };

  const subtitleParts = [
    effect.moduleNumber ? `Module ${effect.moduleNumber}` : null,
    category?.title ?? effect.category,
  ].filter(Boolean);

  return (
    <SheetModal
      open={Boolean(effect)}
      onClose={onClose}
      title={effect.name}
      subtitle={subtitleParts.join(' · ')}
      headerRight={
        <div className="apex-row-start" style={{ gap: '4px' }}>
          <button
            type="button"
            className="apex-icon-btn"
            data-active={isPinned ? 'true' : 'false'}
            aria-pressed={isPinned}
            aria-label={isPinned ? 'Unpin from Quick Launch' : 'Pin to Quick Launch'}
            onClick={() => {
              toggleQuickLaunch(effect.id);
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name={isPinned ? 'pin-filled' : 'pin'} size={19} />
          </button>
          <button
            type="button"
            className="apex-icon-btn"
            data-active={isFavourite ? 'true' : 'false'}
            aria-pressed={isFavourite}
            aria-label={isFavourite ? 'Remove from Favourites' : 'Add to Favourites'}
            onClick={() => {
              toggleFavourite(effect.id);
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name={isFavourite ? 'star-filled' : 'star'} size={19} />
          </button>
        </div>
      }
      footer={
        mode === 'details' ? (
          hasLiveModule(effect.id) && onLaunchPerformance ? (
            <div className="apex-grid-2">
              <button
                type="button"
                className="apex-btn apex-btn-secondary"
                onClick={handleLaunchPrep}
              >
                <ApexIcon name="clock" size={16} />
                <span>Prep View</span>
              </button>
              <button
                type="button"
                className="apex-btn apex-btn-primary"
                onClick={() => {
                  triggerFeedback('tap', settings);
                  onLaunchPerformance(effect.id);
                }}
              >
                <ApexIcon name="play" size={16} />
                <span>Launch Module</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="apex-btn apex-btn-primary apex-btn-full"
              onClick={handleLaunchPrep}
            >
              <ApexIcon name="play" size={17} />
              <span>
                {isStageTimer ? 'Launch Stage Cue Timer' : 'Launch Prep View'}
              </span>
            </button>
          )
        ) : (
          <button
            type="button"
            className="apex-btn apex-btn-secondary apex-btn-full"
            onClick={() => {
              setTimerRunning(false);
              setMode('details');
              triggerFeedback('tap', settings);
            }}
          >
            <span>Back to Details</span>
          </button>
        )
      }
    >
      {mode === 'details' ? (
        <div className="apex-stack-md">
          {/* Status & Classification Badges */}
          <div className="apex-row-start apex-wrap" style={{ gap: '8px' }}>
            <StatusBadge label={statusLabel} tone={statusTone} dot />
            <StatusBadge
              label={effect.classification === 'local' ? 'Local' : 'Connected'}
              tone={effect.classification === 'local' ? 'neutral' : 'accent'}
            />
            {savedConfig ? (
              <StatusBadge label="Configured" tone="accent" />
            ) : null}
          </div>

          {/* Honest Capability Banner */}
          <div className="apex-banner" data-tone={honestyBanner.tone}>
            <ApexIcon
              name={
                honestyBanner.tone === 'ok'
                  ? 'check'
                  : honestyBanner.tone === 'attention'
                    ? 'warning'
                    : 'sliders'
              }
              size={18}
            />
            <span>{honestyBanner.text}</span>
          </div>

          <p className="apex-body-sm" style={{ color: 'var(--text-primary)' }}>
            {effect.shortDescription}
          </p>

          {/* Quick Actions (Favourite & Quick Launch) */}
          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              aria-pressed={isFavourite}
              onClick={() => {
                toggleFavourite(effect.id);
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name={isFavourite ? 'star-filled' : 'star'} size={17} />
              <span>{isFavourite ? 'Favourited' : 'Favourite'}</span>
            </button>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              aria-pressed={isPinned}
              onClick={() => {
                toggleQuickLaunch(effect.id);
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name={isPinned ? 'pin-filled' : 'pin'} size={17} />
              <span>{isPinned ? 'Pinned' : 'Pin Quick Launch'}</span>
            </button>
          </div>

          {/* Performer Instructions */}
          <section aria-label="Performer instructions">
            <div className="apex-section-header">
              <h3 className="apex-section-title">Performer Instructions</h3>
            </div>
            <div className="apex-card">
              <ol className="apex-instruction-list">
                {effect.performerInstructions.map((step, index) => (
                  <li key={`${effect.id}-inst-${index}`}>{step}</li>
                ))}
              </ol>
            </div>
          </section>

          {/* Configuration & Performer Notes Form */}
          <section aria-label="Configuration and performer notes">
            <div className="apex-section-header">
              <h3 className="apex-section-title">Configuration & Performer Notes</h3>
              {savedConfig ? (
                <span className="apex-section-meta">Saved locally</span>
              ) : null}
            </div>
            <form className="apex-card apex-stack-md" onSubmit={handleSaveConfig}>
              {effect.configSchema.map((field) => {
                const currentValue =
                  draftValues[field.key] ?? effect.defaultConfig[field.key];
                const inputId = `cfg-${effect.id}-${field.key}`;

                if (field.type === 'toggle') {
                  const checked = Boolean(currentValue);
                  return (
                    <div key={field.key} className="apex-row">
                      <div className="apex-flex-1">
                        <label htmlFor={inputId} className="apex-field-label">
                          {field.label}
                        </label>
                        {field.description ? (
                          <p className="apex-field-hint" style={{ margin: '2px 0 0' }}>
                            {field.description}
                          </p>
                        ) : null}
                      </div>
                      <button
                        id={inputId}
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        className="apex-switch"
                        onClick={() => {
                          handleFieldChange(field.key, !checked);
                          triggerFeedback('tap', settings);
                        }}
                      >
                        <span className="apex-switch-track">
                          <span className="apex-switch-thumb" />
                        </span>
                      </button>
                    </div>
                  );
                }

                if (field.type === 'select') {
                  return (
                    <div key={field.key} className="apex-field">
                      <label htmlFor={inputId} className="apex-field-label">
                        {field.label}
                      </label>
                      <select
                        id={inputId}
                        className="apex-select"
                        value={String(currentValue ?? '')}
                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {field.description ? (
                        <span className="apex-field-hint">{field.description}</span>
                      ) : null}
                    </div>
                  );
                }

                if (field.type === 'number') {
                  return (
                    <div key={field.key} className="apex-field">
                      <label htmlFor={inputId} className="apex-field-label">
                        {field.label}
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        className="apex-input apex-tabular"
                        min={field.min}
                        max={field.max}
                        value={String(currentValue ?? '')}
                        onChange={(e) =>
                          handleFieldChange(
                            field.key,
                            e.target.value === '' ? '' : Number(e.target.value),
                          )
                        }
                      />
                      {field.description ? (
                        <span className="apex-field-hint">{field.description}</span>
                      ) : null}
                    </div>
                  );
                }

                return (
                  <div key={field.key} className="apex-field">
                    <label htmlFor={inputId} className="apex-field-label">
                      {field.label}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      className="apex-input"
                      maxLength={field.maxLength ?? 160}
                      value={String(currentValue ?? '')}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    />
                    {field.description ? (
                      <span className="apex-field-hint">{field.description}</span>
                    ) : null}
                  </div>
                );
              })}

              <div className="apex-field">
                <label
                  htmlFor={`cfg-${effect.id}-cueNote`}
                  className="apex-field-label"
                >
                  Performer Cue Note
                </label>
                <textarea
                  id={`cfg-${effect.id}-cueNote`}
                  className="apex-textarea"
                  maxLength={1000}
                  placeholder="Optional patter opener, pocket index, or transition cue..."
                  value={draftCueNote}
                  onChange={(e) => {
                    setDraftCueNote(e.target.value);
                    setFeedbackNotice(null);
                  }}
                />
              </div>

              {feedbackNotice ? (
                <p
                  className="apex-caption"
                  style={{ color: 'var(--status-ok)' }}
                  role="status"
                >
                  {feedbackNotice}
                </p>
              ) : null}

              <div className="apex-grid-2">
                <button type="submit" className="apex-btn apex-btn-primary">
                  <ApexIcon name="check" size={16} />
                  <span>Save Config</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-ghost"
                  onClick={handleResetDefaults}
                >
                  <ApexIcon name="refresh" size={16} />
                  <span>Reset Defaults</span>
                </button>
              </div>
            </form>
          </section>

          {/* Add to Routine */}
          <section aria-label="Add to routine">
            <div className="apex-section-header">
              <h3 className="apex-section-title">Routine Integration</h3>
            </div>
            <div className="apex-card apex-stack-sm">
              {routines.length > 0 ? (
                <>
                  <div className="apex-field">
                    <label
                      htmlFor={`routine-select-${effect.id}`}
                      className="apex-field-label"
                    >
                      Add to Saved Routine
                    </label>
                    <div className="apex-row" style={{ gap: '8px' }}>
                      <select
                        id={`routine-select-${effect.id}`}
                        className="apex-select apex-flex-1"
                        value={selectedRoutineId}
                        onChange={(e) => {
                          setSelectedRoutineId(e.target.value);
                          setRoutineNotice(null);
                        }}
                      >
                        {routines.map((routine) => (
                          <option key={routine.id} value={routine.id}>
                            {routine.name} ({routine.steps.length} steps)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="apex-btn apex-btn-secondary"
                        onClick={handleAddToRoutine}
                      >
                        <ApexIcon name="plus" size={16} />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                  {routineNotice ? (
                    <div className="apex-row">
                      <span
                        className="apex-caption"
                        style={{ color: 'var(--status-ok)' }}
                        role="status"
                      >
                        {routineNotice}
                      </span>
                      <button
                        type="button"
                        className="apex-btn apex-btn-ghost"
                        style={{ minHeight: '36px', padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => {
                          onClose();
                          onNavigate({
                            tab: 'routines',
                            routineId: selectedRoutineId,
                          });
                        }}
                      >
                        Open Routine
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="apex-stack-sm">
                  <p className="apex-body-sm">
                    No routines created yet. Start a routine with this effect pre-attached.
                  </p>
                  <button
                    type="button"
                    className="apex-btn apex-btn-secondary apex-btn-full"
                    onClick={handleCreateRoutineWithEffect}
                  >
                    <ApexIcon name="plus" size={16} />
                    <span>Create Routine with This Effect</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Prep / Cue Card & Live Rehearsal Timer Mode */
        <div className="apex-stack-md">
          <div
            className="apex-banner"
            data-tone={isStageTimer ? 'ok' : 'neutral'}
          >
            <ApexIcon name={isStageTimer ? 'clock' : 'sparkles'} size={18} />
            <span>
              {isStageTimer
                ? 'Phase 1 Utility — Live low-light rehearsal & stage cue timer active.'
                : `Phase 1 Prep & Cue View — Live effect engine activates in ${effect.targetPhase.replace('phase-', 'Phase ')}.`}
            </span>
          </div>

          <div
            className="apex-prep-timer"
            data-alert={isStageTimer ? timerAlertState : 'none'}
          >
            <span className="apex-caption">
              {isStageTimer
                ? countDirection === 'countdown'
                  ? `Stage Countdown (${prepTargetMinutes} min target)`
                  : `Stage Countup (${prepTargetMinutes} min target)`
                : 'Rehearsal Delivery Stopwatch'}
            </span>
            <div className="apex-prep-digits" aria-live="polite">
              {isStageTimer && countDirection === 'countdown'
                ? formatTimerClock(remainingSec)
                : formatTimerClock(elapsedSeconds)}
            </div>

            {isStageTimer ? (
              <div className="apex-row-start" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="apex-btn apex-btn-ghost"
                  aria-label="Decrease target minutes"
                  onClick={() => {
                    setPrepTargetMinutes((prev) => Math.max(1, prev - 1));
                    setElapsedSeconds(0);
                    setTimerRunning(false);
                    triggerFeedback('tap', settings);
                  }}
                >
                  -1m
                </button>
                <span className="apex-caption apex-tabular">
                  Target: {prepTargetMinutes}m · Warn ≤ {warningThresholdSec}s
                </span>
                <button
                  type="button"
                  className="apex-btn apex-btn-ghost"
                  aria-label="Increase target minutes"
                  onClick={() => {
                    setPrepTargetMinutes((prev) => Math.min(120, prev + 1));
                    setElapsedSeconds(0);
                    setTimerRunning(false);
                    triggerFeedback('tap', settings);
                  }}
                >
                  +1m
                </button>
              </div>
            ) : null}

            <div className="apex-grid-2" style={{ width: '100%' }}>
              <button
                type="button"
                className="apex-btn apex-btn-primary"
                onClick={() => {
                  if (
                    isStageTimer &&
                    countDirection === 'countdown' &&
                    remainingSec === 0
                  ) {
                    setElapsedSeconds(0);
                  }
                  setTimerRunning((prev) => !prev);
                  triggerFeedback('tap', settings);
                }}
              >
                <ApexIcon name="play" size={16} />
                <span>{timerRunning ? 'Pause Timer' : 'Start Timer'}</span>
              </button>
              <button
                type="button"
                className="apex-btn apex-btn-secondary"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSeconds(0);
                  triggerFeedback('tap', settings);
                }}
              >
                <ApexIcon name="refresh" size={16} />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {draftCueNote.trim() ? (
            <section aria-label="Performer cue note">
              <div className="apex-section-header">
                <h3 className="apex-section-title">Your Cue Note</h3>
              </div>
              <div className="apex-card">
                <p
                  className="apex-body-sm"
                  style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}
                >
                  {draftCueNote}
                </p>
              </div>
            </section>
          ) : null}

          <section aria-label="Configured parameters">
            <div className="apex-section-header">
              <h3 className="apex-section-title">Configured Parameters</h3>
            </div>
            <div className="apex-group">
              {effect.configSchema.map((field) => (
                <div key={field.key} className="apex-list-row">
                  <span className="apex-body-sm">{field.label}</span>
                  <span
                    className="apex-body-sm apex-tabular"
                    style={{ color: 'var(--text-primary)', fontWeight: 500 }}
                  >
                    {formatFieldDisplayValue(
                      field,
                      draftValues[field.key] ?? effect.defaultConfig[field.key],
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Rehearsal checklist">
            <div className="apex-section-header">
              <h3 className="apex-section-title">Rehearsal Checklist</h3>
            </div>
            <div className="apex-card">
              <ol className="apex-instruction-list">
                {effect.performerInstructions.map((step, index) => (
                  <li key={`${effect.id}-prep-${index}`}>{step}</li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      )}
    </SheetModal>
  );
}
