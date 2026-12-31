import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import {
  useDoubleTapTrigger,
  useLongPressTrigger,
} from '../../core/triggers/triggerAdapters';
import { ApexIcon } from '../../ui/icons/Icons';
import { StatusBadge } from '../../ui/components/StatusBadge';
import {
  loadSavedPredictionNotes,
  persistPredictionNotes,
  sanitizeNoteText,
  type NotesRevealPresentation,
  type SavedPredictionNote,
} from './notesSelfEngine';

export function NotesSelfModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();

  const noteTitle = String(config.noteTitle ?? 'Show Shopping List');
  const predictionText = String(
    config.predictionText ?? 'You will think of the Seven of Diamonds.',
  );
  const decoyText = String(
    config.decoyText ??
      '• Espresso beans\n• Sparkle water\n• Black sharpie\n• AA batteries',
  );
  const showTimestamp = Boolean(config.showTimestamp ?? true);
  const revealPresentation = (
    config.revealPresentation === 'typing-reveal' ||
    config.revealPresentation === 'instant-reveal'
      ? config.revealPresentation
      : 'covert-swap'
  ) as NotesRevealPresentation;

  const [savedNotes, setSavedNotes] = useState<SavedPredictionNote[]>(() =>
    loadSavedPredictionNotes(),
  );
  const [revealed, setRevealed] = useState<boolean>(
    revealPresentation === 'instant-reveal',
  );
  const [typedLength, setTypedLength] = useState<number>(0);

  useEffect(() => {
    if (revealPresentation === 'instant-reveal') {
      setRevealed(true);
      setTypedLength(predictionText.length);
    } else if (!revealed) {
      setTypedLength(0);
    }
  }, [revealPresentation, predictionText.length, revealed]);

  // Simulated typing reveal animation
  useEffect(() => {
    if (!revealed || revealPresentation !== 'typing-reveal') {
      return;
    }
    if (typedLength >= predictionText.length) {
      return;
    }
    const timer = window.setTimeout(() => {
      setTypedLength((prev) => Math.min(predictionText.length, prev + 1));
    }, 36);
    return () => window.clearTimeout(timer);
  }, [revealed, revealPresentation, typedLength, predictionText.length]);

  const triggerReveal = useCallback(() => {
    setRevealed(true);
    setTypedLength(
      revealPresentation === 'typing-reveal' ? 0 : predictionText.length,
    );
    triggerFeedback('confirm', settings);
  }, [revealPresentation, predictionText.length, settings]);

  const doubleTapTitle = useDoubleTapTrigger({
    sourceId: 'notes-title-double-tap',
    onTrigger: triggerReveal,
  });

  const holdBody = useLongPressTrigger({
    sourceId: 'notes-body-hold',
    durationMs: 650,
    onTrigger: triggerReveal,
  });

  const formattedTimestamp = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }) +
      ' at ' +
      now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
  }, []);

  const handleSavePreset = () => {
    const newNote: SavedPredictionNote = {
      id: `note-${Date.now().toString(36)}`,
      title: sanitizeNoteText(noteTitle || 'Untitled Prediction', 60),
      decoyText: sanitizeNoteText(decoyText, 400),
      predictionText: sanitizeNoteText(predictionText, 240),
      revealPresentation,
      updatedAt: Date.now(),
    };
    const next = [newNote, ...savedNotes];
    setSavedNotes(next);
    persistPredictionNotes(next);
    triggerFeedback('confirm', settings);
  };

  const handleLoadPreset = (note: SavedPredictionNote) => {
    onUpdateConfig({
      noteTitle: note.title,
      decoyText: note.decoyText,
      predictionText: note.predictionText,
      revealPresentation: note.revealPresentation,
    });
    setRevealed(note.revealPresentation === 'instant-reveal');
    setTypedLength(0);
    triggerFeedback('tap', settings);
  };

  const handleDeletePreset = (id: string) => {
    const next = savedNotes.filter((n) => n.id !== id);
    setSavedNotes(next);
    persistPredictionNotes(next);
    triggerFeedback('tap', settings);
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="notes-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Note State</span>
            <StatusBadge
              label={
                revealed
                  ? 'Prediction Revealed'
                  : 'Decoy Active · Hold body or double-tap title'
              }
              tone={revealed ? 'ok' : 'neutral'}
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-note-title" className="apex-field-label">
              Note Title
            </label>
            <input
              id="perf-note-title"
              type="text"
              maxLength={60}
              className="apex-input"
              value={noteTitle}
              onChange={(e) => onUpdateConfig({ noteTitle: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-note-prediction" className="apex-field-label">
              Secret Prediction Outcome
            </label>
            <textarea
              id="perf-note-prediction"
              maxLength={240}
              className="apex-textarea"
              value={predictionText}
              onChange={(e) =>
                onUpdateConfig({ predictionText: e.target.value })
              }
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-note-decoy" className="apex-field-label">
              Decoy Note Body (Pre-Reveal)
            </label>
            <textarea
              id="perf-note-decoy"
              maxLength={400}
              className="apex-textarea"
              value={decoyText}
              onChange={(e) => onUpdateConfig({ decoyText: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Reveal Presentation</span>
            <div className="apex-segmented">
              <button
                type="button"
                aria-pressed={revealPresentation === 'covert-swap'}
                onClick={() => {
                  onUpdateConfig({ revealPresentation: 'covert-swap' });
                  setRevealed(false);
                  triggerFeedback('tap', settings);
                }}
              >
                Covert Swap
              </button>
              <button
                type="button"
                aria-pressed={revealPresentation === 'typing-reveal'}
                onClick={() => {
                  onUpdateConfig({ revealPresentation: 'typing-reveal' });
                  setRevealed(false);
                  triggerFeedback('tap', settings);
                }}
              >
                Typing
              </button>
              <button
                type="button"
                aria-pressed={revealPresentation === 'instant-reveal'}
                onClick={() => {
                  onUpdateConfig({ revealPresentation: 'instant-reveal' });
                  setRevealed(true);
                  triggerFeedback('tap', settings);
                }}
              >
                Instant
              </button>
            </div>
          </div>
        </div>

        {/* Performer Controls */}
        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-secondary"
            onClick={() => {
              if (revealed) {
                setRevealed(false);
                setTypedLength(0);
                triggerFeedback('tap', settings);
              } else {
                triggerReveal();
              }
            }}
          >
            <ApexIcon name="sparkles" size={16} />
            <span>{revealed ? 'Reset to Decoy' : 'Trigger Reveal'}</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-primary"
            onClick={() => {
              triggerFeedback('tap', settings);
              onEnterSpectator();
            }}
          >
            <ApexIcon name="eye" size={16} />
            <span>Spectator Mode</span>
          </button>
        </div>

        {/* Saved Predictions Library */}
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-section-title">Saved Predictions</span>
            <button
              type="button"
              className="apex-btn apex-btn-ghost"
              style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={handleSavePreset}
            >
              <ApexIcon name="plus" size={14} />
              <span>Save Current</span>
            </button>
          </div>
          {savedNotes.map((note) => (
            <div
              key={note.id}
              className="apex-row"
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
              }}
            >
              <button
                type="button"
                className="apex-flex-1"
                style={{ textAlign: 'left' }}
                onClick={() => handleLoadPreset(note)}
              >
                <div className="apex-body-sm" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                  {note.title}
                </div>
                <div className="apex-caption apex-truncate">
                  {note.predictionText}
                </div>
              </button>
              <button
                type="button"
                className="apex-icon-btn"
                aria-label={`Delete ${note.title}`}
                onClick={() => handleDeletePreset(note.id)}
              >
                <ApexIcon name="trash" size={15} />
              </button>
            </div>
          ))}
        </div>

        {performerCueNote.trim() ? (
          <div className="apex-card">
            <span className="apex-caption">Performer Cue Note</span>
            <p className="apex-body-sm" style={{ marginTop: 4, color: 'var(--text-primary)' }}>
              {performerCueNote}
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  // Spectator Mode: Authentic iOS Notes dark interface
  const activeBodyText = !revealed
    ? decoyText
    : revealPresentation === 'typing-reveal'
      ? predictionText.slice(0, typedLength)
      : predictionText;

  return (
    <div className="apex-notes-spectator" data-testid="notes-spectator-mode">
      <div className="apex-notes-topbar">
        <div className="apex-notes-back">
          <span aria-hidden="true">‹</span>
          <span>Notes</span>
        </div>
        <div className="apex-notes-actions" aria-hidden="true">
          <span>•••</span>
        </div>
      </div>

      {showTimestamp ? (
        <div className="apex-notes-timestamp">{formattedTimestamp}</div>
      ) : null}

      <h1
        className="apex-notes-title"
        onClick={doubleTapTitle}
      >
        {noteTitle}
      </h1>

      <div
        className="apex-notes-body"
        data-testid="notes-spectator-body"
        {...holdBody}
      >
        {activeBodyText}
        {revealed &&
        revealPresentation === 'typing-reveal' &&
        typedLength < predictionText.length ? (
          <span className="apex-notes-cursor" aria-hidden="true" />
        ) : null}
      </div>
    </div>
  );
}
