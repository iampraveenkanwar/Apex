import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import { LocalPresentationSurface } from '../../core/presentation/LocalPresentationSurface';
import type { PresentationRole } from '../../core/presentation/types';
import { getEffectById } from '../../core/registry/registryService';
import type { EffectConfigPrimitive } from '../../core/registry/types';
import { useLongPressTrigger } from '../../core/triggers/triggerAdapters';
import { getLiveModuleComponent } from '../../modules/moduleCatalog';
import { ApexIcon } from '../icons/Icons';
import { StatusBadge } from './StatusBadge';

export interface PerformanceStageProps {
  readonly effectId: string | null;
  readonly onClose: () => void;
}

export function PerformanceStage({
  effectId,
  onClose,
}: PerformanceStageProps): React.ReactElement | null {
  const {
    settings,
    effectConfigs,
    saveEffectConfig,
    recordActivity,
  } = useAppStore();

  const effect = effectId ? getEffectById(effectId) : undefined;
  const ModuleComponent = effectId
    ? getLiveModuleComponent(effectId)
    : undefined;

  const [role, setRole] = useState<PresentationRole>('performer');
  const [exitProgress, setExitProgress] = useState<number>(0);

  const surface = useMemo(
    () => new LocalPresentationSurface('local-stage', 'performer', effectId),
    [effectId],
  );

  useEffect(() => {
    setRole('performer');
    setExitProgress(0);
    if (effectId && effect && ModuleComponent) {
      recordActivity(effectId, 'Prepped');
    }
    return () => {
      surface.dispose();
    };
  }, [effectId, effect, ModuleComponent, surface, recordActivity]);

  const handleReturnToPerformer = useCallback(() => {
    surface.setRole('performer');
    setRole('performer');
    setExitProgress(0);
    triggerFeedback('confirm', settings);
  }, [surface, settings]);

  const handleEnterSpectator = useCallback(() => {
    surface.setRole('spectator');
    setRole('spectator');
    setExitProgress(0);
  }, [surface]);

  const exitHoldHandlers = useLongPressTrigger({
    sourceId: 'spectator-exit-hold',
    durationMs: 1000,
    onTrigger: handleReturnToPerformer,
    onProgress: setExitProgress,
  });

  useEffect(() => {
    if (!effectId || role !== 'spectator') {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleReturnToPerformer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectId, role, handleReturnToPerformer]);

  const handleUpdateConfig = useCallback(
    (patch: Record<string, EffectConfigPrimitive>) => {
      if (!effect) {
        return;
      }
      const existing = effectConfigs[effect.id];
      const mergedValues: Record<string, EffectConfigPrimitive> = {
        ...effect.defaultConfig,
        ...(existing?.values ?? {}),
        ...patch,
      };
      saveEffectConfig(
        effect.id,
        mergedValues,
        existing?.performerCueNote ?? '',
      );
    },
    [effect, effectConfigs, saveEffectConfig],
  );

  if (!effect || !ModuleComponent) {
    return null;
  }

  const saved = effectConfigs[effect.id];
  const mergedConfig: Record<string, EffectConfigPrimitive> = {
    ...effect.defaultConfig,
    ...(saved?.values ?? {}),
  };

  if (role === 'spectator') {
    return (
      <div
        className="apex-stage-spectator"
        role="dialog"
        aria-modal="true"
        aria-label={`${effect.name} Spectator View`}
        data-testid="performance-stage-spectator"
      >
        {/* Deliberate covert hold-to-exit zone (top-left) */}
        <button
          type="button"
          className="apex-covert-exit-zone"
          aria-label="Hold to return to Performer Mode"
          data-testid="spectator-exit-zone"
          {...exitHoldHandlers}
        >
          {exitProgress > 0.28 ? (
            <span
              className="apex-covert-exit-ring"
              style={{ opacity: Math.min(1, (exitProgress - 0.28) * 1.4) }}
              aria-hidden="true"
            />
          ) : null}
        </button>

        <ModuleComponent
          effect={effect}
          role="spectator"
          config={mergedConfig}
          performerCueNote={saved?.performerCueNote ?? ''}
          onUpdateConfig={handleUpdateConfig}
          onEnterSpectator={handleEnterSpectator}
          onExitStage={onClose}
        />
      </div>
    );
  }

  return (
    <div
      className="apex-stage-performer"
      role="dialog"
      aria-modal="true"
      aria-label={`${effect.name} Performer Mode`}
      data-testid="performance-stage-performer"
    >
      <div className="apex-stage-shell">
        <header className="apex-stage-header">
          <div className="apex-row-start">
            <button
              type="button"
              className="apex-icon-btn"
              aria-label="Close Performance Stage"
              onClick={() => {
                triggerFeedback('tap', settings);
                onClose();
              }}
            >
              <ApexIcon name="close" size={18} />
            </button>
            <div>
              <div className="apex-title-sm">{effect.name}</div>
              <StatusBadge label="Performer Mode" tone="accent" dot />
            </div>
          </div>

          <button
            type="button"
            className="apex-btn apex-btn-primary"
            style={{ minHeight: 38, padding: '6px 12px', fontSize: '0.82rem' }}
            onClick={() => {
              triggerFeedback('tap', settings);
              handleEnterSpectator();
            }}
          >
            <ApexIcon name="eye" size={15} />
            <span>Go Live</span>
          </button>
        </header>

        <div className="apex-stage-body">
          <ModuleComponent
            effect={effect}
            role="performer"
            config={mergedConfig}
            performerCueNote={saved?.performerCueNote ?? ''}
            onUpdateConfig={handleUpdateConfig}
            onEnterSpectator={handleEnterSpectator}
            onExitStage={onClose}
          />
        </div>
      </div>
    </div>
  );
}
