import React, { useEffect, useMemo, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';
import {
  getWordListForBank,
  type LexiconBankId,
} from './wordForceEngine';

export function WordForceModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const bank = (
    config.lexiconBank === 'novels' || config.lexiconBank === 'objects'
      ? config.lexiconBank
      : 'cities'
  ) as LexiconBankId;
  const forceWord = String(config.forceWord ?? 'KYOTO');

  const words = useMemo(() => getWordListForBank(bank, forceWord), [bank, forceWord]);

  const [cycling, setCycling] = useState<boolean>(true);
  const [cursorIdx, setCursorIdx] = useState<number>(0);
  const [stoppedWord, setStoppedWord] = useState<string | null>(null);

  useEffect(() => {
    if (role !== 'spectator' || !cycling || stoppedWord) {
      return;
    }
    const timer = window.setInterval(() => {
      setCursorIdx((prev) => (prev + 1) % words.length);
    }, 110);
    return () => window.clearInterval(timer);
  }, [role, cycling, stoppedWord, words.length]);

  const handleStop = () => {
    const cleanForce = forceWord.trim().toUpperCase() || words[0];
    setCycling(false);
    setStoppedWord(cleanForce);
    triggerFeedback('confirm', settings);
  };

  const handleReset = () => {
    setStoppedWord(null);
    setCycling(true);
    triggerFeedback('tap', settings);
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="word-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Force Word Configuration</span>
            <StatusBadge
              label={stoppedWord ? `Forced · ${stoppedWord}` : 'Ready'}
              tone="ok"
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-word-bank" className="apex-field-label">
              Word Bank Category
            </label>
            <select
              id="perf-word-bank"
              className="apex-select"
              value={bank}
              onChange={(e) =>
                onUpdateConfig({ lexiconBank: e.target.value })
              }
            >
              <option value="cities">World Cities</option>
              <option value="novels">Classic Novels</option>
              <option value="objects">Everyday Objects</option>
            </select>
          </div>

          <div className="apex-field">
            <label htmlFor="perf-word-target" className="apex-field-label">
              Target Force Word
            </label>
            <input
              id="perf-word-target"
              type="text"
              maxLength={40}
              className="apex-input"
              value={forceWord}
              onChange={(e) => onUpdateConfig({ forceWord: e.target.value })}
            />
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={handleReset}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset Spin</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-primary"
            onClick={() => {
              handleReset();
              onEnterSpectator();
            }}
          >
            <ApexIcon name="eye" size={16} />
            <span>Spectator Mode</span>
          </button>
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

  return (
    <div
      className="apex-number-spectator-card"
      data-testid="word-spectator-mode"
      onClick={() => {
        if (!stoppedWord) {
          handleStop();
        }
      }}
    >
      <div className="apex-reveal-envelope" style={{ maxWidth: 340 }}>
        <span
          className="apex-caption"
          style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}
        >
          {stoppedWord ? 'Selected Word' : 'Tap Anywhere to Stop'}
        </span>
        <div
          style={{
            fontSize: '2.4rem',
            fontWeight: 600,
            letterSpacing: '0.04em',
            color: '#ffffff',
            textAlign: 'center',
            minHeight: 54,
          }}
          data-testid="word-spectator-value"
        >
          {stoppedWord ?? words[cursorIdx]}
        </div>
        <p className="apex-body-sm" style={{ textAlign: 'center' }}>
          {stoppedWord
            ? 'Lock this word in your mind.'
            : 'Watch the words stream past and tap whenever you feel ready.'}
        </p>
      </div>
    </div>
  );
}
