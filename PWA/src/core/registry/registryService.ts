import { EFFECT_CATEGORIES } from './categories';
import { EFFECT_DEFINITIONS, EFFECT_MODULES } from './effects';
import type {
  CapabilityRequirement,
  CategoryCount,
  EffectCategoryDefinition,
  EffectCategoryId,
  EffectDefinition,
  EffectFilterOptions,
  EffectModule,
  ImplementationStatus,
  ModulePhase,
} from './types';

const categoryMap = new Map<EffectCategoryId, EffectCategoryDefinition>(
  EFFECT_CATEGORIES.map((category) => [category.id, category]),
);

const effectMap = new Map<string, EffectDefinition>(
  EFFECT_DEFINITIONS.map((effect) => [effect.id, effect]),
);

const moduleMap = new Map<string, EffectModule>(
  EFFECT_MODULES.map((mod) => [mod.definition.id, mod]),
);

export function getAllCategories(): readonly EffectCategoryDefinition[] {
  return EFFECT_CATEGORIES;
}

export function getCategoryById(
  id: EffectCategoryId,
): EffectCategoryDefinition | undefined {
  return categoryMap.get(id);
}

export function getAllEffects(): readonly EffectDefinition[] {
  return EFFECT_DEFINITIONS;
}

export function getEffectById(id: string): EffectDefinition | undefined {
  return effectMap.get(id);
}

export function getEffectModuleById(id: string): EffectModule | undefined {
  return moduleMap.get(id);
}

export function filterEffects(
  options: EffectFilterOptions = {},
): readonly EffectDefinition[] {
  const normalizedQuery = (options.query ?? '').trim().toLowerCase();
  const category = options.category ?? 'all';
  const classification = options.classification ?? 'all';

  return EFFECT_DEFINITIONS.filter((effect) => {
    if (category !== 'all' && effect.category !== category) {
      return false;
    }

    if (classification !== 'all' && effect.classification !== classification) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const categoryTitle = categoryMap.get(effect.category)?.title.toLowerCase() ?? '';
    const moduleNum = (effect.moduleNumber ?? '').toLowerCase();

    return (
      effect.name.toLowerCase().includes(normalizedQuery) ||
      effect.shortDescription.toLowerCase().includes(normalizedQuery) ||
      categoryTitle.includes(normalizedQuery) ||
      moduleNum.includes(normalizedQuery) ||
      effect.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
    );
  });
}

export function getCategoryCounts(): readonly CategoryCount[] {
  const counts = new Map<EffectCategoryId, number>();
  for (const category of EFFECT_CATEGORIES) {
    counts.set(category.id, 0);
  }
  for (const effect of EFFECT_DEFINITIONS) {
    counts.set(effect.category, (counts.get(effect.category) ?? 0) + 1);
  }
  return EFFECT_CATEGORIES.map((category) => ({
    categoryId: category.id,
    count: counts.get(category.id) ?? 0,
  }));
}

export function formatImplementationStatusLabel(
  status: ImplementationStatus,
  targetPhase: ModulePhase,
  capabilityRequirement: CapabilityRequirement,
): string {
  if (status === 'phase-1-utility') {
    return 'Phase 1 Utility';
  }
  if (status === 'live') {
    const phaseLabel = targetPhase.replace('phase-', 'Phase ');
    return `Live · ${phaseLabel}`;
  }
  if (capabilityRequirement === 'native-ios') {
    return 'Native Bridge · Phase 5';
  }
  if (capabilityRequirement === 'second-device') {
    return '2-Device · Phase 4';
  }
  if (capabilityRequirement === 'backend') {
    return 'Backend · Phase 4';
  }
  const phaseLabel = targetPhase.replace('phase-', 'Phase ');
  return status === 'shell-preview'
    ? `Shell · ${phaseLabel}+`
    : `Planned · ${phaseLabel}`;
}
