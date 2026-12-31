import React, { useEffect, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

const WALLPAPER_STYLES: Readonly<Record<string, string>> = {
  obsidian: 'radial-gradient(circle at 50% 25%, #1c1d24 0%, #050507 72%)',
  violet: 'radial-gradient(circle at 50% 25%, #231b36 0%, #060509 72%)',
  graphite: 'radial-gradient(circle at 50% 25%, #262930 0%, #07080a 72%)',
};

export function FaceUnlockModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const scanDurationMs = Math.min(4000, Math.max(600, Number(config.scanDurationMs ?? 1400)));
  const failurePrompt = String(config.failurePrompt ?? 'Face Not Recognized');
  const revealOnSecondAttempt = Boolean(config.revealOnSecondAttempt ?? true);
  const revealOutcome = String(config.revealOutcome ?? 'Seven of Diamonds');
  const wallpaper = String(config.wallpaper ?? 'obsidian');

  const [scanState, setScanState] = useState<
    'idle' | 'scanning' | 'failed' | 'unlocked'
  >('idle');
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    if (scanState !== 'scanning') return;
    const timer = window.setTimeout(() => {
      if (revealOnSecondAttempt && attempts === 0) {
        setAttempts(1);
        setScanState('failed');
        triggerFeedback('warning', settings);
      } else {
        setScanState('unlocked');
        triggerFeedback('confirm', settings);
      }
    }, scanDurationMs);
    return () => window.clearTimeout(timer);
  }, [scanState, scanDurationMs, revealOnSecondAttempt, attempts, settings]);

  const startScan = () => {
    if (scanState === 'scanning') return;
    setScanState('scanning');
    triggerFeedback('tap', settings);
  };

  const resetScan = () => {
    setScanState('idle');
    setAttempts(0);
    triggerFeedback('tap', settings);
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="face-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Biometric Illusion (Viewport Only)</span>
            <StatusBadge
              label={
                scanState === 'unlocked'
                  ? 'Unlocked · Revealed'
                  : scanState === 'failed'
                    ? '1st Attempt Failed'
                    : 'Locked Standby'
              }
              tone={scanState === 'unlocked' ? 'ok' : 'neutral'}
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-face-outcome" className="apex-field-label">
              Reveal Name / Outcome
            </label>
            <input
              id="perf-face-outcome"
              type="text"
              maxLength={80}
              className="apex-input"
              value={revealOutcome}
              onChange={(e) => onUpdateConfig({ revealOutcome: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-face-fail" className="apex-field-label">
              Initial Mismatch Label
            </label>
            <input
              id="perf-face-fail"
              type="text"
              maxLength={48}
              className="apex-input"
              value={failurePrompt}
              onChange={(e) => onUpdateConfig({ failurePrompt: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Wallpaper Tone</span>
            <div className="apex-segmented">
              {(['obsidian', 'violet', 'graphite'] as const).map((wp) => (
                <button
                  key={wp}
                  type="button"
                  aria-pressed={wallpaper === wp}
                  onClick={() => {
                    onUpdateConfig({ wallpaper: wp });
                    triggerFeedback('tap', settings);
                  }}
                >
                  {wp.charAt(0).toUpperCase() + wp.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={resetScan}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset Lock</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-primary"
            onClick={() => {
              resetScan();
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

  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  });
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 'var(--shell-max-width)',
        height: '100dvh',
        background: WALLPAPER_STYLES[wallpaper] ?? WALLPAPER_STYLES.obsidian,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'calc(44px + var(--safe-top)) 24px calc(36px + var(--safe-bottom))',
        textAlign: 'center',
      }}
      data-testid="face-spectator-mode"
      onClick={scanState === 'unlocked' ? undefined : startScan}
    >
      <div>
        <div
          style={{
            fontSize: '0.95rem',
            fontWeight: 500,
            color: 'rgba(255,255,255,0.78)',
            marginBottom: 4,
          }}
        >
          {dateStr}
        </div>
        <div
          className="apex-tabular"
          style={{
            fontSize: '4.5rem',
            fontWeight: 600,
            letterSpacing: '-0.03em',
            lineHeight: 1,
            color: '#ffffff',
          }}
        >
          {timeStr}
        </div>
      </div>

      {scanState === 'unlocked' ? (
        <div
          className="apex-reveal-envelope"
          style={{ maxWidth: 320 }}
          data-testid="face-unlocked-reveal"
        >
          <span
            className="apex-caption"
            style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}
          >
            Identity Verified
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, color: '#ffffff' }}>
            {revealOutcome}
          </div>
        </div>
      ) : (
        <div className="apex-stack-sm" style={{ alignItems: 'center' }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 20,
              border: `2px solid ${
                scanState === 'failed'
                  ? 'var(--status-danger)'
                  : scanState === 'scanning'
                    ? 'var(--accent)'
                    : 'rgba(255,255,255,0.28)'
              }`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(255,255,255,0.06)',
              transition: 'border-color 200ms ease',
            }}
          >
            <ApexIcon name="face-id" size={32} />
          </div>
          <p style={{ margin: 0, fontSize: '0.95rem', color: 'rgba(255,255,255,0.78)' }}>
            {scanState === 'scanning'
              ? 'Scanning…'
              : scanState === 'failed'
                ? `${failurePrompt} — Tap to Retry`
                : 'Tap to Scan'}
          </p>
        </div>
      )}

      <div
        style={{
          width: 134,
          height: 5,
          borderRadius: 999,
          background: 'rgba(255,255,255,0.38)',
        }}
        aria-hidden="true"
      />
    </div>
  );
}
