import React, { useCallback, useState } from 'react';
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
  armCalculatorForce,
  chooseOperator,
  clearCalculator,
  createInitialCalculatorState,
  disarmCalculatorForce,
  evaluateEquals,
  formatForceTarget,
  inputDecimal,
  inputDigit,
  inputPercent,
  revealCalculatorForceNow,
  toggleSign,
  type CalcOperator,
  type CalculatorState,
} from './calculatorEngine';

const CALC_PRESETS = [1089, 1984, 3742, 7319];

function formatDisplayWithCommas(raw: string): string {
  if (raw === 'Error') {
    return raw;
  }
  const hasTrailingDot = raw.endsWith('.');
  const [intPart, decPart] = raw.split('.');
  const num = Number(intPart);
  if (!Number.isFinite(num)) {
    return raw;
  }
  const formattedInt = intPart.startsWith('-') && num === 0
    ? '-0'
    : num.toLocaleString('en-US');
  if (hasTrailingDot) {
    return `${formattedInt}.`;
  }
  if (decPart !== undefined) {
    return `${formattedInt}.${decPart}`;
  }
  return formattedInt;
}

export function CalculatorForceModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const [calc, setCalc] = useState<CalculatorState>(() =>
    createInitialCalculatorState(),
  );

  const targetNumber = Number(config.targetNumber ?? 1089);
  const armTrigger = String(config.armTrigger ?? 'double-ac');
  const lockDecimals = Boolean(config.lockDecimals ?? true);

  const handleCovertArm = useCallback(() => {
    setCalc((prev) => armCalculatorForce(prev));
    triggerFeedback('confirm', settings);
  }, [settings]);

  const doubleTapAc = useDoubleTapTrigger({
    sourceId: 'calc-double-ac',
    onTrigger: handleCovertArm,
  });

  const doubleTapCorner = useDoubleTapTrigger({
    sourceId: 'calc-corner-tr',
    onTrigger: handleCovertArm,
  });

  const holdPercent = useLongPressTrigger({
    sourceId: 'calc-hold-percent',
    durationMs: 650,
    onTrigger: handleCovertArm,
  });

  const handleDigit = (digit: string) => {
    triggerFeedback('tap', settings);
    setCalc((prev) => inputDigit(prev, digit));
  };

  const handleOperator = (op: CalcOperator) => {
    triggerFeedback('tap', settings);
    setCalc((prev) => chooseOperator(prev, op));
  };

  const handleClear = () => {
    triggerFeedback('tap', settings);
    if (armTrigger === 'double-ac' && calc.display === '0' && !calc.armed) {
      doubleTapAc();
    }
    setCalc((prev) => {
      // If double-tap AC just armed it on the second tap while already 0, preserve armed state
      if (armTrigger === 'double-ac' && prev.armed) {
        return prev;
      }
      return clearCalculator();
    });
  };

  const handlePercentClick = () => {
    triggerFeedback('tap', settings);
    setCalc((prev) => inputPercent(prev));
  };

  const handleEquals = () => {
    triggerFeedback(calc.armed ? 'confirm' : 'tap', settings);
    setCalc((prev) => evaluateEquals(prev, targetNumber, lockDecimals));
  };

  if (role === 'performer') {
    const formattedTarget = formatForceTarget(targetNumber, lockDecimals);
    return (
      <div className="apex-stack-md" data-testid="calc-performer-mode">
        {/* Live Readout & Status */}
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">Spectator Readout</span>
            <StatusBadge
              label={
                calc.forced
                  ? `Forced · ${formattedTarget}`
                  : calc.armed
                    ? `Armed → ${formattedTarget}`
                    : 'Disarmed · Normal Math'
              }
              tone={calc.forced || calc.armed ? 'ok' : 'neutral'}
              dot
            />
          </div>
          <div
            className="apex-tabular"
            style={{
              fontSize: '2.25rem',
              fontWeight: 600,
              letterSpacing: '-0.03em',
              color: 'var(--text-primary)',
              textAlign: 'right',
              padding: '6px 0',
            }}
          >
            {formatDisplayWithCommas(calc.display)}
          </div>
          <p className="apex-caption">
            Covert Arm Gesture:{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {armTrigger === 'double-ac'
                ? 'Double-tap AC (when at 0)'
                : armTrigger === 'hold-percent'
                  ? 'Long-press % (0.65s)'
                  : 'Double-tap top-right display'}
            </strong>
          </p>
        </div>

        {/* Secret Target Number */}
        <div className="apex-card apex-stack-sm">
          <div className="apex-field">
            <label htmlFor="perf-calc-target" className="apex-field-label">
              Force Target Number
            </label>
            <input
              id="perf-calc-target"
              type="number"
              className="apex-input apex-tabular"
              value={String(targetNumber)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next)) {
                  onUpdateConfig({ targetNumber: next });
                }
              }}
            />
          </div>
          <div className="apex-chip-row" aria-label="Quick number presets">
            {CALC_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="apex-chip apex-tabular"
                aria-pressed={targetNumber === preset}
                onClick={() => {
                  onUpdateConfig({ targetNumber: preset });
                  triggerFeedback('tap', settings);
                }}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Performer Controls */}
        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-secondary"
            onClick={() => {
              setCalc((prev) =>
                prev.armed
                  ? disarmCalculatorForce(prev)
                  : armCalculatorForce(prev),
              );
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="sliders" size={16} />
            <span>{calc.armed ? 'Disarm Force' : 'Arm Next ='}</span>
          </button>
          <button
            type="button"
            className="apex-btn apex-btn-secondary"
            onClick={() => {
              setCalc((prev) =>
                revealCalculatorForceNow(prev, targetNumber, lockDecimals),
              );
              triggerFeedback('confirm', settings);
            }}
          >
            <ApexIcon name="sparkles" size={16} />
            <span>Reveal Now</span>
          </button>
        </div>

        <div className="apex-grid-2">
          <button
            type="button"
            className="apex-btn apex-btn-ghost"
            onClick={() => {
              setCalc(clearCalculator());
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="refresh" size={16} />
            <span>Reset</span>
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

  // Spectator Mode: Full-screen iOS-inspired dark calculator
  const displayFormatted = formatDisplayWithCommas(calc.display);
  const digitFontSize =
    displayFormatted.length > 9
      ? '3.1rem'
      : displayFormatted.length > 7
        ? '3.8rem'
        : '4.6rem';

  return (
    <div className="apex-calc-spectator" data-testid="calc-spectator-mode">
      <div
        className="apex-calc-display"
        onClick={armTrigger === 'corner-tr' ? doubleTapCorner : undefined}
      >
        <div className="apex-calc-expression" aria-hidden="true">
          {calc.expressionHint}
        </div>
        <div
          className="apex-calc-digits apex-tabular"
          style={{ fontSize: digitFontSize }}
          data-testid="calc-display"
          aria-live="polite"
        >
          {displayFormatted}
        </div>
      </div>

      <div className="apex-calc-grid" role="group" aria-label="Calculator keypad">
        <button
          type="button"
          className="apex-calc-key apex-calc-key-fn"
          onClick={handleClear}
        >
          {calc.display === '0' && !calc.previousValue ? 'AC' : 'C'}
        </button>
        <button
          type="button"
          className="apex-calc-key apex-calc-key-fn"
          aria-label="Toggle sign"
          onClick={() => {
            triggerFeedback('tap', settings);
            setCalc((prev) => toggleSign(prev));
          }}
        >
          +/−
        </button>
        <button
          type="button"
          className="apex-calc-key apex-calc-key-fn"
          aria-label="Percent"
          onClick={handlePercentClick}
          {...(armTrigger === 'hold-percent' ? holdPercent : {})}
        >
          %
        </button>
        <button
          type="button"
          className="apex-calc-key apex-calc-key-op"
          data-active={calc.operator === '/' && calc.waitingForOperand}
          aria-label="Divide"
          onClick={() => handleOperator('/')}
        >
          ÷
        </button>

        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            className="apex-calc-key"
            onClick={() => handleDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className="apex-calc-key apex-calc-key-op"
          data-active={calc.operator === '*' && calc.waitingForOperand}
          aria-label="Multiply"
          onClick={() => handleOperator('*')}
        >
          ×
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            className="apex-calc-key"
            onClick={() => handleDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className="apex-calc-key apex-calc-key-op"
          data-active={calc.operator === '-' && calc.waitingForOperand}
          aria-label="Subtract"
          onClick={() => handleOperator('-')}
        >
          −
        </button>

        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            className="apex-calc-key"
            onClick={() => handleDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className="apex-calc-key apex-calc-key-op"
          data-active={calc.operator === '+' && calc.waitingForOperand}
          aria-label="Add"
          onClick={() => handleOperator('+')}
        >
          +
        </button>

        <button
          type="button"
          className="apex-calc-key apex-calc-key-zero"
          onClick={() => handleDigit('0')}
        >
          0
        </button>
        <button
          type="button"
          className="apex-calc-key"
          aria-label="Decimal point"
          onClick={() => {
            triggerFeedback('tap', settings);
            setCalc((prev) => inputDecimal(prev));
          }}
        >
          .
        </button>
        <button
          type="button"
          className="apex-calc-key apex-calc-key-op"
          aria-label="Equals"
          onClick={handleEquals}
        >
          =
        </button>
      </div>
    </div>
  );
}
