import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConnectionViewProps } from '../../app/navigation';
import { sharedBroadcastTransport } from '../../core/connectivity/BroadcastChannelTransport';
import { sharedWebSocketTransport } from '../../core/connectivity/WebSocketRelayTransport';
import {
  IOS_SAFARI_BLE_DISCLOSURE,
  collectBrowserDiagnosticItems,
} from '../../core/connectivity/diagnostics';
import {
  buildReceiverUrl,
  generateSecurePairingToken,
  type PairingSession,
} from '../../core/connectivity/pairingProtocol';
import {
  generateLocalPreviewCode,
  validatePairingInput,
} from '../../core/connectivity/transportRegistry';
import type {
  DiagnosticState,
  PairingValidationResult,
  TransportDiagnosticItem,
  TransportStatus,
} from '../../core/connectivity/types';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { FutureTransportPreference } from '../../core/persistence/types';
import { QrCodeSvg } from '../../ui/components/QrCodeSvg';
import { SheetModal } from '../../ui/components/SheetModal';
import { StatusBadge, type StatusBadgeTone } from '../../ui/components/StatusBadge';
import { ApexLogo } from '../../ui/icons/ApexLogo';
import { ApexIcon } from '../../ui/icons/Icons';

function mapDiagnosticTone(status: DiagnosticState): {
  label: string;
  tone: StatusBadgeTone;
} {
  switch (status) {
    case 'available':
      return { label: 'Available', tone: 'ok' };
    case 'unavailable':
      return { label: 'Unavailable', tone: 'attention' };
    case 'unsupported':
      return { label: 'Unsupported', tone: 'danger' };
    case 'info':
      return { label: 'Info', tone: 'neutral' };
  }
}

function mapConnectionBadge(status: TransportStatus): {
  label: string;
  tone: StatusBadgeTone;
} {
  switch (status) {
    case 'connected':
      return { label: 'Connected', tone: 'ok' };
    case 'connecting':
      return { label: 'Awaiting Peer', tone: 'accent' };
    case 'error':
      return { label: 'Error', tone: 'danger' };
    case 'unconfigured':
      return { label: 'Unconfigured', tone: 'planned' };
    case 'disconnected':
    default:
      return { label: 'Disconnected', tone: 'planned' };
  }
}

