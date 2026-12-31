import React, { useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PinUnlockModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const senderLabel = String(config.senderLabel ?? 'Calendar Reminder');
  const bannerBody = String(config.bannerBody ?? 'Prediction: Queen of Hearts');
  const anyPinUnlocks = Boolean(config.anyPinUnlocks ?? true);
  const secretPin = String(config.secretPin ?? '1234').replace(/\D/g, '').slice(0, 4) || '1234';

  const [entered, setEntered] = useState<string>('');
  const [unlocked, setUnlocked] = useState<boolean>(false);
  const [pinError, setPinError] = useState<boolean>(false);

  const handleDigit = (d: string) => {
    if (unlocked || entered.length >= 4) return;
    const next = `${entered}${d}`;
    setEntered(next);
    setPinError(false);
    triggerFeedback('tap', settings);

    if (next.length === 4) {
      if (anyPinUnlocks || next === secretPin) {
        window.setTimeout(() => {
          setUnlocked(true);
          triggerFeedback('confirm', settings);
        }, 160);
      } else {
        window.setTimeout(() => {
          setEntered('');
          setPinError(true);
          triggerFeedback('warning', settings);
        }, 220);
      }
    }
  };

  const handleReset = () => {
    setEntered('');
    setUnlocked(false);
    setPinError(false);
    triggerFeedback('tap', settings);
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="pin-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Passcode / Lock-State Mimic</span>
            <StatusBadge
              label={unlocked ? 'Unlocked · Revealed' : 'Passcode Standby'}
              tone={unlocked ? 'ok' : 'neutral'}
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-pin-sender" className="apex-field-label">
              Notification Sender Title
            </label>
            <input
              id="perf-pin-sender"
              type="text"
              maxLength={40}
              className="apex-input"
              value={senderLabel}
              onChange={(e) => onUpdateConfig({ senderLabel: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-pin-body" className="apex-field-label">
              Secret Reveal Message
            </label>
            <input
              id="perf-pin-body"
              type="text"
              maxLength={100}
              className="apex-input"
              value={bannerBody}
              onChange={(e) => onUpdateConfig({ bannerBody: e.target.value })}
            />
          </div>

          <div className="apex-row">
            <span className="apex-field-label">Any 4-Digit PIN Unlocks</span>
            <button
              type="button"
              role="switch"
              aria-checked={anyPinUnlocks}
              aria-label="Any 4-Digit PIN Unlocks"
              className="apex-switch"
              onClick={() => {
                onUpdateConfig({ anyPinUnlocks: !anyPinUnlocks });
                triggerFeedback('tap', settings);
              }}
            >
              <span className="apex-switch-track">
                <span className="apex-switch-thumb" />
              </span>
            </button>
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={handleReset}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset PIN</span>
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

  if (unlocked) {
    return (
      <div
        className="apex-number-spectator-card"
        data-testid="pin-spectator-unlocked"
      >
        <div
          className="apex-card apex-stack-xs"
          style={{
            width: '100%',
            maxWidth: 340,
            padding: 20,
            borderRadius: 20,
            background: 'rgba(28, 28, 34, 0.94)',
          }}
        >
          <div className="apex-row">
            <span className="apex-caption" style={{ fontWeight: 600 }}>
              {senderLabel}
            </span>
            <span className="apex-caption">now</span>
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 600, color: '#ffffff' }}>
            {bannerBody}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 'var(--shell-max-width)',
        height: '100dvh',
        background: '#050507',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(24px + var(--safe-top)) 28px calc(24px + var(--safe-bottom))',
        gap: 28,
      }}
      data-testid="pin-spectator-mode"
    >
      <div className="apex-stack-sm" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: '1.15rem', fontWeight: 500, color: '#ffffff' }}>
          {pinError ? 'Try Again' : 'Enter Passcode'}
        </div>
        <div style={{ display: 'flex', gap: 16 }}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              style={{
                width: 13,
                height: 13,
                borderRadius: 999,
                border: '1.5px solid rgba(255,255,255,0.8)',
                background:
                  idx < entered.length ? '#ffffff' : 'transparent',
                transition: 'background 100ms ease',
              }}
            />
          ))}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 76px)',
          gap: 16,
          justifyContent: 'center',
        }}
        role="group"
        aria-label="Passcode keypad"
      >
        {KEYPAD_DIGITS.map((d) => (
          <button
            key={d}
            type="button"
            className="apex-calc-key"
            style={{
              width: 76,
              height: 76,
              fontSize: '1.85rem',
              background: 'rgba(255,255,255,0.12)',
            }}
            onClick={() => handleDigit(d)}
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          className="apex-calc-key"
          style={{
            width: 76,
            height: 76,
            fontSize: '1.85rem',
            background: 'rgba(255,255,255,0.12)',
          }}
          onClick={() => handleDigit('0')}
        >
          0
        </button>
        <button
          type="button"
          style={{
            width: 76,
            height: 76,
            fontSize: '0.95rem',
            color: 'rgba(255,255,255,0.82)',
          }}
          onClick={() => {
            setEntered((prev) => prev.slice(0, -1));
            triggerFeedback('tap', settings);
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
