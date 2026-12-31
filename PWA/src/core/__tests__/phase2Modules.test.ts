import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { AppStoreProvider } from '../persistence/appStore';
import { getEffectById } from '../registry/registryService';
import { getLiveModuleComponent, hasLiveModule } from '../../modules/moduleCatalog';
import {
  armCalculatorForce,
  chooseOperator,
  clearCalculator,
  createInitialCalculatorState,
  evaluateEquals,
  inputDecimal,
  inputDigit,
  inputPercent,
  revealCalculatorForceNow,
  toggleSign,
} from '../../modules/calculator-force/calculatorEngine';
import {
  MAGIC_HIGHLIGHT_GROUPS,
  clampTargetSum,
  generateMagicSquare,
  sumMagicGroup,
} from '../../modules/number-force/numberForceEngine';
import {
  DEFAULT_PREDICTION_NOTES,
  loadSavedPredictionNotes,
  persistPredictionNotes,
} from '../../modules/notes-self/notesSelfEngine';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number): string | null {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
  };
}

describe('Phase 2 — Calculator Force Engine', () => {
  it('performs accurate normal arithmetic when disarmed', () => {
    let state = createInitialCalculatorState();
    state = inputDigit(state, '1');
    state = inputDigit(state, '2');
    state = chooseOperator(state, '+');
    state = inputDigit(state, '3');
    state = inputDigit(state, '0');
    state = evaluateEquals(state, 1089, true);
    expect(state.display).toBe('42');
    expect(state.forced).toBe(false);

    state = chooseOperator(state, '*');
    state = inputDigit(state, '2');
    state = evaluateEquals(state, 1089, true);
    expect(state.display).toBe('84');

    state = toggleSign(state);
    expect(state.display).toBe('-84');

    state = inputPercent(state);
    expect(state.display).toBe('-0.84');

    state = clearCalculator();
    expect(state.display).toBe('0');
  });

  it('forces the configured target number on equals once covertly armed', () => {
    let state = createInitialCalculatorState();
    state = inputDigit(state, '7');
    state = inputDecimal(state);
    state = inputDigit(state, '5');
    state = chooseOperator(state, '+');
    state = inputDigit(state, '2');
    state = armCalculatorForce(state);
    expect(state.armed).toBe(true);

    state = evaluateEquals(state, 1089.4, true);
    expect(state.display).toBe('1089');
    expect(state.forced).toBe(true);
    expect(state.armed).toBe(false);

    state = revealCalculatorForceNow(state, 37.5, false);
    expect(state.display).toBe('37.5');

    state = clearCalculator();
    expect(state.display).toBe('0');
    expect(state.forced).toBe(false);
  });
});

describe('Phase 2 — Number Force 4x4 Magic Square Engine', () => {
  it('guarantees every row, column, diagonal, corner, and center sums to targetSum', () => {
    const testSums = [22, 34, 47, 54, 65, 100, 317, 999];
    for (const target of testSums) {
      const grid = generateMagicSquare(target);
      expect(grid).toHaveLength(4);
      for (const group of MAGIC_HIGHLIGHT_GROUPS) {
        expect(sumMagicGroup(grid, group)).toBe(target);
      }
    }
  });

  it('clamps out-of-range target sums safely', () => {
    expect(clampTargetSum(5)).toBe(22);
    expect(clampTargetSum(1500)).toBe(999);
    expect(clampTargetSum(Number.NaN)).toBe(54);
  });
});

describe('Phase 2 — Notes Self Persistence', () => {
  it('loads default notes when empty and persists custom prediction notes', () => {
    const storage = createMemoryStorage();
    expect(loadSavedPredictionNotes(storage)).toEqual(DEFAULT_PREDICTION_NOTES);

    const custom = [
      {
        id: 'custom-1',
        title: 'Stage Opener',
        decoyText: '• Keys\n• Wallet',
        predictionText: 'Ace of Spades',
        revealPresentation: 'typing-reveal' as const,
        updatedAt: 100,
      },
    ];
    persistPredictionNotes(custom, storage);
    expect(loadSavedPredictionNotes(storage)).toEqual(custom);
  });
});

describe('Phase 2 — Module Catalog & Performer/Spectator Separation', () => {
  it('registers all three Phase 2 live modules and enforces Performer vs Spectator separation', async () => {
    const liveIds = ['cipher-calc', 'apex-number-matrix', 'phantom-notes'];
    for (const id of liveIds) {
      expect(hasLiveModule(id)).toBe(true);
      const effect = getEffectById(id);
      const Component = getLiveModuleComponent(id);
      expect(effect).toBeDefined();
      expect(effect?.implementationStatus).toBe('live');
      expect(Component).toBeDefined();

      if (!effect || !Component) {
        continue;
      }

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      const noop = () => {};

      // Render Performer Mode
      await act(async () => {
        root.render(
          React.createElement(
            AppStoreProvider,
            {
              persistenceOptions: { storage: createMemoryStorage(), idbFactory: null },
              children: React.createElement(Component, {
                effect,
                role: 'performer',
                config: effect.defaultConfig,
                performerCueNote: 'Secret cue',
                onUpdateConfig: noop,
                onEnterSpectator: noop,
                onExitStage: noop,
              }),
            },
          ),
        );
      });
      expect(container.textContent).toContain('Spectator Mode');
      expect(container.textContent).toContain('Secret cue');

      // Render Spectator Mode — must not leak Performer Mode controls or cue note
      await act(async () => {
        root.render(
          React.createElement(
            AppStoreProvider,
            {
              persistenceOptions: { storage: createMemoryStorage(), idbFactory: null },
              children: React.createElement(Component, {
                effect,
                role: 'spectator',
                config: effect.defaultConfig,
                performerCueNote: 'Secret cue',
                onUpdateConfig: noop,
                onEnterSpectator: noop,
                onExitStage: noop,
              }),
            },
          ),
        );
      });
      expect(container.textContent).not.toContain('Spectator Mode');
      expect(container.textContent).not.toContain('Secret cue');

      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
