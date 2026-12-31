import React, { useRef, useState } from 'react';
import type { SettingsViewProps } from '../../app/navigation';
import { isVibrateSupported, triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import { MAX_BACKUP_BYTES } from '../../core/persistence/backupService';
import { APP_VERSION } from '../../core/persistence/storageKeys';
import type {
  AccentTheme,
  DeviceRole,
  ExploreClassificationDefault,
  PerformanceMode,
  StageDimness,
  SurfaceStyle,
} from '../../core/persistence/types';
import { SheetModal } from '../../ui/components/SheetModal';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexLogo } from '../../ui/icons/ApexLogo';
import { ApexIcon } from '../../ui/icons/Icons';

export function SettingsView({
  onNavigate,
}: SettingsViewProps): React.ReactElement {
  const {
    settings,
    favourites,
    quickLaunchIds,
    recentActivity,
    routines,
    effectConfigs,
    updateSettings,
    exportBackupData,
    restoreFromBackup,
    clearDataScope,
  } = useAppStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [dataBanner, setDataBanner] = useState<{
    tone: 'ok' | 'danger' | 'neutral';
    text: string;
  } | null>(null);
  const [resetAllModalOpen, setResetAllModalOpen] = useState<boolean>(false);

  const vibrateSupported = isVibrateSupported();
  const savedConfigCount = Object.keys(effectConfigs).length;

  const handleExportBackup = async (): Promise<void> => {
    try {
      const payload = await exportBackupData();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `apex-backup-${dateStr}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      triggerFeedback('confirm', settings);
      setDataBanner({
        tone: 'ok',
        text: `Exported apex-backup-${dateStr}.json (${routines.length} routines, ${savedConfigCount} configs).`,
      });
    } catch {
      triggerFeedback('warning', settings);
      setDataBanner({
        tone: 'danger',
        text: 'Unable to export JSON backup in this browser context.',
      });
    }
  };

  const handleRestoreFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    if (file.size > MAX_BACKUP_BYTES) {
      triggerFeedback('warning', settings);
      setDataBanner({
        tone: 'danger',
        text: `Backup file exceeds maximum allowed size of ${MAX_BACKUP_BYTES} bytes (1 MB).`,
      });
      return;
    }

    try {
      const text = await file.text();
      const result = await restoreFromBackup(text);
      if (result.ok) {
        triggerFeedback('confirm', settings);
        setDataBanner({
          tone: 'ok',
          text: `Backup "${file.name}" validated and restored successfully.`,
        });
      } else {
        triggerFeedback('warning', settings);
        setDataBanner({
          tone: 'danger',
          text: `Restore failed: ${result.error}`,
        });
      }
    } catch {
      triggerFeedback('warning', settings);
      setDataBanner({
        tone: 'danger',
        text: 'Could not read the selected backup file.',
      });
    }
  };

  return (
    <div className="apex-stack-lg">
      <header className="apex-page-header">
        <div>
          <h1 className="apex-page-title">Settings</h1>
          <p className="apex-page-subtitle">
            Low-light stage display, feedback, defaults &amp; local data
          </p>
        </div>
      </header>

      {/* Appearance */}
      <section aria-label="Appearance">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Appearance</h2>
        </div>

        <div className="apex-card apex-stack-md">
          <div className="apex-field">
            <span className="apex-field-label">Accent</span>
            <div className="apex-segmented" role="group" aria-label="Accent color">
              {(
                [
                  { id: 'silver', label: 'Silver' },
                  { id: 'violet', label: 'Muted Violet' },
                ] as ReadonlyArray<{ id: AccentTheme; label: string }>
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="apex-segmented-btn"
                  data-active={settings.accent === option.id ? 'true' : 'false'}
                  aria-pressed={settings.accent === option.id}
                  onClick={() => {
                    updateSettings({ accent: option.id });
                    triggerFeedback('tap', settings);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Stage Dimness</span>
            <div className="apex-segmented" role="group" aria-label="Stage dimness">
              {(
                [
                  { id: 'standard', label: 'Standard' },
                  { id: 'low-light', label: 'Low-Light' },
                  { id: 'ultra-dim', label: 'Ultra-Dim' },
                ] as ReadonlyArray<{ id: StageDimness; label: string }>
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="apex-segmented-btn"
                  data-active={settings.dimness === option.id ? 'true' : 'false'}
                  aria-pressed={settings.dimness === option.id}
                  onClick={() => {
                    updateSettings({ dimness: option.id });
                    triggerFeedback('tap', settings);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <span className="apex-field-hint">
              Applies a non-interactive low-light scrim for dark parlour or theatre wings.
            </span>
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Surface Style</span>
            <div className="apex-segmented" role="group" aria-label="Surface style">
              {(
                [
                  { id: 'glass', label: 'Liquid Glass' },
                  { id: 'solid', label: 'Solid Graphite' },
                ] as ReadonlyArray<{ id: SurfaceStyle; label: string }>
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="apex-segmented-btn"
                  data-active={settings.surfaceStyle === option.id ? 'true' : 'false'}
                  aria-pressed={settings.surfaceStyle === option.id}
                  onClick={() => {
                    updateSettings({ surfaceStyle: option.id });
                    triggerFeedback('tap', settings);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Feedback */}
      <section aria-label="Feedback">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Feedback</h2>
        </div>

        <div className="apex-group">
          <div className="apex-list-row">
            <div className="apex-flex-1">
              <div className="apex-field-label">Haptic Feedback</div>
              <p className="apex-caption">
                {vibrateSupported
                  ? 'Supported via navigator.vibrate on this device.'
                  : 'navigator.vibrate is unsupported on iOS Safari (safe no-op).'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Haptic Feedback"
              aria-checked={settings.hapticEnabled}
              className="apex-switch"
              onClick={() => {
                const nextVal = !settings.hapticEnabled;
                updateSettings({ hapticEnabled: nextVal });
                triggerFeedback('tap', { ...settings, hapticEnabled: nextVal });
              }}
            >
              <span className="apex-switch-track">
                <span className="apex-switch-thumb" />
              </span>
            </button>
          </div>

          <div className="apex-list-row">
            <div className="apex-flex-1">
              <div className="apex-field-label">Tactile Sound Click</div>
              <p className="apex-caption">
                Subtle low-gain Web Audio micro-click on confirmations.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Tactile Sound Click"
              aria-checked={settings.soundEnabled}
              className="apex-switch"
              onClick={() => {
                const nextVal = !settings.soundEnabled;
                updateSettings({ soundEnabled: nextVal });
                triggerFeedback('tap', { ...settings, soundEnabled: nextVal });
              }}
            >
              <span className="apex-switch-track">
                <span className="apex-switch-thumb" />
              </span>
            </button>
          </div>

          <div className="apex-list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
            <button
              type="button"
              className="apex-btn apex-btn-secondary apex-btn-full"
              onClick={() => {
                triggerFeedback('confirm', settings);
                setFeedbackNotice(
                  settings.hapticEnabled || settings.soundEnabled
                    ? 'Feedback confirmation triggered.'
                    : 'Both haptic and sound toggles are currently off.',
                );
              }}
            >
              <span>Test Feedback</span>
            </button>
            {feedbackNotice ? (
              <p className="apex-caption" role="status">
                {feedbackNotice}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Performance Defaults */}
      <section aria-label="Performance defaults">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Performance Defaults</h2>
        </div>

        <div className="apex-card apex-stack-md">
          <div className="apex-field">
            <span className="apex-field-label">Default Mode</span>
            <div className="apex-segmented" role="group" aria-label="Default performance mode">
              {(['Close-Up', 'Parlour', 'Stage'] as readonly PerformanceMode[]).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    className="apex-segmented-btn"
                    data-active={
                      settings.defaultPerformanceMode === mode ? 'true' : 'false'
                    }
                    aria-pressed={settings.defaultPerformanceMode === mode}
                    onClick={() => {
                      updateSettings({ defaultPerformanceMode: mode });
                      triggerFeedback('tap', settings);
                    }}
                  >
                    {mode}
                  </button>
                ),
              )}
            </div>
            <span className="apex-field-hint">
              Pre-selects the venue style when creating new routines.
            </span>
          </div>

          <div className="apex-field">
            <span className="apex-field-label">Default Explore Classification</span>
            <div
              className="apex-segmented"
              role="group"
              aria-label="Default explore classification"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'local', label: 'Local Only' },
                ] as ReadonlyArray<{ id: ExploreClassificationDefault; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="apex-segmented-btn"
                  data-active={
                    settings.defaultExploreClassification === opt.id
                      ? 'true'
                      : 'false'
                  }
                  aria-pressed={settings.defaultExploreClassification === opt.id}
                  onClick={() => {
                    updateSettings({ defaultExploreClassification: opt.id });
                    triggerFeedback('tap', settings);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Device & Receiver */}
      <section aria-label="Device and receiver settings">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Device &amp; Receiver</h2>
        </div>

        <div className="apex-group">
          <div className="apex-list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
            <div className="apex-field">
              <span className="apex-field-label">Default Role</span>
              <div className="apex-segmented" role="group" aria-label="Default device role">
                {(
                  [
                    { id: 'performer', label: 'Performer' },
                    { id: 'receiver', label: 'Spectator Receiver' },
                  ] as ReadonlyArray<{ id: DeviceRole; label: string }>
                ).map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    className="apex-segmented-btn"
                    data-active={
                      settings.defaultRole === role.id ? 'true' : 'false'
                    }
                    aria-pressed={settings.defaultRole === role.id}
                    onClick={() => {
                      updateSettings({ defaultRole: role.id });
                      triggerFeedback('tap', settings);
                    }}
                  >
                    {role.label}
                  </button>
                ))}
              </div>
              <span className="apex-field-hint">
                Phase 4 Pairing Default (used by Receiver Preview in Phase 1).
              </span>
            </div>
          </div>

          <div className="apex-list-row">
            <div className="apex-flex-1">
              <div className="apex-field-label">Keep Receiver Dimmed</div>
              <p className="apex-caption">
                Subdues Spectator Receiver standby brightness between reveals.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Keep Receiver Dimmed"
              aria-checked={settings.receiverKeepDimmed}
              className="apex-switch"
              onClick={() => {
                updateSettings({
                  receiverKeepDimmed: !settings.receiverKeepDimmed,
                });
                triggerFeedback('tap', settings);
              }}
            >
              <span className="apex-switch-track">
                <span className="apex-switch-thumb" />
              </span>
            </button>
          </div>

          <button
            type="button"
            className="apex-list-row apex-list-row-interactive"
            onClick={() => onNavigate({ tab: 'connection' })}
          >
            <div className="apex-row-start">
              <ApexIcon name="connection" size={18} />
              <span className="apex-field-label">Open Connection Diagnostics</span>
            </div>
            <ApexIcon name="chevron-right" size={16} />
          </button>
        </div>
      </section>

      {/* Data Management */}
      <section aria-label="Data management">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Data Management</h2>
          <span className="apex-section-meta">Local IndexedDB</span>
        </div>

        <div className="apex-card apex-stack-md">
          {/* Live Counts Summary */}
          <div className="apex-row-start apex-wrap" style={{ gap: '6px' }}>
            <StatusBadge label={`${favourites.length} favourites`} tone="neutral" />
            <StatusBadge
              label={`${quickLaunchIds.length} pinned`}
              tone="neutral"
            />
            <StatusBadge
              label={`${recentActivity.length} recents`}
              tone="neutral"
            />
            <StatusBadge label={`${routines.length} routines`} tone="neutral" />
            <StatusBadge label={`${savedConfigCount} configs`} tone="neutral" />
          </div>

          {/* Export & Restore */}
          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => {
                void handleExportBackup();
              }}
            >
              <ApexIcon name="download" size={16} />
              <span>Export JSON Backup</span>
            </button>

            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <ApexIcon name="upload" size={16} />
              <span>Restore JSON Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Restore JSON Backup file"
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleRestoreFileChange(e);
              }}
            />
          </div>

          {dataBanner ? (
            <div className="apex-banner" data-tone={dataBanner.tone} role="status">
              <ApexIcon
                name={dataBanner.tone === 'ok' ? 'check' : 'warning'}
                size={17}
              />
              <span>{dataBanner.text}</span>
            </div>
          ) : null}

          {/* Selective Clear */}
          <div className="apex-stack-xs">
            <span className="apex-field-label">Selective Clear</span>
            <div className="apex-grid-2">
              <button
                type="button"
                className="apex-btn apex-btn-ghost"
                onClick={() => {
                  void clearDataScope('recents').then(() => {
                    triggerFeedback('tap', settings);
                    setDataBanner({
                      tone: 'neutral',
                      text: 'Cleared recent activity history.',
                    });
                  });
                }}
              >
                <span>Clear Recents</span>
              </button>
              <button
                type="button"
                className="apex-btn apex-btn-ghost"
                onClick={() => {
                  void clearDataScope('configs').then(() => {
                    triggerFeedback('tap', settings);
                    setDataBanner({
                      tone: 'neutral',
                      text: 'Cleared saved effect configurations.',
                    });
                  });
                }}
              >
                <span>Clear Configs</span>
              </button>
            </div>
            <button
              type="button"
              className="apex-btn apex-btn-ghost apex-btn-full"
              onClick={() => {
                void clearDataScope('routines').then(() => {
                  triggerFeedback('tap', settings);
                  setDataBanner({
                    tone: 'neutral',
                    text: 'Cleared all saved routines.',
                  });
                });
              }}
            >
              <span>Clear Routines</span>
            </button>
          </div>

          {/* Reset All Data */}
          <button
            type="button"
            className="apex-btn apex-btn-danger apex-btn-full"
            onClick={() => {
              setResetAllModalOpen(true);
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="trash" size={16} />
            <span>Reset All Data</span>
          </button>
        </div>
      </section>

      {/* About */}
      <section aria-label="About Apex">
        <div className="apex-section-header">
          <h2 className="apex-section-title">About</h2>
        </div>

        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <ApexLogo size={26} showWordmark />
            <StatusBadge label={`v${APP_VERSION}`} tone="neutral" mono />
          </div>

          <p className="apex-body-sm">
            Phase 1 provides the Apex design system, 5-tab iPhone shell, central 15-category
            effect registry, pre-show configuration storage, routine cue sheets, connection
            diagnostics, and offline Service Worker shell. Live trick engines (Modules 01–10)
            and two-device sync activate in Phases 2–5.
          </p>

          <div className="apex-banner">
            <ApexIcon name="phone" size={18} />
            <div className="apex-stack-xs">
              <strong style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                iOS Add to Home Screen
              </strong>
              <span>
                In iPhone Safari, tap Share, choose &ldquo;Add to Home Screen&rdquo;, and
                launch Apex from your Home Screen for full-bleed dark-mode standalone
                operation offline.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Reset All Data Confirmation Modal */}
      <SheetModal
        open={resetAllModalOpen}
        onClose={() => setResetAllModalOpen(false)}
        title="Reset All Data"
        subtitle="Confirm complete local wipe"
      >
        <div className="apex-stack-md">
          <div className="apex-banner" data-tone="danger">
            <ApexIcon name="warning" size={18} />
            <span>
              This will permanently erase all saved routines, effect configurations,
              favourites, Quick Launch pins, recent activity, and appearance settings on
              this device.
            </span>
          </div>

          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => setResetAllModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="apex-btn apex-btn-danger"
              onClick={() => {
                void clearDataScope('all').then(() => {
                  setResetAllModalOpen(false);
                  triggerFeedback('warning', settings);
                  setDataBanner({
                    tone: 'neutral',
                    text: 'All local Apex data and settings have been reset.',
                  });
                });
              }}
            >
              Confirm Reset
            </button>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
