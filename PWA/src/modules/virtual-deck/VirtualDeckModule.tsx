import React, { useMemo, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';
import {
  findCardPositionInStack,
  formatCardDisplay,
  getStackCards,
  type DeckStackSystem,
} from './deckEngine';

const CARD_BACK_OPTIONS = ['carbon', 'crimson', 'obsidian'] as const;

export function VirtualDeckModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const stackSystem = (
    config.stackSystem === 'aronson' || config.stackSystem === 'si-stebbins'
      ? config.stackSystem
      : 'mnemonica'
  ) as DeckStackSystem;
  const targetCard = String(config.targetCard ?? 'Four of Clubs');
  const showIndexHint = Boolean(config.showIndexHint ?? true);

  const [cardBack, setCardBack] =
    useState<(typeof CARD_BACK_OPTIONS)[number]>('carbon');
  const [revealed, setRevealed] = useState<boolean>(false);

  const stack = useMemo(() => getStackCards(stackSystem), [stackSystem]);
  const stackPos = useMemo(
    () => findCardPositionInStack(stackSystem, targetCard),
    [stackSystem, targetCard],
  );
  const cardDisplay = useMemo(
    () => formatCardDisplay(targetCard),
    [targetCard],
  );

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="deck-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Virtual Deck &amp; Stack</span>
            <StatusBadge
              label={
                stackPos ? `Pos #${stackPos}` : `${stackSystem.toUpperCase()}`
              }
              tone="ok"
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-deck-stack" className="apex-field-label">
              Stack System
            </label>
            <select
              id="perf-deck-stack"
              className="apex-select"
              value={stackSystem}
              onChange={(e) =>
                onUpdateConfig({ stackSystem: e.target.value })
              }
            >
              <option value="mnemonica">Mnemonica (Tamariz)</option>
              <option value="aronson">Aronson Stack</option>
              <option value="si-stebbins">Si Stebbins</option>
            </select>
          </div>

          <div className="apex-field">
            <label htmlFor="perf-deck-card" className="apex-field-label">
              Target Force / Reveal Card
            </label>
            <input
              id="perf-deck-card"
              type="text"
              maxLength={24}
              className="apex-input"
              value={targetCard}
              onChange={(e) => onUpdateConfig({ targetCard: e.target.value })}
            />
          </div>

          <div className="apex-chip-row" aria-label="Quick card presets">
            {stack.slice(0, 8).map((card, i) => (
              <button
                key={card}
                type="button"
                className="apex-chip apex-tabular"
                aria-pressed={targetCard === card}
                onClick={() => {
                  onUpdateConfig({ targetCard: card });
                  triggerFeedback('tap', settings);
                }}
              >
                {i + 1}: {card}
              </button>
            ))}
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Card Back Design</span>
            <div className="apex-segmented">
              {CARD_BACK_OPTIONS.map((back) => (
                <button
                  key={back}
                  type="button"
                  aria-pressed={cardBack === back}
                  onClick={() => {
                    setCardBack(back);
                    triggerFeedback('tap', settings);
                  }}
                >
                  {back.charAt(0).toUpperCase() + back.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={() => {
              setRevealed(false);
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Face Down</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-primary"
            onClick={() => {
              setRevealed(false);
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

  const backBg =
    cardBack === 'crimson'
      ? 'linear-gradient(145deg, #2b0c12, #140508)'
      : cardBack === 'obsidian'
        ? 'linear-gradient(145deg, #1b1826, #0a0910)'
        : 'linear-gradient(145deg, #1d1e24, #0c0d11)';

  return (
    <div
      className="apex-number-spectator-card"
      data-testid="deck-spectator-mode"
      onClick={() => {
        setRevealed((prev) => !prev);
        triggerFeedback(revealed ? 'tap' : 'confirm', settings);
      }}
    >
      <div
        className="apex-playing-card"
        data-revealed={revealed}
        style={{
          width: 240,
          height: 340,
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.16)',
          background: revealed ? '#f5f5f7' : backBg,
          color: revealed ? (cardDisplay.isRed ? '#d70015' : '#111114') : '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
          transition: 'transform 220ms ease, background 220ms ease',
        }}
      >
        {revealed ? (
          <>
            <div
              style={{
                fontSize: '2.4rem',
                fontWeight: 700,
                letterSpacing: '-0.02em',
              }}
              data-testid="deck-revealed-card"
            >
              {cardDisplay.label}
            </div>
            {showIndexHint && stackPos ? (
              <span
                style={{
                  marginTop: 10,
                  fontSize: '0.78rem',
                  opacity: 0.55,
                }}
              >
                #{stackPos}
              </span>
            ) : null}
          </>
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.8rem',
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: 'rgba(255,255,255,0.45)',
            }}
          >
            Tap to Reveal
          </div>
        )}
      </div>
    </div>
  );
}
