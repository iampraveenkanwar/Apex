import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { AppStoreProvider } from '../persistence/appStore';
import { getEffectById } from '../registry/registryService';
import { getLiveModuleComponent, hasLiveModule } from '../../modules/moduleCatalog';
import {
  findCardPositionInStack,
  getStackCards,
} from '../../modules/virtual-deck/deckEngine';
import { getWordListForBank } from '../../modules/word-force/wordForceEngine';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Phase 4 — Virtual Deck Stack Engine', () => {
  it('provides full 52-card unique stacks for Mnemonica, Aronson, and Si Stebbins', () => {
    for (const system of ['mnemonica', 'aronson', 'si-stebbins'] as const) {
      const cards = getStackCards(system);
      expect(cards).toHaveLength(52);
      expect(new Set(cards).size).toBe(52);
    }
    expect(findCardPositionInStack('mnemonica', '4♣')).toBe(1);
    expect(findCardPositionInStack('mnemonica', '9♦')).toBe(52);
  });
});

describe('Phase 4 — Word Force Engine', () => {
  it('ensures custom force words are included in the active word bank', () => {
    const words = getWordListForBank('cities', 'Reykjavik');
    expect(words).toContain('REYKJAVIK');
  });
});

describe('Phase 4 — Six New Live Modules & Performer/Spectator Separation', () => {
  it('registers all 6 Phase 4 modules and isolates Performer controls from Spectator Mode', async () => {
    const ids = [
      'lexicon-force',
      'phantom-deck',
      'biometric-reveal',
      'lock-state-mimic',
      'mirage-browser',
      'optical-impression',
    ];

    for (const id of ids) {
      expect(hasLiveModule(id)).toBe(true);
      const effect = getEffectById(id);
      const Component = getLiveModuleComponent(id);
      expect(effect?.implementationStatus).toBe('live');
      expect(Component).toBeDefined();
      if (!effect || !Component) continue;

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      const noop = () => {};

      await act(async () => {
        root.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { storage: createMemoryStorage(), idbFactory: null },
            children: React.createElement(Component, {
              effect,
              role: 'performer',
              config: effect.defaultConfig,
              performerCueNote: 'Secret Phase 4 Cue',
              onUpdateConfig: noop,
              onEnterSpectator: noop,
              onExitStage: noop,
            }),
          }),
        );
      });
      expect(container.textContent).toContain('Secret Phase 4 Cue');

      await act(async () => {
        root.render(
          React.createElement(AppStoreProvider, {
            persistenceOptions: { storage: createMemoryStorage(), idbFactory: null },
            children: React.createElement(Component, {
              effect,
              role: 'spectator',
              config: effect.defaultConfig,
              performerCueNote: 'Secret Phase 4 Cue',
              onUpdateConfig: noop,
              onEnterSpectator: noop,
              onExitStage: noop,
            }),
          }),
        );
      });
      expect(container.textContent).not.toContain('Secret Phase 4 Cue');

      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
