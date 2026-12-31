import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RoutinesViewProps } from '../../app/navigation';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type {
  RoutineTriggerType,
  RoutineVenue,
} from '../../core/persistence/types';
import {
  getAllEffects,
  getCategoryById,
  getEffectById,
} from '../../core/registry/registryService';
import { hasLiveModule } from '../../modules/moduleCatalog';
import { SheetModal } from '../../ui/components/SheetModal';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

const VENUES: readonly RoutineVenue[] = ['Close-Up', 'Parlour', 'Stage'];

function formatRehearsalClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RoutinesView({
  navigationIntent,
  onOpenEffect,
  onLaunchPerformance,
}: RoutinesViewProps): React.ReactElement {
  const {
    settings,
    routines,
    effectConfigs,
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
  } = useAppStore();

  const allEffects = useMemo(() => getAllEffects(), []);

  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null);
  const [formModalMode, setFormModalMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [pendingInitialEffectId, setPendingInitialEffectId] = useState<string | null>(null);

  // Create / Edit Form Draft
  const [draftName, setDraftName] = useState<string>('');
  const [draftVenue, setDraftVenue] = useState<RoutineVenue>(
    settings.defaultPerformanceMode,
  );
  const [draftMinutes, setDraftMinutes] = useState<string>('10');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Add Step Picker
  const [pickerEffectId, setPickerEffectId] = useState<string>(
    allEffects[0]?.id ?? '',
  );
  const [pickerCueNote, setPickerCueNote] = useState<string>('');
  const [pickerTriggerType, setPickerTriggerType] =
    useState<RoutineTriggerType>('manual');
  const [pickerDelaySec, setPickerDelaySec] = useState<string>('0');

  // Delete Confirmation Modal
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState<boolean>(false);

  // Cue Sheet Rehearsal Mode
  const [rehearsalOpen, setRehearsalOpen] = useState<boolean>(false);
  const [rehearsalStepIndex, setRehearsalStepIndex] = useState<number>(0);
  const [rehearsalRunning, setRehearsalRunning] = useState<boolean>(false);
  const [rehearsalSeconds, setRehearsalSeconds] = useState<number>(0);

  const lastConsumedIntentIdRef = useRef<number | null>(null);

  const openCreateModal = (initialEffectId?: string): void => {
    setDraftName('');
    setDraftVenue(settings.defaultPerformanceMode);
    setDraftMinutes('10');
    setDraftNotes('');
    setFormError(null);
    setPendingInitialEffectId(initialEffectId ?? null);
    setFormModalMode('create');
  };

  // Consume NavigationIntent once by id
  useEffect(() => {
    if (!navigationIntent || navigationIntent.intent.tab !== 'routines') {
      return;
    }
    if (navigationIntent.id === lastConsumedIntentIdRef.current) {
      return;
    }
    lastConsumedIntentIdRef.current = navigationIntent.id;

    const { intent } = navigationIntent;
    if (intent.createNew) {
      setSelectedRoutineId(null);
      setRehearsalOpen(false);
      openCreateModal(intent.initialEffectId);
      return;
    }
    if (intent.routineId) {
      setFormModalMode('closed');
      setRehearsalOpen(false);
      setSelectedRoutineId(intent.routineId);
    }
  });

  const selectedRoutine = useMemo(
    () => routines.find((r) => r.id === selectedRoutineId) ?? null,
    [routines, selectedRoutineId],
  );

  // Clear selection if selected routine was deleted or cleared
  useEffect(() => {
    if (selectedRoutineId && !selectedRoutine) {
      setSelectedRoutineId(null);
      setRehearsalOpen(false);
      setDeleteConfirmOpen(false);
    }
  }, [selectedRoutineId, selectedRoutine]);

  // Keep rehearsal timer ticking when active
  useEffect(() => {
    if (!rehearsalOpen || !rehearsalRunning) {
      return;
    }
    const id = window.setInterval(() => {
      setRehearsalSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [rehearsalOpen, rehearsalRunning]);

  // Clamp rehearsal step index if steps change
  useEffect(() => {
    if (!selectedRoutine || selectedRoutine.steps.length === 0) {
      setRehearsalStepIndex(0);
      return;
    }
    if (rehearsalStepIndex >= selectedRoutine.steps.length) {
      setRehearsalStepIndex(selectedRoutine.steps.length - 1);
    }
  }, [selectedRoutine, rehearsalStepIndex]);

  const openEditModal = (): void => {
    if (!selectedRoutine) {
      return;
    }
    setDraftName(selectedRoutine.name);
    setDraftVenue(selectedRoutine.venue);
    setDraftMinutes(String(selectedRoutine.targetMinutes));
    setDraftNotes(selectedRoutine.notes);
    setFormError(null);
    setPendingInitialEffectId(null);
    setFormModalMode('edit');
  };

  const handleSaveRoutineForm = (event: React.FormEvent): void => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (trimmed.length < 1 || trimmed.length > 80) {
      setFormError('Routine name must be between 1 and 80 characters.');
      triggerFeedback('warning', settings);
      return;
    }

    const parsedMinutes = Number(draftMinutes);
    if (!Number.isFinite(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 240) {
      setFormError('Target duration must be between 1 and 240 minutes.');
      triggerFeedback('warning', settings);
      return;
    }

    if (draftNotes.length > 1000) {
      setFormError('Notes must be 1000 characters or fewer.');
      triggerFeedback('warning', settings);
      return;
    }

    if (formModalMode === 'create') {
      const created = createRoutine({
        name: trimmed,
        venue: draftVenue,
        targetMinutes: Math.round(parsedMinutes),
        notes: draftNotes,
        initialEffectId: pendingInitialEffectId ?? undefined,
      });
      setSelectedRoutineId(created.id);
      setFormModalMode('closed');
      setPendingInitialEffectId(null);
      triggerFeedback('confirm', settings);
      return;
    }

    if (formModalMode === 'edit' && selectedRoutine) {
      updateRoutine(selectedRoutine.id, {
        name: trimmed,
        venue: draftVenue,
        targetMinutes: Math.round(parsedMinutes),
        notes: draftNotes,
      });
      setFormModalMode('closed');
      triggerFeedback('confirm', settings);
    }
  };

  const handleAddStep = (event: React.FormEvent): void => {
    event.preventDefault();
    if (!selectedRoutine || !pickerEffectId) {
      return;
    }
    const parsedDelay = Number(pickerDelaySec);
    addEffectToRoutine(
      selectedRoutine.id,
      pickerEffectId,
      pickerCueNote,
      pickerTriggerType,
      Number.isFinite(parsedDelay) ? parsedDelay : 0,
    );
    setPickerCueNote('');
    setPickerTriggerType('manual');
    setPickerDelaySec('0');
    triggerFeedback('confirm', settings);
  };

  const handleStartRehearsal = (): void => {
    if (!selectedRoutine || selectedRoutine.steps.length === 0) {
      return;
    }
    setRehearsalStepIndex(0);
    setRehearsalSeconds(0);
    setRehearsalRunning(true);
    setRehearsalOpen(true);
    triggerFeedback('tap', settings);
  };

  const preAttachedEffect = pendingInitialEffectId
    ? getEffectById(pendingInitialEffectId)
    : undefined;

  const rehearsalStep =
    selectedRoutine && selectedRoutine.steps.length > 0
      ? selectedRoutine.steps[rehearsalStepIndex]
      : undefined;
  const rehearsalEffect = rehearsalStep
    ? getEffectById(rehearsalStep.effectId)
    : undefined;
  const rehearsalSavedConfig = rehearsalEffect
    ? effectConfigs[rehearsalEffect.id]
    : undefined;

  return (
    <div className="apex-stack-lg">
      {!selectedRoutine ? (
        <>
          <header className="apex-page-header">
            <div>
              <h1 className="apex-page-title">Routines</h1>
              <p className="apex-page-subtitle">
                Build setlists, transition cues &amp; cue-sheet rehearsals
              </p>
            </div>
            <button
              type="button"
              className="apex-btn apex-btn-primary"
              onClick={() => {
                openCreateModal();
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name="plus" size={16} />
              <span>New Routine</span>
            </button>
          </header>

          {routines.length > 0 ? (
            <section aria-label="Saved routines">
              <div className="apex-section-header">
                <h2 className="apex-section-title">Saved Routines</h2>
                <span className="apex-section-meta">
                  {routines.length} total
                </span>
              </div>

              <div className="apex-group">
                {routines.map((routine) => (
                  <button
                    key={routine.id}
                    type="button"
                    className="apex-list-row apex-list-row-interactive"
                    onClick={() => {
                      setSelectedRoutineId(routine.id);
                      triggerFeedback('tap', settings);
                    }}
                  >
                    <div className="apex-row-start apex-flex-1">
                      <span className="apex-icon-tile">
                        <ApexIcon name="routines" size={18} />
                      </span>
                      <div className="apex-flex-1">
                        <div className="apex-row-start apex-wrap" style={{ gap: '6px' }}>
                          <span className="apex-title-sm">{routine.name}</span>
                          <StatusBadge label={routine.venue} tone="neutral" />
                        </div>
                        <p className="apex-caption">
                          {routine.steps.length} step
                          {routine.steps.length === 1 ? '' : 's'} ·{' '}
                          {routine.targetMinutes} min target
                        </p>
                      </div>
                    </div>
                    <ApexIcon name="chevron-right" size={16} />
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="apex-card apex-stack-md">
              <div className="apex-row-start">
                <span className="apex-icon-tile">
                  <ApexIcon name="layers" size={18} />
                </span>
                <div>
                  <h2 className="apex-title-sm">No Routines Saved Yet</h2>
                  <p className="apex-caption">
                    Store your set order and transition notes locally in IndexedDB.
                  </p>
                </div>
              </div>
              <div className="apex-grid-2">
                <button
                  type="button"
                  className="apex-btn apex-btn-primary"
                  onClick={() => {
                    openCreateModal();
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="plus" size={16} />
                  <span>New Routine</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  onClick={() => {
                    loadSampleRoutines();
                    triggerFeedback('confirm', settings);
                  }}
                >
                  <ApexIcon name="sparkles" size={16} />
                  <span>Load Sample Set</span>
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Routine Detail & Step Organiser */
        <>
          <div className="apex-stack-sm">
            <div className="apex-row">
              <button
                type="button"
                className="apex-btn apex-btn-ghost"
                style={{ minHeight: '40px', padding: '6px 12px' }}
                onClick={() => {
                  setSelectedRoutineId(null);
                  triggerFeedback('tap', settings);
                }}
              >
                <span>All Routines</span>
              </button>

              <div className="apex-row-start" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  style={{ minHeight: '40px', padding: '6px 12px' }}
                  onClick={() => {
                    const copy = duplicateRoutine(selectedRoutine.id);
                    if (copy) {
                      setSelectedRoutineId(copy.id);
                    }
                    triggerFeedback('confirm', settings);
                  }}
                >
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  style={{ minHeight: '40px', padding: '6px 12px' }}
                  onClick={() => {
                    openEditModal();
                    triggerFeedback('tap', settings);
                  }}
                >
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-danger"
                  style={{ minHeight: '40px', padding: '6px 12px' }}
                  aria-label="Delete routine"
                  onClick={() => {
                    setDeleteConfirmOpen(true);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="trash" size={16} />
                </button>
              </div>
            </div>

            <div className="apex-card apex-stack-sm">
              <div className="apex-row" style={{ alignItems: 'flex-start' }}>
                <div className="apex-flex-1">
                  <h1 className="apex-page-title" style={{ fontSize: '1.35rem' }}>
                    {selectedRoutine.name}
                  </h1>
                  <div
                    className="apex-row-start apex-wrap"
                    style={{ gap: '6px', marginTop: '8px' }}
                  >
                    <StatusBadge label={selectedRoutine.venue} tone="accent" />
                    <StatusBadge
                      label={`${selectedRoutine.targetMinutes} min`}
                      tone="neutral"
                      mono
                    />
                    <StatusBadge
                      label={`${selectedRoutine.steps.length} step${
                        selectedRoutine.steps.length === 1 ? '' : 's'
                      }`}
                      tone="neutral"
                    />
                  </div>
                </div>
              </div>

              {selectedRoutine.notes ? (
                <p className="apex-body-sm">{selectedRoutine.notes}</p>
              ) : null}

              <button
                type="button"
                className="apex-btn apex-btn-primary apex-btn-full"
                disabled={selectedRoutine.steps.length === 0}
                onClick={handleStartRehearsal}
              >
                <ApexIcon name="play" size={16} />
                <span>
                  {selectedRoutine.steps.length > 0
                    ? 'Cue Sheet Rehearsal Mode'
                    : 'Add Steps to Rehearse'}
                </span>
              </button>
            </div>
          </div>

          {/* Step Organiser */}
          <section aria-label="Routine steps">
            <div className="apex-section-header">
              <h2 className="apex-section-title">Performance Sequence</h2>
              <span className="apex-section-meta">
                {selectedRoutine.steps.length} steps
              </span>
            </div>

            {selectedRoutine.steps.length > 0 ? (
              <div className="apex-stack-sm">
                {selectedRoutine.steps.map((step, index) => {
                  const effect = getEffectById(step.effectId);
                  const category = effect
                    ? getCategoryById(effect.category)
                    : undefined;
                  return (
                    <div key={step.id} className="apex-card apex-stack-sm">
                      <div className="apex-row">
                        <button
                          type="button"
                          className="apex-row-start apex-flex-1"
                          style={{ minHeight: '44px', textAlign: 'left' }}
                          onClick={() => {
                            if (effect) {
                              onOpenEffect(effect.id);
                            }
                          }}
                        >
                          <span className="apex-icon-tile">
                            <ApexIcon
                              name={effect?.iconName ?? 'sparkles'}
                              size={17}
                            />
                          </span>
                          <div className="apex-flex-1">
                            <div className="apex-title-sm apex-truncate">
                              {index + 1}. {effect?.name ?? step.effectId}
                            </div>
                            <p className="apex-caption apex-truncate">
                              {category?.title ?? 'Registered Module'}
                            </p>
                          </div>
                        </button>

                        <div className="apex-row-start" style={{ gap: '2px' }}>
                          <button
                            type="button"
                            className="apex-icon-btn"
                            disabled={index === 0}
                            aria-label={`Move step ${index + 1} up`}
                            onClick={() => {
                              moveRoutineStep(selectedRoutine.id, step.id, 'up');
                              triggerFeedback('tap', settings);
                            }}
                          >
                            <ApexIcon name="chevron-up" size={18} />
                          </button>
                          <button
                            type="button"
                            className="apex-icon-btn"
                            disabled={index === selectedRoutine.steps.length - 1}
                            aria-label={`Move step ${index + 1} down`}
                            onClick={() => {
                              moveRoutineStep(selectedRoutine.id, step.id, 'down');
                              triggerFeedback('tap', settings);
                            }}
                          >
                            <ApexIcon name="chevron-down" size={18} />
                          </button>
                          <button
                            type="button"
                            className="apex-icon-btn"
                            aria-label={`Remove step ${index + 1}`}
                            onClick={() => {
                              removeStepFromRoutine(selectedRoutine.id, step.id);
                              triggerFeedback('tap', settings);
                            }}
                          >
                            <ApexIcon name="trash" size={17} />
                          </button>
                        </div>
                      </div>

                      <div className="apex-grid-2">
                        <div className="apex-field">
                          <label
                            htmlFor={`step-trigger-${step.id}`}
                            className="apex-caption"
                          >
                            Trigger Type
                          </label>
                          <select
                            id={`step-trigger-${step.id}`}
                            className="apex-select"
                            value={step.triggerType ?? 'manual'}
                            onChange={(e) =>
                              updateRoutineStepMeta(selectedRoutine.id, step.id, {
                                triggerType: e.target.value as RoutineTriggerType,
                              })
                            }
                          >
                            <option value="manual">Manual</option>
                            <option value="timer">Timer</option>
                            <option value="covert-gesture">Covert Gesture</option>
                            <option value="remote">Remote</option>
                          </select>
                        </div>
                        <div className="apex-field">
                          <label
                            htmlFor={`step-delay-${step.id}`}
                            className="apex-caption"
                          >
                            Delay (sec)
                          </label>
                          <input
                            id={`step-delay-${step.id}`}
                            type="number"
                            min={0}
                            max={600}
                            className="apex-input apex-tabular"
                            value={String(step.delaySeconds ?? 0)}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (Number.isFinite(parsed)) {
                                updateRoutineStepMeta(selectedRoutine.id, step.id, {
                                  delaySeconds: parsed,
                                });
                              }
                            }}
                          />
                        </div>
                      </div>

                      <div className="apex-field">
                        <label
                          htmlFor={`step-cue-${step.id}`}
                          className="apex-caption"
                        >
                          Transition Cue Note
                        </label>
                        <input
                          id={`step-cue-${step.id}`}
                          type="text"
                          className="apex-input"
                          maxLength={240}
                          placeholder="Add transition line, pocket cue, or opener..."
                          value={step.cueNote}
                          onChange={(e) =>
                            updateRoutineStepCue(
                              selectedRoutine.id,
                              step.id,
                              e.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="apex-card">
                <p className="apex-body-sm">
                  This routine has no steps yet. Pick an effect below to start sequencing.
                </p>
              </div>
            )}
          </section>

          {/* Add Effect Step Picker */}
          <section aria-label="Add effect to routine">
            <div className="apex-section-header">
              <h2 className="apex-section-title">Add Registered Effect</h2>
            </div>

            <form className="apex-card apex-stack-sm" onSubmit={handleAddStep}>
              <div className="apex-field">
                <label htmlFor="routine-add-effect" className="apex-field-label">
                  Effect Module
                </label>
                <select
                  id="routine-add-effect"
                  className="apex-select"
                  value={pickerEffectId}
                  onChange={(e) => setPickerEffectId(e.target.value)}
                >
                  {allEffects.map((effect) => (
                    <option key={effect.id} value={effect.id}>
                      {effect.name} ({getCategoryById(effect.category)?.shortTitle ?? effect.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="apex-grid-2">
                <div className="apex-field">
                  <label htmlFor="routine-add-trigger" className="apex-field-label">
                    Trigger Type
                  </label>
                  <select
                    id="routine-add-trigger"
                    className="apex-select"
                    value={pickerTriggerType}
                    onChange={(e) =>
                      setPickerTriggerType(e.target.value as RoutineTriggerType)
                    }
                  >
                    <option value="manual">Manual</option>
                    <option value="timer">Timer</option>
                    <option value="covert-gesture">Covert Gesture</option>
                    <option value="remote">Remote</option>
                  </select>
                </div>
                <div className="apex-field">
                  <label htmlFor="routine-add-delay" className="apex-field-label">
                    Delay (sec)
                  </label>
                  <input
                    id="routine-add-delay"
                    type="number"
                    min={0}
                    max={600}
                    className="apex-input apex-tabular"
                    value={pickerDelaySec}
                    onChange={(e) => setPickerDelaySec(e.target.value)}
                  />
                </div>
              </div>

              <div className="apex-field">
                <label htmlFor="routine-add-cue" className="apex-field-label">
                  Optional Transition Cue
                </label>
                <input
                  id="routine-add-cue"
                  type="text"
                  className="apex-input"
                  maxLength={240}
                  placeholder="e.g., Ask spectator for birth year before unlocking..."
                  value={pickerCueNote}
                  onChange={(e) => setPickerCueNote(e.target.value)}
                />
              </div>

              <button type="submit" className="apex-btn apex-btn-secondary apex-btn-full">
                <ApexIcon name="plus" size={16} />
                <span>Add Step to Routine</span>
              </button>
            </form>
          </section>
        </>
      )}

      {/* Create / Edit Routine Modal */}
      <SheetModal
        open={formModalMode !== 'closed'}
        onClose={() => {
          setFormModalMode('closed');
          setPendingInitialEffectId(null);
        }}
        title={formModalMode === 'create' ? 'New Routine' : 'Edit Routine'}
        subtitle="Saved locally in IndexedDB"
      >
        <form className="apex-stack-md" onSubmit={handleSaveRoutineForm}>
          {formModalMode === 'create' && preAttachedEffect ? (
            <div className="apex-banner" data-tone="ok">
              <ApexIcon name={preAttachedEffect.iconName} size={18} />
              <span>
                Will include <strong>{preAttachedEffect.name}</strong> as Step 1.
              </span>
            </div>
          ) : null}

          <div className="apex-field">
            <label htmlFor="routine-name-input" className="apex-field-label">
              Routine Name
            </label>
            <input
              id="routine-name-input"
              type="text"
              className="apex-input"
              maxLength={80}
              placeholder="e.g., Table-Hopping Opener"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                setFormError(null);
              }}
            />
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Performance Venue</span>
            <div className="apex-segmented" role="group" aria-label="Performance venue">
              {VENUES.map((venue) => (
                <button
                  key={venue}
                  type="button"
                  className="apex-segmented-btn"
                  data-active={draftVenue === venue ? 'true' : 'false'}
                  aria-pressed={draftVenue === venue}
                  onClick={() => {
                    setDraftVenue(venue);
                    triggerFeedback('tap', settings);
                  }}
                >
                  {venue}
                </button>
              ))}
            </div>
          </div>

          <div className="apex-field">
            <label htmlFor="routine-duration-input" className="apex-field-label">
              Target Duration (minutes)
            </label>
            <input
              id="routine-duration-input"
              type="number"
              className="apex-input apex-tabular"
              min={1}
              max={240}
              value={draftMinutes}
              onChange={(e) => {
                setDraftMinutes(e.target.value);
                setFormError(null);
              }}
            />
          </div>

          <div className="apex-field">
            <label htmlFor="routine-notes-input" className="apex-field-label">
              Performer Set Notes
            </label>
            <textarea
              id="routine-notes-input"
              className="apex-textarea"
              maxLength={1000}
              placeholder="Pocket setup, reset order, lighting cues..."
              value={draftNotes}
              onChange={(e) => {
                setDraftNotes(e.target.value);
                setFormError(null);
              }}
            />
          </div>

          {formError ? (
            <div className="apex-banner" data-tone="danger" role="alert">
              <ApexIcon name="warning" size={17} />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-ghost"
              onClick={() => {
                setFormModalMode('closed');
                setPendingInitialEffectId(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="apex-btn apex-btn-primary">
              <ApexIcon name="check" size={16} />
              <span>{formModalMode === 'create' ? 'Create Routine' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </SheetModal>

      {/* Delete Routine Confirmation Modal */}
      <SheetModal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete Routine"
        subtitle={selectedRoutine?.name}
      >
        <div className="apex-stack-md">
          <div className="apex-banner" data-tone="danger">
            <ApexIcon name="warning" size={18} />
            <span>
              Delete &ldquo;{selectedRoutine?.name}&rdquo; and all of its step cue notes?
              This action cannot be undone.
            </span>
          </div>

          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="apex-btn apex-btn-danger"
              onClick={() => {
                if (selectedRoutine) {
                  deleteRoutine(selectedRoutine.id);
                  setDeleteConfirmOpen(false);
                  setSelectedRoutineId(null);
                  triggerFeedback('warning', settings);
                }
              }}
            >
              Delete Routine
            </button>
          </div>
        </div>
      </SheetModal>

      {/* Cue Sheet Rehearsal Mode SheetModal */}
      <SheetModal
        open={rehearsalOpen && Boolean(selectedRoutine && rehearsalStep)}
        onClose={() => {
          setRehearsalRunning(false);
          setRehearsalOpen(false);
        }}
        title="Cue Sheet Rehearsal"
        subtitle={
          selectedRoutine
            ? `${selectedRoutine.name} · Target ${selectedRoutine.targetMinutes} min`
            : undefined
        }
        footer={
          selectedRoutine ? (
            <div className="apex-grid-2">
              <button
                type="button"
                className="apex-btn apex-btn-secondary"
                disabled={rehearsalStepIndex === 0}
                onClick={() => {
                  setRehearsalStepIndex((prev) => Math.max(0, prev - 1));
                  triggerFeedback('tap', settings);
                }}
              >
                <span>Previous Step</span>
              </button>
              <button
                type="button"
                className="apex-btn apex-btn-primary"
                disabled={rehearsalStepIndex >= selectedRoutine.steps.length - 1}
                onClick={() => {
                  setRehearsalStepIndex((prev) =>
                    Math.min(selectedRoutine.steps.length - 1, prev + 1),
                  );
                  triggerFeedback('tap', settings);
                }}
              >
                <span>Next Step</span>
              </button>
            </div>
          ) : null
        }
      >
        {selectedRoutine && rehearsalStep ? (
          <div className="apex-stack-md">
            {/* Live Rehearsal Elapsed Timer */}
            <div className="apex-prep-timer">
              <span className="apex-caption">Elapsed Rehearsal Time</span>
              <div className="apex-prep-digits" aria-live="off">
                {formatRehearsalClock(rehearsalSeconds)}
              </div>
              <div className="apex-grid-2" style={{ width: '100%' }}>
                <button
                  type="button"
                  className="apex-btn apex-btn-primary"
                  onClick={() => {
                    setRehearsalRunning((prev) => !prev);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <span>{rehearsalRunning ? 'Pause Timer' : 'Resume Timer'}</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  onClick={() => {
                    setRehearsalRunning(false);
                    setRehearsalSeconds(0);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <span>Reset Timer</span>
                </button>
              </div>
            </div>

            {/* Active Step Card */}
            <div className="apex-card apex-stack-sm">
              <div className="apex-row">
                <StatusBadge
                  label={`Step ${rehearsalStepIndex + 1} of ${selectedRoutine.steps.length}`}
                  tone="accent"
                  mono
                />
                {rehearsalEffect ? (
                  <button
                    type="button"
                    className="apex-btn apex-btn-ghost"
                    style={{ minHeight: '36px', padding: '4px 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      setRehearsalRunning(false);
                      setRehearsalOpen(false);
                      onOpenEffect(rehearsalEffect.id);
                    }}
                  >
                    Inspect Effect
                  </button>
                ) : null}
              </div>

              <div className="apex-row-start">
                <span className="apex-icon-tile">
                  <ApexIcon
                    name={rehearsalEffect?.iconName ?? 'sparkles'}
                    size={18}
                  />
                </span>
                <div>
                  <h3 className="apex-title-sm">
                    {rehearsalEffect?.name ?? rehearsalStep.effectId}
                  </h3>
                  <p className="apex-caption">
                    {rehearsalEffect
                      ? getCategoryById(rehearsalEffect.category)?.title
                      : 'Registered Module'}
                  </p>
                </div>
              </div>

              {rehearsalEffect && hasLiveModule(rehearsalEffect.id) && onLaunchPerformance ? (
                <button
                  type="button"
                  className="apex-btn apex-btn-primary apex-btn-full"
                  onClick={() => {
                    setRehearsalRunning(false);
                    setRehearsalOpen(false);
                    onLaunchPerformance(rehearsalEffect.id);
                  }}
                >
                  <ApexIcon name="play" size={16} />
                  <span>Launch {rehearsalEffect.name}</span>
                </button>
              ) : null}

              {rehearsalStep.triggerType || (rehearsalStep.delaySeconds ?? 0) > 0 ? (
                <div className="apex-row-start apex-wrap" style={{ gap: '8px' }}>
                  <StatusBadge
                    label={`Trigger: ${rehearsalStep.triggerType ?? 'manual'}`}
                    tone="neutral"
                  />
                  {(rehearsalStep.delaySeconds ?? 0) > 0 ? (
                    <StatusBadge
                      label={`Delay: ${rehearsalStep.delaySeconds}s`}
                      tone="neutral"
                      mono
                    />
                  ) : null}
                </div>
              ) : null}

              {rehearsalStep.cueNote ? (
                <div className="apex-banner" data-tone="ok">
                  <ApexIcon name="notes" size={16} />
                  <span>
                    <strong>Transition Cue:</strong> {rehearsalStep.cueNote}
                  </span>
                </div>
              ) : null}

              {rehearsalSavedConfig?.performerCueNote ? (
                <div className="apex-banner">
                  <ApexIcon name="eye" size={16} />
                  <span>
                    <strong>Effect Note:</strong>{' '}
                    {rehearsalSavedConfig.performerCueNote}
                  </span>
                </div>
              ) : null}

              {rehearsalEffect ? (
                <ol className="apex-instruction-list">
                  {rehearsalEffect.performerInstructions.map((line, i) => (
                    <li key={`reh-${rehearsalEffect.id}-${i}`}>{line}</li>
                  ))}
                </ol>
              ) : null}
            </div>
          </div>
        ) : null}
      </SheetModal>
    </div>
  );
}