export function ConnectionView({
  onNavigate,
}: ConnectionViewProps): React.ReactElement {
  const { settings, updateSettings } = useAppStore();

  const [transportStatus, setTransportStatus] = useState<TransportStatus>(
    sharedBroadcastTransport.status,
  );
  const [session, setSession] = useState<PairingSession | null>(
    sharedBroadcastTransport.getSession(),
  );

  const [pairingInput, setPairingInput] = useState<string>('');
  const [validationResult, setValidationResult] =
    useState<PairingValidationResult | null>(null);
  const [pairingNotice, setPairingNotice] = useState<string | null>(null);
  const [testResultText, setTestResultText] = useState<string | null>(null);
  const [receiverPreviewOpen, setReceiverPreviewOpen] = useState<boolean>(false);

  // Quick Push Tester state
  const [pushTitle, setPushTitle] = useState<string>('Prediction');
  const [pushOutcome, setPushOutcome] = useState<string>('Seven of Diamonds');

  // Optional wss:// relay state
  const [relayUrlInput, setRelayUrlInput] = useState<string>(
    sharedWebSocketTransport.getRelayUrl() ?? '',
  );
  const [relayNotice, setRelayNotice] = useState<string | null>(null);

  // QR Scanner modal state
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [scannerNotice, setScannerNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [diagnostics, setDiagnostics] = useState<readonly TransportDiagnosticItem[]>(
    [],
  );
  const [diagnosticsUpdatedAt, setDiagnosticsUpdatedAt] = useState<number | null>(
    null,
  );

  useEffect(() => {
    const unsub = sharedBroadcastTransport.subscribe({
      onStatusChange: (nextStatus, nextSession) => {
        setTransportStatus(nextStatus);
        setSession(nextSession);
      },
    });
    return unsub;
  }, []);

  const refreshDiagnostics = useCallback(
    async (withFeedback: boolean) => {
      const items = await collectBrowserDiagnosticItems();
      setDiagnostics(items);
      setDiagnosticsUpdatedAt(Date.now());
      if (withFeedback) {
        triggerFeedback('tap', settings);
      }
    },
    [settings],
  );

  useEffect(() => {
    let active = true;
    void collectBrowserDiagnosticItems().then((items) => {
      if (active) {
        setDiagnostics(items);
        setDiagnosticsUpdatedAt(Date.now());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const receiverUrl = useMemo(() => {
    if (!session || typeof window === 'undefined') {
      return null;
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    return buildReceiverUrl(base, session.roomCode, session.token);
  }, [session]);

  const stopScannerCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!scannerOpen) {
      stopScannerCamera();
      return;
    }
    let active = true;
    let rafId: number | null = null;

    async function startScan() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setScannerNotice(
          'Camera access is unavailable in this browser context. Paste the pairing URL or room code manually.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const BarcodeCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (
                src: HTMLVideoElement,
              ) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeCtor) {
          setScannerNotice(
            'Camera active, but native BarcodeDetector is not supported on this browser (e.g. iOS Safari). Use the iPhone Camera app to scan the QR link or paste the room code below.',
          );
          return;
        }

        const detector = new BarcodeCtor({ formats: ['qr_code'] });
        setScannerNotice('Point camera at an Apex pairing QR code...');

        const scanLoop = async () => {
          if (!active || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              setPairingInput(raw);
              setValidationResult(validatePairingInput(raw));
              setScannerOpen(false);
              triggerFeedback('confirm', settings);
              return;
            }
          } catch {
            // Continue scanning
          }
          rafId = window.requestAnimationFrame(() => {
            void scanLoop();
          });
        };
        rafId = window.requestAnimationFrame(() => {
          void scanLoop();
        });
      } catch {
        setScannerNotice(
          'Camera permission was denied or no camera is available. Paste the pairing URI or room code manually.',
        );
      }
    }

    void startScan();

    return () => {
      active = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      stopScannerCamera();
    };
  }, [scannerOpen, stopScannerCamera, settings]);

  const handleGenerateQrSession = async (): Promise<void> => {
    const code = generateLocalPreviewCode();
    const token = generateSecurePairingToken(16);
    setPairingNotice(null);
    setTestResultText(null);
    try {
      await sharedBroadcastTransport.startSession({
        roomCode: code,
        token,
        role: 'performer',
        deviceName: 'Performer iPhone',
      });
      const uri = `apex://pair?room=${code}`;
      setPairingInput(uri);
      setValidationResult(validatePairingInput(uri));
      triggerFeedback('confirm', settings);
    } catch (err) {
      setPairingNotice(
        err instanceof Error ? err.message : 'Unable to start pairing session.',
      );
      triggerFeedback('warning', settings);
    }
  };

  const handleValidateAndJoin = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const result = validatePairingInput(pairingInput);
    setValidationResult(result);
    setTestResultText(null);

    if (!result.valid || !result.normalizedCode) {
      triggerFeedback('warning', settings);
      return;
    }

    let token = generateSecurePairingToken(16);
    try {
      if (pairingInput.includes('://')) {
        const parsed = new URL(pairingInput.trim());
        const urlToken = parsed.searchParams.get('token');
        if (urlToken && /^[A-Za-z0-9]{6,64}$/.test(urlToken)) {
          token = urlToken;
        }
      }
    } catch {
      // Fallback to generated token
    }

    try {
      await sharedBroadcastTransport.startSession({
        roomCode: result.normalizedCode,
        token,
        role: settings.defaultRole === 'receiver' ? 'receiver' : 'performer',
        deviceName:
          settings.defaultRole === 'receiver'
            ? 'Spectator Receiver'
            : 'Performer iPhone',
      });
      setPairingNotice(
        `Room ${result.normalizedCode} opened on BroadcastChannel. Launch Receiver Screen in a second tab to complete pairing.`,
      );
      triggerFeedback('confirm', settings);
    } catch (err) {
      setPairingNotice(
        err instanceof Error ? err.message : 'Failed to open pairing room.',
      );
      triggerFeedback('warning', settings);
    }
  };

  const handleTestConnection = async (): Promise<void> => {
    const res = await sharedBroadcastTransport.testConnection(1200);
    if (res.ok) {
      setTestResultText(`Healthy · Round-trip ${res.latencyMs} ms`);
      triggerFeedback('confirm', settings);
    } else {
      setTestResultText(
        'No peer response within 1.2s — ensure Receiver Screen is open in another tab/window.',
      );
      triggerFeedback('warning', settings);
    }
  };

  const handleLaunchReceiverScreen = (): void => {
    if (!receiverUrl || typeof window === 'undefined') {
      return;
    }
    triggerFeedback('tap', settings);
    window.open(receiverUrl, '_blank', 'noopener');
  };

  const handleCopyPairingLink = async (): Promise<void> => {
    if (!receiverUrl || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(receiverUrl);
      setPairingNotice('Receiver pairing URL copied to clipboard.');
      triggerFeedback('confirm', settings);
    } catch {
      setPairingNotice('Clipboard write blocked by browser.');
    }
  };

  const handleSaveRelayUrl = (event: React.FormEvent): void => {
    event.preventDefault();
    const res = sharedWebSocketTransport.setRelayUrl(relayUrlInput);
    if (res.ok) {
      setRelayNotice(
        relayUrlInput.trim()
          ? 'Custom WebSocket relay URL validated and saved for this session.'
          : 'WebSocket relay cleared (unconfigured).',
      );
      triggerFeedback('confirm', settings);
    } else {
      setRelayNotice(res.error ?? 'Invalid relay URL.');
      triggerFeedback('warning', settings);
    }
  };

  const statusBadge = mapConnectionBadge(transportStatus);

  return (
    <div className="apex-stack-lg">
      <header className="apex-page-header">
        <div>
          <h1 className="apex-page-title">Connection</h1>
          <p className="apex-page-subtitle">
            QR pairing, receiver screen &amp; transport health
          </p>
        </div>
        <StatusBadge label={statusBadge.label} tone={statusBadge.tone} dot />
      </header>

      {/* Honest Connection Status Card */}
      <section aria-label="Connection status">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <div className="apex-row-start">
              <span className="apex-icon-tile">
                <ApexIcon name="connection" size={18} />
              </span>
              <div>
                <h2 className="apex-title-sm">
                  {transportStatus === 'connected'
                    ? `Connected · ${session?.peerDeviceName ?? 'Receiver'}`
                    : transportStatus === 'connecting'
                      ? `Awaiting Peer · Room ${session?.roomCode ?? '—'}`
                      : 'Unpaired · Disconnected'}
                </h2>
                <p className="apex-caption">
                  {sharedBroadcastTransport.label}
                </p>
              </div>
            </div>
            <StatusBadge
              label={
                session?.health === 'healthy'
                  ? 'Healthy'
                  : session?.health === 'stale'
                    ? 'Stale'
                    : 'Idle'
              }
              tone={
                session?.health === 'healthy'
                  ? 'ok'
                  : session?.health === 'stale'
                    ? 'attention'
                    : 'neutral'
              }
            />
          </div>

          {session ? (
            <div className="apex-row apex-wrap" style={{ gap: 8 }}>
              <span className="apex-caption apex-mono">
                Room: {session.roomCode}
              </span>
              <span className="apex-caption apex-mono">
                Health: {session.health}
                {session.latencyMs !== null ? ` (${session.latencyMs} ms)` : ''}
              </span>
            </div>
          ) : (
            <p className="apex-body-sm">
              Generate a QR pairing session to pair with a Spectator Receiver window on
              this device, or configure a custom <code className="apex-mono">wss://</code>{' '}
              relay for cross-device shows.
            </p>
          )}

          {session ? (
            <div className="apex-grid-2" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="apex-btn apex-btn-secondary"
                onClick={() => {
                  void handleTestConnection();
                }}
              >
                <ApexIcon name="refresh" size={15} />
                <span>Test Connection</span>
              </button>
              {transportStatus === 'disconnected' ? (
                <button
                  type="button"
                  className="apex-btn apex-btn-primary"
                  onClick={() => {
                    void sharedBroadcastTransport.connect();
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="link" size={15} />
                  <span>Reconnect</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="apex-btn apex-btn-ghost"
                  onClick={() => {
                    void sharedBroadcastTransport.disconnect();
                    setTestResultText(null);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="close" size={15} />
                  <span>Disconnect</span>
                </button>
              )}
            </div>
          ) : null}

          {testResultText ? (
            <p className="apex-caption" role="status" style={{ color: 'var(--text-primary)' }}>
              {testResultText}
            </p>
          ) : null}
        </div>
      </section>

      {/* QR Pairing & Receiver Launch */}
      <section aria-label="QR Pairing and Receiver Launch">
        <div className="apex-section-header">
          <h2 className="apex-section-title">QR Pairing &amp; Receiver Screen</h2>
        </div>

        <div className="apex-card apex-stack-md">
          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-primary"
              onClick={() => {
                void handleGenerateQrSession();
              }}
            >
              <ApexIcon name="sparkles" size={16} />
              <span>Generate Pairing QR</span>
            </button>
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => {
                setScannerNotice(null);
                setScannerOpen(true);
                triggerFeedback('tap', settings);
              }}
            >
              <ApexIcon name="camera" size={16} />
              <span>Scan Pairing QR</span>
            </button>
          </div>

          {receiverUrl && session ? (
            <div
              className="apex-stack-sm"
              style={{ alignItems: 'center', textAlign: 'center' }}
              data-testid="pairing-qr-panel"
            >
              <QrCodeSvg
                value={receiverUrl}
                size={176}
                label={`Pairing QR for room ${session.roomCode}`}
              />
              <span className="apex-caption apex-mono">
                Room {session.roomCode} · Expires in 30m
              </span>
              <div className="apex-grid-2" style={{ width: '100%' }}>
                <button
                  type="button"
                  className="apex-btn apex-btn-secondary"
                  onClick={handleLaunchReceiverScreen}
                >
                  <ApexIcon name="eye" size={16} />
                  <span>Launch Receiver</span>
                </button>
                <button
                  type="button"
                  className="apex-btn apex-btn-ghost"
                  onClick={() => {
                    void handleCopyPairingLink();
                  }}
                >
                  <ApexIcon name="link" size={16} />
                  <span>Copy Link</span>
                </button>
              </div>
            </div>
          ) : null}

          {pairingNotice ? (
            <p className="apex-caption" role="status" style={{ color: 'var(--status-ok)' }}>
              {pairingNotice}
            </p>
          ) : null}
        </div>
      </section>

      {/* Live Performer Push Tester (when session active) */}
      {session && transportStatus !== 'disconnected' ? (
        <section aria-label="Receiver live push controls">
          <div className="apex-section-header">
            <h2 className="apex-section-title">Live Receiver Push</h2>
          </div>
          <div className="apex-card apex-stack-sm">
            <div className="apex-grid-2">
              <div className="apex-field">
                <label htmlFor="push-title" className="apex-field-label">
                  Title
                </label>
                <input
                  id="push-title"
                  type="text"
                  maxLength={80}
                  className="apex-input"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                />
              </div>
              <div className="apex-field">
                <label htmlFor="push-outcome" className="apex-field-label">
                  Outcome
                </label>
                <input
                  id="push-outcome"
                  type="text"
                  maxLength={200}
                  className="apex-input"
                  value={pushOutcome}
                  onChange={(e) => setPushOutcome(e.target.value)}
                />
              </div>
            </div>
            <div className="apex-grid-2">
              <button
                type="button"
                className="apex-btn apex-btn-primary"
                onClick={() => {
                  sharedBroadcastTransport.sendCommand({
                    type: 'push-reveal',
                    roomCode: session.roomCode,
                    token: session.token,
                    title: pushTitle,
                    outcome: pushOutcome,
                    style: 'prediction',
                  });
                  triggerFeedback('confirm', settings);
                }}
              >
                <ApexIcon name="sparkles" size={15} />
                <span>Push Reveal</span>
              </button>
              <button
                type="button"
                className="apex-btn apex-btn-secondary"
                onClick={() => {
                  sharedBroadcastTransport.sendCommand({
                    type: 'set-standby',
                    roomCode: session.roomCode,
                    token: session.token,
                    message: 'Focus on your thought...',
                    dimmed: settings.receiverKeepDimmed,
                  });
                  triggerFeedback('tap', settings);
                }}
              >
                <ApexIcon name="refresh" size={15} />
                <span>Standby</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* iOS Safari Capability Disclosure */}
      <section aria-label="iOS Safari Bluetooth disclosure">
        <div className="apex-banner" data-tone="attention">
          <ApexIcon name="warning" size={18} />
          <div className="apex-stack-xs">
            <strong style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              iOS Safari Capability Disclosure
            </strong>
            <span>{IOS_SAFARI_BLE_DISCLOSURE}</span>
          </div>
        </div>
      </section>

      {/* Pairing Payload Validator & Manual Join */}
      <section aria-label="Pairing payload validator and manual join">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Manual Room / URI Join</h2>
        </div>

        <form className="apex-card apex-stack-md" onSubmit={(e) => { void handleValidateAndJoin(e); }}>
          <div className="apex-field">
            <label htmlFor="apex-pairing-input" className="apex-field-label">
              Pairing URI or Room Code
            </label>
            <div className="apex-input-wrap">
              <input
                id="apex-pairing-input"
                type="text"
                className="apex-input apex-mono apex-input-with-clear"
                maxLength={256}
                placeholder="apex://pair?room=APX94K or APX94K"
                value={pairingInput}
                onChange={(e) => {
                  setPairingInput(e.target.value);
                  setValidationResult(null);
                }}
              />
              {pairingInput.length > 0 ? (
                <button
                  type="button"
                  className="apex-input-clear"
                  aria-label="Clear pairing input"
                  onClick={() => {
                    setPairingInput('');
                    setValidationResult(null);
                    triggerFeedback('tap', settings);
                  }}
                >
                  <ApexIcon name="close" size={16} />
                </button>
              ) : null}
            </div>
            <span className="apex-field-hint">
              Validates URI syntax and opens a same-origin BroadcastChannel room.
            </span>
          </div>

          <button type="submit" className="apex-btn apex-btn-secondary apex-btn-full">
            <ApexIcon name="check" size={16} />
            <span>Validate &amp; Join Room</span>
          </button>

          {validationResult ? (
            <div
              className="apex-banner"
              data-tone={validationResult.valid ? 'ok' : 'danger'}
              role="status"
            >
              <ApexIcon
                name={validationResult.valid ? 'check' : 'warning'}
                size={17}
              />
              <span>{validationResult.message}</span>
            </div>
          ) : null}
        </form>
      </section>

      {/* Optional Custom WebSocket Relay */}
      <section aria-label="Custom WebSocket Relay">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Cross-Device Relay (Optional Backend)</h2>
        </div>

        <form className="apex-card apex-stack-sm" onSubmit={handleSaveRelayUrl}>
          <div className="apex-field">
            <label htmlFor="apex-relay-url" className="apex-field-label">
              Custom WebSocket Relay URL (wss://)
            </label>
            <input
              id="apex-relay-url"
              type="url"
              className="apex-input apex-mono"
              placeholder="wss://your-relay.example.com"
              value={relayUrlInput}
              onChange={(e) => {
                setRelayUrlInput(e.target.value);
                setRelayNotice(null);
              }}
            />
            <span className="apex-field-hint">
              Required only for cross-device internet/cellular pairing. No secrets or default servers are bundled.
            </span>
          </div>
          <button type="submit" className="apex-btn apex-btn-ghost apex-btn-full">
            <ApexIcon name="sliders" size={16} />
            <span>Save Relay Endpoint</span>
          </button>
          {relayNotice ? (
            <p className="apex-caption" role="status">
              {relayNotice}
            </p>
          ) : null}
        </form>
      </section>

      {/* Receiver Screen Preview (In-App) */}
      <section aria-label="Receiver screen preview">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Receiver Screen Preview</h2>
        </div>

        <div className="apex-card apex-stack-sm">
          <p className="apex-body-sm">
            Inspect the Spectator Receiver standby canvas locally to verify low-light
            dimming and role settings.
          </p>
          <button
            type="button"
            className="apex-btn apex-btn-secondary apex-btn-full"
            onClick={() => {
              setReceiverPreviewOpen(true);
              triggerFeedback('tap', settings);
            }}
          >
            <ApexIcon name="eye" size={17} />
            <span>Open Receiver Screen Preview</span>
          </button>
        </div>
      </section>

      {/* Transport Adapter Diagnostics */}
      <section aria-label="Transport adapter diagnostics">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Transport Adapter Diagnostics</h2>
          <button
            type="button"
            className="apex-btn apex-btn-secondary"
            style={{ minHeight: '36px', padding: '4px 10px', fontSize: '0.78rem' }}
            onClick={() => {
              void refreshDiagnostics(true);
            }}
          >
            <ApexIcon name="refresh" size={14} />
            <span>Refresh Diagnostics</span>
          </button>
        </div>

        <div className="apex-group">
          {diagnostics.map((item) => {
            const badge = mapDiagnosticTone(item.status);
            return (
              <div key={item.id} className="apex-list-row">
                <div className="apex-flex-1">
                  <div className="apex-title-sm" style={{ fontSize: '0.875rem' }}>
                    {item.label}
                  </div>
                  <p className="apex-caption">{item.detail}</p>
                </div>
                <StatusBadge label={badge.label} tone={badge.tone} />
              </div>
            );
          })}
        </div>

        {diagnosticsUpdatedAt ? (
          <p className="apex-caption" style={{ marginTop: '6px', paddingLeft: '2px' }}>
            Checked locally at{' '}
            {new Date(diagnosticsUpdatedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </p>
        ) : null}
      </section>

      {/* Connection Preferences */}
      <section aria-label="Connection preferences">
        <div className="apex-section-header">
          <h2 className="apex-section-title">Connection Preferences</h2>
        </div>

        <div className="apex-group">
          <div className="apex-list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
            <label
              htmlFor="apex-preferred-transport"
              className="apex-field-label"
            >
              Preferred Future Transport
            </label>
            <select
              id="apex-preferred-transport"
              className="apex-select"
              value={settings.preferredTransport}
              onChange={(e) => {
                updateSettings({
                  preferredTransport: e.target.value as FutureTransportPreference,
                });
                triggerFeedback('tap', settings);
              }}
            >
              <option value="auto">Auto (TBD)</option>
              <option value="websocket">WebSocket Relay</option>
              <option value="supabase-realtime">Supabase Realtime</option>
              <option value="webrtc">WebRTC P2P</option>
            </select>
          </div>

          <div className="apex-list-row">
            <div className="apex-flex-1">
              <div className="apex-field-label">Auto-Reconnect</div>
              <p className="apex-caption">
                Automatically rejoin last room when transport drops.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Auto-Reconnect"
              aria-checked={settings.autoReconnect}
              className="apex-switch"
              onClick={() => {
                updateSettings({ autoReconnect: !settings.autoReconnect });
                triggerFeedback('tap', settings);
              }}
            >
              <span className="apex-switch-track">
                <span className="apex-switch-thumb" />
              </span>
            </button>
          </div>

          <div className="apex-list-row">
            <div className="apex-flex-1">
              <div className="apex-field-label">Receiver Keep Dimmed</div>
              <p className="apex-caption">
                Keep Spectator Receiver display subdued between live pushes.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Receiver Keep Dimmed"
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
        </div>

        <div style={{ marginTop: '10px' }}>
          <button
            type="button"
            className="apex-btn apex-btn-ghost apex-btn-full"
            onClick={() => onNavigate({ tab: 'settings' })}
          >
            <ApexIcon name="settings" size={16} />
            <span>Device Role &amp; App Settings</span>
          </button>
        </div>
      </section>

      {/* QR Scanner SheetModal */}
      <SheetModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan Pairing QR Code"
        subtitle="Camera QR Reader"
        footer={
          <button
            type="button"
            className="apex-btn apex-btn-secondary apex-btn-full"
            onClick={() => setScannerOpen(false)}
          >
            Close Scanner
          </button>
        }
      >
        <div className="apex-stack-md">
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              width: '100%',
              borderRadius: 14,
              background: '#050507',
              minHeight: 220,
              objectFit: 'cover',
            }}
          />
          {scannerNotice ? (
            <p className="apex-body-sm" role="status">
              {scannerNotice}
            </p>
          ) : null}
        </div>
      </SheetModal>

      {/* Spectator Receiver Preview SheetModal */}
      <SheetModal
        open={receiverPreviewOpen}
        onClose={() => setReceiverPreviewOpen(false)}
        title="Spectator Receiver Preview"
        subtitle="Standby Canvas Preview"
        footer={
          <button
            type="button"
            className="apex-btn apex-btn-secondary apex-btn-full"
            onClick={() => setReceiverPreviewOpen(false)}
          >
            Close Preview
          </button>
        }
      >
        <div className="apex-stack-md">
          <div
            style={{
              backgroundColor: '#050507',
              borderRadius: '18px',
              border: '1px solid var(--border-hairline)',
              padding: '36px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '16px',
              minHeight: '240px',
              opacity: settings.receiverKeepDimmed ? 0.68 : 1,
              textAlign: 'center',
            }}
          >
            <ApexLogo size={40} showWordmark={false} />
            <StatusBadge
              label={
                transportStatus === 'connected'
                  ? 'Paired · Ready'
                  : 'Standby · Unpaired'
              }
              tone={transportStatus === 'connected' ? 'ok' : 'planned'}
              dot
            />
            <p className="apex-body-sm" style={{ maxWidth: '260px' }}>
              {transportStatus === 'connected'
                ? 'Connected to Performer session.'
                : 'Awaiting Performer pairing signal.'}
            </p>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
