import React, { useMemo, useState } from 'react';
import type { HomeViewProps } from '../../app/navigation';
import { transportRegistry } from '../../core/connectivity/transportRegistry';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import {
  filterEffects,
  formatImplementationStatusLabel,
  getAllCategories,
  getAllEffects,
  getCategoryById,
  getCategoryCounts,
  getEffectById,
} from '../../core/registry/registryService';
import type { EffectDefinition } from '../../core/registry/types';
import { StatusBadge, getEffectStatusTone } from '../../ui/components/StatusBadge';
import { ApexLogo } from '../../ui/icons/ApexLogo';
import { ApexIcon } from '../../ui/icons/Icons';

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) {
    return 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function getTransportStatusPill(status: string): {
  label: string;
  tone: 'neutral' | 'ok' | 'planned' | 'attention' | 'danger';
} {
  if (status === 'connected') {
    return { label: 'Connected', tone: 'ok' };
  }
  if (status === 'connecting') {
    return { label: 'Connecting', tone: 'attention' };
  }
  if (status === 'error') {
    return { label: 'Error', tone: 'danger' };
  }
  return { label: 'Unpaired', tone: 'planned' };
}

function isFlagshipModule(moduleNumber?: string): boolean {
  if (!moduleNumber) {
    return false;
  }
  const num = Number(moduleNumber);
  return Number.isInteger(num) && num >= 1 && num <= 10;
}

export function HomeView({
  onNavigate,
  onOpenEffect,
}: HomeViewProps): React.ReactElement {
  const {
    settings,
    favourites,
    quickLaunchIds,
    recentActivity,
    routines,
    toggleFavourite,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState<string>('');

  const transportStatus = transportRegistry.getActive().status;
  const statusPill = getTransportStatusPill(transportStatus);

  const allEffects = useMemo(() => getAllEffects(), []);
  const categories = useMemo(() => getAllCategories(), []);
  const categoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of getCategoryCounts()) {
      map.set(item.categoryId, item.count);
    }
    return map;
  }, []);

  const trimmedQuery = searchQuery.trim();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) {
      return [];
    }
    return filterEffects({ query: trimmedQuery });
  }, [trimmedQuery]);

  const quickLaunchEffects = useMemo(() => {
    const list: EffectDefinition[] = [];
    for (const id of quickLaunchIds) {
      const effect = getEffectById(id);
      if (effect) {
        list.push(effect);
      }
    }
    return list;
  }, [quickLaunchIds]);

  const recentEntries = useMemo(() => {
    const resolved: Array<{
      id: string;
      effect: EffectDefinition;
      action: 'Inspected' | 'Configured' | 'Prepped';
      timestamp: number;
    }> = [];

    for (const entry of recentActivity) {
      const effect = getEffectById(entry.effectId);
      if (effect) {
        resolved.push({
          id: entry.id,
          effect,
          action: entry.action,
          timestamp: entry.timestamp,
        });
      }
      if (resolved.length >= 5) {
        break;
      }
    }
    return resolved;
  }, [recentActivity]);

  const favouriteEffects = useMemo(() => {
    const list: EffectDefinition[] = [];
    for (const id of favourites) {
      const effect = getEffectById(id);
      if (effect) {
        list.push(effect);
      }
    }
    return list;
  }, [favourites]);

  const routinePreviewList = useMemo(() => routines.slice(0, 3), [routines]);

  return (
    <div className="apex-stack-lg">
      {/* Top Bar */}
      <header className="apex-row" style={{ minHeight: '44px' }}>
        <ApexLogo size={28} showWordmark />
        <button
          type="button"
          onClick={() => onNavigate({ tab: 'connection' })}
          aria-label={`Device connection status: ${statusPill.label}. Open Connection Centre`}
          style={{
            minHeight: '44px',
            display: 'inline-flex',
            alignItems: 'center',
            paddingLeft: '4px',
          }}
        >
          <StatusBadge label={statusPill.label} tone={statusPill.tone} dot />
        </button>
      </header>

      {/* Universal Live Search */}
      <section aria-label="Search effects">
        <div className="apex-input-wrap">
          <span className="apex-input-icon" aria-hidden="true">
            <ApexIcon name="search" size={17} />
          </span>
          <input
            type="text"
            inputMode="search"
            className="apex-input apex-input-with-icon apex-input-with-clear"
            placeholder={`Search all ${allEffects.length} effects, modules, or tags...`}
            aria-label="Search all effects"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              className="apex-input-clear"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery('');
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name="close" size={16} />
            </button>
          ) : null}
        </div>

        {trimmedQuery.length > 0 ? (
          <div className="apex-stack-sm" style={{ marginTop: '10px' }}>
            <div className="apex-section-header" style={{ marginBottom: 0 }}>
              <span className="apex-section-title">Search Results</span>
              <span className="apex-section-meta">
                {searchResults.length} match{searchResults.length === 1 ? '' : 'es'}
              </span>
            </div>
            {searchResults.length > 0 ? (
              <div className="apex-group">
                {searchResults.map((effect) => {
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
                    <button
                      key={effect.id}
                      type="button"
                      className="apex-list-row apex-list-row-interactive"
                      onClick={() => onOpenEffect(effect.id)}
                    >
                      <div className="apex-row-start apex-flex-1">
                        <span className="apex-icon-tile">
                          <ApexIcon name={effect.iconName} size={18} />
                        </span>
                        <div className="apex-flex-1">
                          <div className="apex-row-start" style={{ gap: '6px' }}>
                            <span className="apex-title-sm apex-truncate">
                              {effect.name}
                            </span>
                            {isFlagshipModule(effect.moduleNumber) ? (
                              <span className="apex-caption apex-mono">
                                #{effect.moduleNumber}
                              </span>
                            ) : null}
                          </div>
                          <p className="apex-caption apex-truncate">
                            {category?.title ?? effect.category}
                          </p>
                        </div>
                      </div>
                      <StatusBadge label={statusLabel} tone={statusTone} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="apex-card apex-stack-sm">
                <p className="apex-body-sm">
                  No effects matched &ldquo;{trimmedQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  onClick={() => {
                    setSearchQuery('');
                    triggerFeedback('tap', settings);
                  }}
                >
                  Clear Search
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Quick Launch */}
      <section aria-label="Quick Launch">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Quick Launch</h2>
          <span className="apex-section-meta">
            {quickLaunchEffects.length} pinned
          </span>
        </div>

        {quickLaunchEffects.length > 0 ? (
          <div className="apex-grid-2">
            {quickLaunchEffects.map((effect) => {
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
                <button
                  key={effect.id}
                  type="button"
                  className="apex-card apex-list-row-interactive apex-stack-sm"
                  style={{ textAlign: 'left', minHeight: '96px' }}
                  onClick={() => onOpenEffect(effect.id)}
                >
                  <div className="apex-row">
                    <span className="apex-icon-tile">
                      <ApexIcon name={effect.iconName} size={18} />
                    </span>
                    <StatusBadge label={statusLabel} tone={statusTone} />
                  </div>
                  <div>
                    <div className="apex-title-sm apex-truncate">{effect.name}</div>
                    <p className="apex-caption apex-truncate">
                      {getCategoryById(effect.category)?.shortTitle ?? effect.category}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="apex-card apex-stack-sm">
            <p className="apex-body-sm">
              No effects pinned to Quick Launch yet. Pin modules from Explore for rapid stage access.
            </p>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => onNavigate({ tab: 'explore' })}
            >
              <ApexIcon name="explore" size={16} />
              <span>Browse Explore Library</span>
            </button>
          </div>
        )}
      </section>

      {/* Recently Used & Configured */}
      <section aria-label="Recently used and configured">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Recently Used &amp; Configured</h2>
          {recentEntries.length > 0 ? (
            <span className="apex-section-meta">{recentEntries.length} recent</span>
          ) : null}
        </div>

        {recentEntries.length > 0 ? (
          <div className="apex-group">
            {recentEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="apex-list-row apex-list-row-interactive"
                onClick={() => onOpenEffect(entry.effect.id)}
              >
                <div className="apex-row-start apex-flex-1">
                  <span className="apex-icon-tile">
                    <ApexIcon name={entry.effect.iconName} size={17} />
                  </span>
                  <div className="apex-flex-1">
                    <div className="apex-title-sm apex-truncate">
                      {entry.effect.name}
                    </div>
                    <p className="apex-caption">
                      {entry.action} · {formatRelativeTime(entry.timestamp)}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  label={entry.action}
                  tone={entry.action === 'Configured' ? 'accent' : 'neutral'}
                />
              </button>
            ))}
          </div>
        ) : (
          <div className="apex-card apex-stack-sm">
            <p className="apex-body-sm">
              No recent activity yet. Inspect or configure any module to keep it handy here.
            </p>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => onNavigate({ tab: 'explore' })}
            >
              <span>Inspect Modules</span>
            </button>
          </div>
        )}
      </section>

      {/* Favourites */}
      <section aria-label="Favourites">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Favourites</h2>
          <span className="apex-section-meta">{favouriteEffects.length} saved</span>
        </div>

        {favouriteEffects.length > 0 ? (
          <div className="apex-group">
            {favouriteEffects.map((effect) => (
              <div key={effect.id} className="apex-list-row" style={{ padding: '4px 6px 4px 14px' }}>
                <button
                  type="button"
                  className="apex-row-start apex-flex-1"
                  style={{ minHeight: '44px', textAlign: 'left' }}
                  onClick={() => onOpenEffect(effect.id)}
                >
                  <span className="apex-icon-tile">
                    <ApexIcon name={effect.iconName} size={17} />
                  </span>
                  <div className="apex-flex-1">
                    <div className="apex-title-sm apex-truncate">{effect.name}</div>
                    <p className="apex-caption apex-truncate">
                      {getCategoryById(effect.category)?.title ?? effect.category}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  className="apex-icon-btn"
                  data-active="true"
                  aria-label={`Remove ${effect.name} from Favourites`}
                  onClick={() => {
                    toggleFavourite(effect.id);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="star-filled" size={18} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="apex-card apex-stack-sm">
            <p className="apex-body-sm">
              Star any effect in Explore to keep your go-to pieces one tap away.
            </p>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => onNavigate({ tab: 'explore' })}
            >
              <span>Explore Library</span>
            </button>
          </div>
        )}
      </section>

      {/* Custom Routines Overview */}
      <section aria-label="Custom routines overview">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Custom Routines</h2>
          <div className="apex-row-start" style={{ gap: '8px' }}>
            <span className="apex-section-meta">{routines.length} saved</span>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              style={{ minHeight: '36px', padding: '4px 10px', fontSize: '0.78rem' }}
              onClick={() => onNavigate({ tab: 'routines', createNew: true })}
            >
              <ApexIcon name="plus" size={14} />
              <span>New Routine</span>
            </button>
          </div>
        </div>

        {routinePreviewList.length > 0 ? (
          <div className="apex-group">
            {routinePreviewList.map((routine) => (
              <button
                key={routine.id}
                type="button"
                className="apex-list-row apex-list-row-interactive"
                onClick={() =>
                  onNavigate({ tab: 'routines', routineId: routine.id })
                }
              >
                <div className="apex-row-start apex-flex-1">
                  <span className="apex-icon-tile">
                    <ApexIcon name="routines" size={17} />
                  </span>
                  <div className="apex-flex-1">
                    <div className="apex-title-sm apex-truncate">{routine.name}</div>
                    <p className="apex-caption">
                      {routine.venue} · {routine.steps.length} step
                      {routine.steps.length === 1 ? '' : 's'} · {routine.targetMinutes} min
                    </p>
                  </div>
                </div>
                <ApexIcon name="chevron-right" size={16} />
              </button>
            ))}
            {routines.length > 3 ? (
              <button
                type="button"
                className="apex-list-row apex-list-row-interactive"
                onClick={() => onNavigate({ tab: 'routines' })}
              >
                <span className="apex-body-sm" style={{ color: 'var(--accent)' }}>
                  View all {routines.length} routines
                </span>
                <ApexIcon name="chevron-right" size={16} />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="apex-card apex-stack-sm">
            <p className="apex-body-sm">
              Organise multi-effect sets, transition cues, and rehearsal timings.
            </p>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => onNavigate({ tab: 'routines', createNew: true })}
            >
              <ApexIcon name="plus" size={16} />
              <span>Create First Routine</span>
            </button>
          </div>
        )}
      </section>

      {/* MY PERFORMANCE TOOLS */}
      <section aria-label="My Performance Tools">
        <div className="apex-section-header">
          <h2 className="apex-section-title-caps">MY PERFORMANCE TOOLS</h2>
          <span className="apex-section-meta">{categories.length} categories</span>
        </div>

        <div className="apex-grid-2">
          {categories.map((category) => {
            const count = categoryCountMap.get(category.id) ?? 0;
            return (
              <button
                key={category.id}
                type="button"
                className="apex-card apex-list-row-interactive apex-stack-xs"
                style={{ textAlign: 'left', minHeight: '84px' }}
                onClick={() =>
                  onNavigate({
                    tab: 'explore',
                    category: category.id,
                    classification: 'all',
                  })
                }
              >
                <div className="apex-row">
                  <span className="apex-icon-tile">
                    <ApexIcon name={category.iconName} size={17} />
                  </span>
                  <span className="apex-caption apex-tabular">
                    {count} {count === 1 ? 'effect' : 'effects'}
                  </span>
                </div>
                <div className="apex-title-sm" style={{ fontSize: '0.875rem' }}>
                  {category.title}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
