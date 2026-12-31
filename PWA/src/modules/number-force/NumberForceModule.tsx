import React, { useMemo, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { ApexIcon } from '../../ui/icons/Icons';
import { StatusBadge } from '../../ui/components/StatusBadge';
import {
  MAGIC_HIGHLIGHT_GROUPS,
  clampTargetSum,
  generateMagicSquare,
  sumMagicGroup,
  type NumberForceGridStyle,
  type NumberForceRevealMethod,
} from './numberForceEngine';

const DEFAULT_SUM_PRESETS = [34, 42, 54, 65, 88, 100];

export function NumberForceModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const targetSum = clampTargetSum(Number(config.defaultSum ?? 54));
  const gridStyle = (
    config.gridStyle === 'chalk' ? 'chalk' : 'slate'
  ) as NumberForceGridStyle;
  const allowZeroes = Boolean(config.allowZeroes ?? false);
  const revealMethod = (
    config.revealMethod === 'number-reveal' ? 'number-reveal' : 'magic-square'
  ) as NumberForceRevealMethod;

  const [activeGroupId, setActiveGroupId] = useState<string>('row-0');
  const [cardRevealed, setCardRevealed] = useState<boolean>(false);

  const grid = useMemo(
    () => generateMagicSquare(targetSum, allowZeroes),
    [targetSum, allowZeroes],
  );

  const activeGroup = useMemo(
    () =>
      MAGIC_HIGHLIGHT_GROUPS.find((g) => g.id === activeGroupId) ??
      MAGIC_HIGHLIGHT_GROUPS[0],
    [activeGroupId],
  );

  const highlightedSet = useMemo(() => {
    const set = new Set<string>();
    for (const [r, c] of activeGroup.cells) {
      set.add(`${r},${c}`);
    }
    return set;
  }, [activeGroup]);

  const activeGroupSum = useMemo(
    () => sumMagicGroup(grid, activeGroup),
    [grid, activeGroup],
  );

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="number-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Target Force Sum</span>
            <StatusBadge
              label={
                revealMethod === 'magic-square'
                  ? '4×4 Magic Square'
                  : 'Prediction Card'
              }
              tone="ok"
              dot
            />
          </div>

          <div className="apex-row" style={{ gap: 10 }}>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              aria-label="Decrease target sum"
              onClick={() => {
                onUpdateConfig({ defaultSum: clampTargetSum(targetSum - 1) });
                triggerFeedback('tap', settings);
              }}
            >
              −1
            </button>
            <input
              id="perf-num-target"
              type="number"
              min={22}
              max={999}
              className="apex-input apex-tabular apex-flex-1"
              style={{ textAlign: 'center', fontSize: '1.35rem', fontWeight: 600 }}
              value={String(targetSum)}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) {
                  onUpdateConfig({ defaultSum: clampTargetSum(parsed) });
                }
              }}
            />
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              aria-label="Increase target sum"
              onClick={() => {
                onUpdateConfig({ defaultSum: clampTargetSum(targetSum + 1) });
                triggerFeedback('tap', settings);
              }}
            >
              +1
            </button>
          </div>

          <div className="apex-chip-row" aria-label="Number force presets">
            {DEFAULT_SUM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="apex-chip apex-tabular"
                aria-pressed={targetSum === preset}
                onClick={() => {
                  onUpdateConfig({ defaultSum: preset });
                  triggerFeedback('tap', settings);
                }}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="apex-card apex-stack-sm">
          <span className="apex-field-label">Reveal Presentation</span>
          <div className="apex-segmented">
            <button
              type="button"
              aria-pressed={revealMethod === 'magic-square'}
              onClick={() => {
                onUpdateConfig({ revealMethod: 'magic-square' });
                triggerFeedback('tap', settings);
              }}
            >
              4×4 Matrix
            </button>
            <button
              type="button"
              aria-pressed={revealMethod === 'number-reveal'}
              onClick={() => {
                onUpdateConfig({ revealMethod: 'number-reveal' });
                triggerFeedback('tap', settings);
              }}
            >
              Prediction Card
            </button>
          </div>
        </div>

        {/* Mini Matrix Preview */}
        <div className="apex-card apex-stack-xs">
          <span className="apex-caption">Matrix Verification Preview</span>
          <div className="apex-matrix-preview" aria-label="Magic square preview">
            {grid.flatMap((row, r) =>
              row.map((val, c) => (
                <div key={`${r}-${c}`} className="apex-matrix-preview-cell apex-tabular">
                  {val}
                </div>
              )),
            )}
          </div>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={() => {
              setCardRevealed(false);
              setActiveGroupId('row-0');
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset View</span>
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

  // Spectator Mode
  if (revealMethod === 'number-reveal') {
    return (
      <div
        className="apex-number-spectator-card"
        data-testid="number-spectator-mode"
        onClick={() => {
          if (!cardRevealed) {
            setCardRevealed(true);
            triggerFeedback('confirm', settings);
          }
        }}
      >
        <div className="apex-reveal-envelope" data-revealed={cardRevealed}>
          <span className="apex-caption" style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            {cardRevealed ? 'Verified Number' : 'Tap to Reveal'}
          </span>
          <div className="apex-reveal-number apex-tabular" data-testid="number-reveal-value">
            {cardRevealed ? targetSum : '••'}
          </div>
          <p className="apex-body-sm" style={{ textAlign: 'center', maxWidth: 260 }}>
            {cardRevealed
              ? 'Recorded prior to your selection.'
              : 'Focus on the number you have in mind, then tap anywhere.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="apex-matrix-spectator"
      data-style={gridStyle}
      data-testid="number-spectator-mode"
    >
      <div className="apex-matrix-header">
        <span className="apex-caption">Mathematical Matrix</span>
        <div className="apex-matrix-sum-pill apex-tabular" data-testid="matrix-sum">
          {activeGroup.label} = <strong>{activeGroupSum}</strong>
        </div>
      </div>

      <div className="apex-matrix-grid" role="grid" aria-label="4 by 4 number matrix">
        {grid.map((row, r) =>
          row.map((val, c) => {
            const isHighlighted = highlightedSet.has(`${r},${c}`);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                className="apex-matrix-cell apex-tabular"
                data-highlighted={isHighlighted}
                onClick={() => {
                  // Cycle through groups containing this cell
                  const matching = MAGIC_HIGHLIGHT_GROUPS.filter((g) =>
                    g.cells.some(([gr, gc]) => gr === r && gc === c),
                  );
                  const currentIdx = matching.findIndex(
                    (g) => g.id === activeGroupId,
                  );
                  const nextGroup =
                    matching[(currentIdx + 1) % Math.max(1, matching.length)];
                  if (nextGroup) {
                    setActiveGroupId(nextGroup.id);
                    triggerFeedback('tap', settings);
                  }
                }}
              >
                {val}
              </button>
            );
          }),
        )}
      </div>

      <div className="apex-chip-row" style={{ justifyContent: 'center' }}>
        {MAGIC_HIGHLIGHT_GROUPS.slice(0, 4).map((g) => (
          <button
            key={g.id}
            type="button"
            className="apex-chip"
            aria-pressed={activeGroupId === g.id}
            onClick={() => {
              setActiveGroupId(g.id);
              triggerFeedback('tap', settings);
            }}
          >
            {g.label}
          </button>
        ))}
        {MAGIC_HIGHLIGHT_GROUPS.slice(8).map((g) => (
          <button
            key={g.id}
            type="button"
            className="apex-chip"
            aria-pressed={activeGroupId === g.id}
            onClick={() => {
              setActiveGroupId(g.id);
              triggerFeedback('tap', settings);
            }}
          >
            {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}
