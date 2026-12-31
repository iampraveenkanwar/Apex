import { describe, expect, it } from 'vitest';
import { EFFECT_CATEGORIES } from '../registry/categories';
import { EFFECT_DEFINITIONS, EFFECT_MODULES } from '../registry/effects';
import {
  filterEffects,
  formatImplementationStatusLabel,
  getAllCategories,
  getAllEffects,
  getCategoryById,
  getCategoryCounts,
  getEffectById,
  getEffectModuleById,
} from '../registry/registryService';
import type {
  ApexIconName,
  EffectCategoryId,
  ImplementationStatus,
} from '../registry/types';

const REQUIRED_CATEGORY_IDS: readonly EffectCategoryId[] = [
  'phone-illusions',
  'face-unlock-illusions',
  'number-forces',
  'word-forces',
  'card-forces',
  'prediction-effects',
  'information-peeks',
  'calculator-magic',
  'notes-magic',
  'browser-magic',
  'camera-effects',
  'remote-controls',
  'two-device-effects',
  'custom-routines',
  'utility-tools',
];

const VALID_ICON_NAMES: ReadonlySet<ApexIconName> = new Set<ApexIconName>([
  'home',
  'explore',
  'connection',
  'routines',
  'settings',
  'search',
  'star',
  'star-filled',
  'pin',
  'pin-filled',
  'plus',
  'chevron-right',
  'chevron-up',
  'chevron-down',
  'close',
  'check',
  'warning',
  'trash',
  'download',
  'upload',
  'refresh',
  'play',
  'sliders',
  'phone',
  'face-id',
  'hash',
  'text',
  'cards',
  'sparkles',
  'eye',
  'calculator',
  'notes',
  'globe',
  'camera',
  'remote',
  'link',
  'layers',
  'wrench',
  'clock',
]);

const ALLOWED_IMPLEMENTATION_STATUSES: ReadonlySet<ImplementationStatus> =
  new Set<ImplementationStatus>([
    'phase-1-utility',
    'live',
    'shell-preview',
    'planned',
  ]);

describe('Effect Registry — Categories', () => {
  it('defines the exact 15 required Explore categories with unique IDs and valid metadata', () => {
    const categories = getAllCategories();
    expect(categories).toHaveLength(15);
    expect(categories).toBe(EFFECT_CATEGORIES);

    const ids = categories.map((c) => c.id);
    expect(new Set(ids).size).toBe(15);
    for (const requiredId of REQUIRED_CATEGORY_IDS) {
      expect(ids).toContain(requiredId);
    }

    categories.forEach((cat, index) => {
      expect(cat.title.trim().length).toBeGreaterThan(0);
      expect(cat.shortTitle.trim().length).toBeGreaterThan(0);
      expect(cat.description.trim().length).toBeGreaterThan(10);
      expect(VALID_ICON_NAMES.has(cat.iconName)).toBe(true);
      expect(cat.order).toBe(index + 1);
      expect(getCategoryById(cat.id)).toEqual(cat);
    });
  });
});

