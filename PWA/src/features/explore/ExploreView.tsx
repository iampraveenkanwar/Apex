import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ExploreViewProps } from '../../app/navigation';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import {
  filterEffects,
  formatImplementationStatusLabel,
  getAllCategories,
  getAllEffects,
  getCategoryById,
  getCategoryCounts,
} from '../../core/registry/registryService';
import type {
  EffectCategoryId,
  EffectClassification,
} from '../../core/registry/types';
import { StatusBadge, getEffectStatusTone } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

type ClassificationFilter = EffectClassification | 'all';

function isFlagshipModule(moduleNumber?: string): boolean {
  if (!moduleNumber) {
    return false;
  }
  const num = Number(moduleNumber);
  return Number.isInteger(num) && num >= 1 && num <= 10;
}

export function ExploreView({
  navigationIntent,
  onOpenEffect,
}: ExploreViewProps): React.ReactElement {
  const { settings, favourites, effectConfigs, toggleFavourite } = useAppStore();

  const [query, setQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<EffectCategoryId | 'all'>('all');
  const [classification, setClassification] = useState<ClassificationFilter>(
    settings.defaultExploreClassification,
  );

  const lastConsumedIntentIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!navigationIntent || navigationIntent.intent.tab !== 'explore') {
      return;
    }
    if (navigationIntent.id === lastConsumedIntentIdRef.current) {
      return;
    }
    lastConsumedIntentIdRef.current = navigationIntent.id;

    const { intent } = navigationIntent;
    if (intent.category !== undefined) {
      setSelectedCategory(intent.category);
    }
    if (intent.classification !== undefined) {
      setClassification(intent.classification);
    }
    if (intent.query !== undefined) {
      setQuery(intent.query);
    }
  }, [navigationIntent]);

  const allEffects = useMemo(() => getAllEffects(), []);
  const categories = useMemo(() => getAllCategories(), []);
  const categoryCountMap = useMemo(() => {
    const map = new Map<EffectCategoryId, number>();
    for (const item of getCategoryCounts()) {
      map.set(item.categoryId, item.count);
    }
    return map;
  }, []);

  const filteredEffects = useMemo(
    () =>
      filterEffects({
        query,
        category: selectedCategory,
        classification,
      }),
    [query, selectedCategory, classification],
  );

  const activeCategoryMeta =
    selectedCategory === 'all' ? undefined : getCategoryById(selectedCategory);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCategory !== 'all' ||
    classification !== 'all';

  return (
    <div className="apex-stack-md">
      <header className="apex-page-header">
        <div>
          <h1 className="apex-page-title">Explore</h1>
          <p className="apex-page-subtitle">
            {filteredEffects.length} of {allEffects.length} modules across{' '}
            {categories.length} categories
          </p>
        </div>
      </header>

      {/* Search Bar */}
      <div className="apex-input-wrap">
        <span className="apex-input-icon" aria-hidden="true">
          <ApexIcon name="search" size={17} />
        </span>
        <input
          type="text"
          inputMode="search"
          className="apex-input apex-input-with-icon apex-input-with-clear"
          placeholder="Filter by name, module number, or tag..."
          aria-label="Filter Explore effects"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.length > 0 ? (
          <button
            type="button"
            className="apex-input-clear"
            aria-label="Clear filter search"
            onClick={() => {
              setQuery('');
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="close" size={16} />
          </button>
        ) : null}
      </div>

      {/* Classification Segmented Control */}
      <div
        className="apex-segmented"
        role="group"
        aria-label="Effect classification filter"
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'local', label: 'Local' },
            { id: 'connected', label: 'Connected' },
          ] as const
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            className="apex-segmented-btn"
            data-active={classification === option.id ? 'true' : 'false'}
            aria-pressed={classification === option.id}
            onClick={() => {
              setClassification(option.id);
              triggerFeedback('tap', settings);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* 15 Category Horizontal Pills */}
      <div
        className="apex-pill-scroll"
        role="region"
        aria-label="Effect categories"
      >
        <button
          type="button"
          className="apex-chip"
          data-active={selectedCategory === 'all' ? 'true' : 'false'}
          aria-pressed={selectedCategory === 'all'}
          onClick={() => {
            setSelectedCategory('all');
            triggerFeedback('tap', settings);
          }}
        >
          <span>All ({allEffects.length})</span>
        </button>

        {categories.map((category) => {
          const count = categoryCountMap.get(category.id) ?? 0;
          const isActive = selectedCategory === category.id;
          return (
            <button
              key={category.id}
              type="button"
              className="apex-chip"
              data-active={isActive ? 'true' : 'false'}
              aria-pressed={isActive}
              onClick={() => {
                setSelectedCategory(category.id);
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name={category.iconName} size={15} />
              <span>
                {category.title} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {activeCategoryMeta ? (
        <div className="apex-card" style={{ padding: '12px 14px' }}>
          <div className="apex-row-start">
            <span className="apex-icon-tile">
              <ApexIcon name={activeCategoryMeta.iconName} size={18} />
            </span>
            <div className="apex-flex-1">
              <div className="apex-title-sm">{activeCategoryMeta.title}</div>
              <p className="apex-caption">{activeCategoryMeta.description}</p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Effect Cards */}
      {filteredEffects.length > 0 ? (
        <div className="apex-stack-sm">
          {filteredEffects.map((effect) => {
            const isFavourite = favourites.includes(effect.id);
            const isConfigured = Boolean(effectConfigs[effect.id]);
            const category = getCategoryById(effect.category);
            const statusLabel = formatImplementationStatusLabel(
              effect.implementationStatus,
              effect.targetPhase,
              effect.capabilityRequirement,
            );
            const statusTone = getEffectStatusTone(
              effect.implementationStatus,
              effect.capabilityRequirement,
            );

            return (
              <article
                key={effect.id}
                className="apex-card apex-stack-sm"
                aria-label={effect.name}
              >
                <div className="apex-row" style={{ alignItems: 'flex-start' }}>
                  <div className="apex-row-start apex-flex-1">
                    <span className="apex-icon-tile">
                      <ApexIcon name={effect.iconName} size={18} />
                    </span>
                    <div className="apex-flex-1">
                      <div className="apex-row-start apex-wrap" style={{ gap: '6px' }}>
                        <h2 className="apex-title-sm">{effect.name}</h2>
                        {isFlagshipModule(effect.moduleNumber) ? (
                          <StatusBadge
                            label={`Module ${effect.moduleNumber}`}
                            tone="neutral"
                            mono
                          />
                        ) : null}
                      </div>
                      <p className="apex-caption">
                        {category?.title ?? effect.category}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="apex-icon-btn"
                    data-active={isFavourite ? 'true' : 'false'}
                    aria-pressed={isFavourite}
                    aria-label={
                      isFavourite
                        ? `Remove ${effect.name} from Favourites`
                        : `Add ${effect.name} to Favourites`
                    }
                    onClick={() => {
                      toggleFavourite(effect.id);
                      triggerFeedback('tap', settings);
                    }}
                  >
                    <ApexIcon
                      name={isFavourite ? 'star-filled' : 'star'}
                      size={18}
                    />
                  </button>
                </div>

                <p className="apex-body-sm">{effect.shortDescription}</p>

                <div className="apex-row-start apex-wrap" style={{ gap: '6px' }}>
                  <StatusBadge
                    label={effect.classification === 'local' ? 'Local' : 'Connected'}
                    tone={effect.classification === 'local' ? 'neutral' : 'accent'}
                  />
                  <StatusBadge label={statusLabel} tone={statusTone} dot />
                  {isConfigured ? (
                    <StatusBadge label="Configured" tone="accent" />
                  ) : null}
                </div>

                <button
                  type="button"
                  className="apex-btn apex-btn-secondary apex-btn-full"
                  onClick={() => onOpenEffect(effect.id)}
                >
                  <ApexIcon name="sliders" size={16} />
                  <span>Inspect / Configure</span>
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="apex-card apex-stack-sm">
          <p className="apex-body-sm">
            No modules match the active filters.
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
                setClassification('all');
                triggerFeedback('tap', settings);
              }}
            >
              Reset Filters
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
