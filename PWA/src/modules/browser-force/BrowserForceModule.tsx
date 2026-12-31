import React, { useEffect, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

export function BrowserForceModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const stagedDomain = String(config.stagedDomain ?? 'encyclopedia.local');
  const stagedHeadline = String(
    config.stagedHeadline ?? 'The Eiffel Tower — Paris, France',
  );
  const autoCompleteMode =
    config.autoCompleteMode === 'instant' ? 'instant' : 'delayed';

  const [query, setQuery] = useState<string>('');
  const [phase, setPhase] = useState<'search' | 'loading' | 'result'>('search');

  useEffect(() => {
    if (phase !== 'loading') return;
    const delay = autoCompleteMode === 'instant' ? 120 : 1200;
    const timer = window.setTimeout(() => {
      setPhase('result');
      triggerFeedback('confirm', settings);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [phase, autoCompleteMode, settings]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    triggerFeedback('tap', settings);
    setPhase('loading');
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="browser-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">In-App Browser Frame</span>
            <StatusBadge
              label={phase === 'result' ? 'Forced Page Shown' : 'Search Ready'}
              tone={phase === 'result' ? 'ok' : 'neutral'}
              dot
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-browser-domain" className="apex-field-label">
              Display Domain Label
            </label>
            <input
              id="perf-browser-domain"
              type="text"
              maxLength={60}
              className="apex-input apex-mono"
              value={stagedDomain}
              onChange={(e) => onUpdateConfig({ stagedDomain: e.target.value })}
            />
          </div>

          <div className="apex-field">
            <label htmlFor="perf-browser-headline" className="apex-field-label">
              Forced Result Headline
            </label>
            <input
              id="perf-browser-headline"
              type="text"
              maxLength={100}
              className="apex-input"
              value={stagedHeadline}
              onChange={(e) => onUpdateConfig({ stagedHeadline: e.target.value })}
            />
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={() => {
              setQuery('');
              setPhase('search');
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset Search</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-primary"
            onClick={() => {
              setQuery('');
              setPhase('search');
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
      style={{
        width: '100%',
        maxWidth: 'var(--shell-max-width)',
        height: '100dvh',
        background: '#0c0c0f',
        display: 'flex',
        flexDirection: 'column',
        padding: 'calc(14px + var(--safe-top)) 16px calc(20px + var(--safe-bottom))',
      }}
      data-testid="browser-spectator-mode"
    >
      {/* Top Address Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '10px 14px',
          borderRadius: 14,
          background: '#1c1c21',
          border: '1px solid rgba(255,255,255,0.08)',
          marginBottom: 18,
          fontSize: '0.88rem',
          color: 'rgba(255,255,255,0.82)',
        }}
      >
        <span className="apex-mono">
          {phase === 'result' ? stagedDomain : 'search.local'}
        </span>
      </div>

      {phase === 'search' ? (
        <form
          onSubmit={handleSearchSubmit}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 14,
          }}
        >
          <div
            style={{
              textAlign: 'center',
              fontSize: '1.6rem',
              fontWeight: 600,
              color: '#ffffff',
              marginBottom: 8,
            }}
          >
            Encyclopedia
          </div>
          <input
            type="search"
            className="apex-input"
            placeholder="Type any topic or thought..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search query"
          />
          <button type="submit" className="apex-btn apex-btn-primary apex-btn-full">
            Search
          </button>
        </form>
      ) : phase === 'loading' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'rgba(255,255,255,0.6)',
          }}
        >
          Loading article…
        </div>
      ) : (
        <article
          className="apex-card apex-stack-md"
          style={{ marginTop: 12 }}
          data-testid="browser-forced-result"
        >
          <span className="apex-caption apex-mono">{stagedDomain}</span>
          <h1
            style={{
              margin: 0,
              fontSize: '1.5rem',
              fontWeight: 700,
              lineHeight: 1.25,
              color: '#ffffff',
            }}
          >
            {stagedHeadline}
          </h1>
          <p className="apex-body-sm" style={{ color: 'rgba(255,255,255,0.78)' }}>
            Verified entry retrieved for your search. This result is presented inside
            the prepared in-app reference frame.
          </p>
        </article>
      )}
    </div>
  );
}
