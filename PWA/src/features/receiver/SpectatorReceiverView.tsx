import React, { useCallback, useEffect, useState } from 'react';
import { sharedBroadcastTransport } from '../../core/connectivity/BroadcastChannelTransport';
import type {
  PairingSession,
  ReceiverCommand,
  RevealStyle,
} from '../../core/connectivity/pairingProtocol';
import type { TransportStatus } from '../../core/connectivity/types';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import { useLongPressTrigger } from '../../core/triggers/triggerAdapters';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexLogo } from '../../ui/icons/ApexLogo';

export interface SpectatorReceiverViewProps {
  readonly roomCode: string | null;
  readonly token: string | null;
  readonly onExitReceiver?: () => void;
}

type ReceiverScreenState =
  | { readonly mode: 'standby'; readonly message: string; readonly dimmed: boolean }
  | {
      readonly mode: 'reveal';
      readonly title: string;
      readonly outcome: string;
      readonly style: RevealStyle;
    }
  | { readonly mode: 'blackout'; readonly dimmed: boolean };

export function SpectatorReceiverView({
  roomCode,
  token,
  onExitReceiver,
}: SpectatorReceiverViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const [status, setStatus] = useState<TransportStatus>(
    sharedBroadcastTransport.status,
  );
  const [session, setSession] = useState<PairingSession | null>(
    sharedBroadcastTransport.getSession(),
  );
  const [screen, setScreen] = useState<ReceiverScreenState>({
    mode: 'standby',
    message: 'Focus on your thought...',
    dimmed: settings.receiverKeepDimmed,
  });
  const [hudOpen, setHudOpen] = useState<boolean>(false);
  const [exitProgress, setExitProgress] = useState<number>(0);

  useEffect(() => {
    const unsub = sharedBroadcastTransport.subscribe({
      onStatusChange: (nextStatus, nextSession) => {
        setStatus(nextStatus);
        setSession(nextSession);
      },
      onCommand: (cmd: ReceiverCommand) => {
        if (cmd.type === 'set-standby') {
          setScreen({
            mode: 'standby',
            message: cmd.message,
            dimmed: cmd.dimmed,
          });
        } else if (cmd.type === 'push-reveal') {
          setScreen({
            mode: 'reveal',
            title: cmd.title,
            outcome: cmd.outcome,
            style: cmd.style,
          });
          triggerFeedback('confirm', settings);
        } else if (cmd.type === 'blackout') {
          setScreen({
            mode: 'blackout',
            dimmed: cmd.dimmed,
          });
        }
      },
    });

    if (roomCode && token) {
      void sharedBroadcastTransport
        .startSession({
          roomCode,
          token,
          role: 'receiver',
          deviceName: 'Spectator Receiver',
        })
        .catch(() => {
          // Status listener handles error state
        });
    }

    return () => {
      unsub();
    };
  }, [roomCode, token, settings]);

  const toggleHud = useCallback(() => {
    setHudOpen((prev) => !prev);
    setExitProgress(0);
    triggerFeedback('tap', settings);
  }, [settings]);

  const exitHoldHandlers = useLongPressTrigger({
    sourceId: 'receiver-covert-hud',
    durationMs: 1000,
    onTrigger: toggleHud,
    onProgress: setExitProgress,
  });

  const isBlackout = screen.mode === 'blackout';
  const isDimmed =
    isBlackout || (screen.mode === 'standby' && screen.dimmed);

  return (
    <div
      className="apex-stage-spectator"
      style={{
        backgroundColor: isBlackout ? '#000000' : '#050507',
      }}
      data-testid="spectator-receiver-screen"
    >
      {/* Covert top-left 1s hold zone */}
      <button
        type="button"
        className="apex-covert-exit-zone"
        aria-label="Hold to toggle Receiver HUD"
        data-testid="receiver-hud-zone"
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

      {hudOpen ? (
        <div
          className="apex-card apex-stack-sm"
          style={{
            position: 'fixed',
            top: 'calc(16px + var(--safe-top))',
            left: 16,
            right: 16,
            maxWidth: 420,
            margin: '0 auto',
            zIndex: 230,
          }}
        >
          <div className="apex-row">
            <span className="apex-title-sm">Receiver Diagnostics</span>
            <StatusBadge
              label={
                status === 'connected'
                  ? `Connected · ${session?.peerDeviceName ?? 'Performer'}`
                  : status === 'connecting'
                    ? `Listening · ${roomCode ?? '—'}`
                    : 'Disconnected'
              }
              tone={status === 'connected' ? 'ok' : 'neutral'}
              dot
            />
          </div>
          <p className="apex-caption apex-mono">
            Room: {roomCode ?? 'None'} · Health: {session?.health ?? 'idle'}
          </p>
          <div className="apex-grid-2">
            <button
              type="button"
              className="apex-btn apex-btn-secondary"
              onClick={() => setHudOpen(false)}
            >
              Hide HUD
            </button>
            {onExitReceiver ? (
              <button
                type="button"
                className="apex-btn apex-btn-primary"
                onClick={() => {
                  void sharedBroadcastTransport.disconnect();
                  onExitReceiver();
                }}
              >
                Exit Receiver
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {screen.mode === 'blackout' ? null : screen.mode === 'standby' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 32,
            textAlign: 'center',
            gap: 18,
            opacity: isDimmed ? 0.55 : 0.9,
            transition: 'opacity 300ms ease',
          }}
        >
          <ApexLogo size={42} showWordmark={false} />
          <p
            style={{
              margin: 0,
              fontSize: '1.05rem',
              color: 'rgba(235, 235, 245, 0.72)',
              maxWidth: 260,
            }}
          >
            {screen.message}
          </p>
          {!roomCode || !token ? (
            <StatusBadge
              label="No Pairing Room Token — Open via Connection QR"
              tone="attention"
            />
          ) : null}
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
          data-testid="receiver-reveal-card"
        >
          <div
            className="apex-reveal-envelope"
            style={{
              maxWidth: 340,
              textAlign: 'center',
              background:
                screen.style === 'minimal' ? 'transparent' : 'var(--bg-secondary)',
              border:
                screen.style === 'minimal'
                  ? 'none'
                  : '1px solid var(--border-subtle)',
            }}
          >
            {screen.title ? (
              <span
                className="apex-caption"
                style={{
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'rgba(235, 235, 245, 0.55)',
                }}
              >
                {screen.title}
              </span>
            ) : null}
            <div
              style={{
                fontSize: screen.style === 'number' ? '4.25rem' : '2rem',
                fontWeight: 600,
                letterSpacing: '-0.03em',
                color: '#ffffff',
                lineHeight: 1.2,
                wordBreak: 'break-word',
              }}
            >
              {screen.outcome}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