describe('Effect Registry — Effects & Honesty Invariants', () => {
  it('includes flagship Modules 01 through 10 and covers all 15 categories', () => {
    const effects = getAllEffects();
    expect(effects).toBe(EFFECT_DEFINITIONS);
    expect(effects.length).toBeGreaterThanOrEqual(15);

    const effectIds = effects.map((e) => e.id);
    expect(new Set(effectIds).size).toBe(effects.length);

    const moduleNumbers = new Set(
      effects.map((e) => e.moduleNumber).filter((n): n is string => Boolean(n)),
    );
    for (let i = 1; i <= 10; i += 1) {
      const padded = String(i).padStart(2, '0');
      expect(moduleNumbers.has(padded)).toBe(true);
    }

    const categoriesWithEffects = new Set(effects.map((e) => e.category));
    for (const categoryId of REQUIRED_CATEGORY_IDS) {
      expect(categoriesWithEffects.has(categoryId)).toBe(true);
    }
  });

  it('enforces honest implementation statuses and valid classifications on every effect', () => {
    const effects = getAllEffects();
    const forbiddenStatusStrings = new Set(['ready', 'complete', 'installed']);

    for (const effect of effects) {
      expect(['local', 'connected']).toContain(effect.classification);
      expect(ALLOWED_IMPLEMENTATION_STATUSES.has(effect.implementationStatus)).toBe(
        true,
      );
      expect(
        forbiddenStatusStrings.has(effect.implementationStatus.toLowerCase()),
      ).toBe(false);

      if (effect.targetPhase !== 'phase-1') {
        expect(effect.implementationStatus).not.toBe('phase-1-utility');
      }

      if (effect.moduleNumber && Number(effect.moduleNumber) <= 10) {
        expect(effect.implementationStatus).not.toBe('phase-1-utility');
      }

      const label = formatImplementationStatusLabel(
        effect.implementationStatus,
        effect.targetPhase,
        effect.capabilityRequirement,
      ).toLowerCase();
      expect(label).not.toContain('ready');
      expect(label).not.toContain('complete');
      expect(label).not.toContain('installed');

      expect(VALID_ICON_NAMES.has(effect.iconName)).toBe(true);
      expect(effect.name.trim().length).toBeGreaterThan(0);
      expect(effect.shortDescription.trim().length).toBeGreaterThan(10);
      expect(effect.performerInstructions.length).toBeGreaterThan(0);
      expect(effect.tags.length).toBeGreaterThan(0);
    }
  });

  it('ensures defaultConfig keys and primitive values match configSchema for every effect', () => {
    for (const effect of getAllEffects()) {
      const schemaKeys = effect.configSchema.map((field) => field.key);
      const defaultKeys = Object.keys(effect.defaultConfig);

      expect(new Set(schemaKeys).size).toBe(schemaKeys.length);
      expect(defaultKeys.sort()).toEqual([...schemaKeys].sort());

      for (const field of effect.configSchema) {
        const val = effect.defaultConfig[field.key];
        if (field.type === 'number') {
          expect(typeof val).toBe('number');
          if (typeof val === 'number') {
            if (field.min !== undefined) {
              expect(val).toBeGreaterThanOrEqual(field.min);
            }
            if (field.max !== undefined) {
              expect(val).toBeLessThanOrEqual(field.max);
            }
          }
        } else if (field.type === 'toggle') {
          expect(typeof val).toBe('boolean');
        } else if (field.type === 'select') {
          expect(typeof val).toBe('string');
          const allowedValues = (field.options ?? []).map((opt) => opt.value);
          expect(allowedValues).toContain(val);
        } else {
          expect(typeof val).toBe('string');
          if (typeof val === 'string' && field.maxLength !== undefined) {
            expect(val.length).toBeLessThanOrEqual(field.maxLength);
          }
        }
      }
    }
  });

  it('exposes matching module wrappers via getEffectById and getEffectModuleById', () => {
    expect(EFFECT_MODULES).toHaveLength(EFFECT_DEFINITIONS.length);
    for (const effect of EFFECT_DEFINITIONS) {
      expect(getEffectById(effect.id)).toEqual(effect);
      expect(getEffectModuleById(effect.id)?.definition).toEqual(effect);
    }
    expect(getEffectById('nonexistent-effect')).toBeUndefined();
    expect(getEffectModuleById('nonexistent-effect')).toBeUndefined();
  });
});

describe('Effect Registry — Filtering & Category Counts', () => {
  it('filters accurately by query, category, classification, and combined criteria', () => {
    const all = filterEffects();
    expect(all).toHaveLength(EFFECT_DEFINITIONS.length);

    const byName = filterEffects({ query: '  cipher calc ' });
    expect(byName.map((e) => e.id)).toEqual(['cipher-calc']);

    const byModuleNumber = filterEffects({ query: '08' });
    expect(byModuleNumber.some((e) => e.id === 'phantom-deck')).toBe(true);

    const byTag = filterEffects({ query: 'mnemonica' });
    expect(byTag.map((e) => e.id)).toEqual(['phantom-deck']);

    const byCategoryTitle = filterEffects({ query: 'Camera Effects' });
    expect(byCategoryTitle.map((e) => e.id)).toEqual(['optical-impression']);

    const connected = filterEffects({ classification: 'connected' });
    expect(connected.length).toBeGreaterThanOrEqual(3);
    expect(connected.every((e) => e.classification === 'connected')).toBe(true);

    const local = filterEffects({ classification: 'local' });
    expect(local.every((e) => e.classification === 'local')).toBe(true);
    expect(local.length + connected.length).toBe(all.length);

    const predictionConnected = filterEffects({
      category: 'prediction-effects',
      classification: 'connected',
    });
    expect(predictionConnected.map((e) => e.id)).toEqual(['live-envelope-link']);

    const noMatch = filterEffects({
      category: 'calculator-magic',
      classification: 'connected',
    });
    expect(noMatch).toEqual([]);
  });

  it('computes category counts across all 15 categories summing to total effects', () => {
    const counts = getCategoryCounts();
    expect(counts).toHaveLength(15);

    const total = counts.reduce((sum, item) => sum + item.count, 0);
    expect(total).toBe(getAllEffects().length);

    for (const item of counts) {
      expect(item.count).toBeGreaterThanOrEqual(1);
    }
  });
});
