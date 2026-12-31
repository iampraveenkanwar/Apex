import { collectBrowserDiagnosticItems } from './diagnostics';
import {
  DEFAULT_SESSION_TTL_MS,
  generateSecurePairingToken,
  isPairingSessionExpired,
  parseReceiverCommand,
  type ConnectionHealth,
  type PairingRole,
  type PairingSession,
  type ReceiverCommand,
} from './pairingProtocol';
import { validatePairingInput } from './transportRegistry';
import type {
  ConnectivityTransport,
  PairingValidationResult,
  TransportDiagnosticItem,
  TransportStatus,
} from './types';

export interface BroadcastTransportListener {
  onStatusChange?: (status: TransportStatus, session: PairingSession | null) => void;
  onCommand?: (command: ReceiverCommand) => void;
}

/**
 * Genuine same-origin multi-window/tab ConnectivityTransport powered by BroadcastChannel.
 * Enables real Performer <-> Spectator Receiver pairing across browser tabs/windows
 * without fabricating network connections or hardcoding backend secrets.
 */
export class BroadcastChannelTransport implements ConnectivityTransport {
  readonly id = 'broadcast-channel';
  readonly label = 'Same-Origin Multi-Window Link (BroadcastChannel)';
  status: TransportStatus = 'disconnected';
  readonly capabilities = {
    supportsCrossNetwork: false,
    supportsLanP2P: false,
    requiresBackend: false,
    requiresNativeBridge: false,
  } as const;

  private channel: BroadcastChannel | null = null;
  private session: PairingSession | null = null;
  private listeners = new Set<BroadcastTransportListener>();
  private pendingPingResolve: ((latencyMs: number | null) => void) | null = null;
  private pendingPingTimeout: number | null = null;

  getSession(): PairingSession | null {
    return this.session;
  }

  subscribe(listener: BroadcastTransportListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async getDiagnostics(): Promise<readonly TransportDiagnosticItem[]> {
    return collectBrowserDiagnosticItems();
  }

  validatePairingInput(raw: string): PairingValidationResult {
    return validatePairingInput(raw);
  }

  async startSession(options: {
    roomCode: string;
    token?: string;
    role: PairingRole;
    deviceName: string;
  }): Promise<PairingSession> {
    await this.disconnect();

    if (typeof BroadcastChannel === 'undefined') {
      this.status = 'error';
      this.emitStatus();
      throw new Error('BroadcastChannel is not supported in this browser.');
    }

    const now = Date.now();
    const token = options.token ?? generateSecurePairingToken(16);
    const roomCode = options.roomCode.trim().toUpperCase();

    this.status = 'connecting';
    this.session = {
      roomCode,
      token,
      role: options.role,
      deviceName: options.deviceName.slice(0, 48) || 'Apex Device',
      peerDeviceName: null,
      createdAt: now,
      expiresAt: now + DEFAULT_SESSION_TTL_MS,
      health: 'idle',
      latencyMs: null,
      transportKind: 'broadcast-channel',
    };
    this.emitStatus();

    const ch = new BroadcastChannel(`apex-pair-${roomCode}`);
    this.channel = ch;

    ch.onmessage = (event: MessageEvent) => {
      const cmd = parseReceiverCommand(event.data);
      if (!cmd) return;
      if (!this.session) return;
      if (isPairingSessionExpired(this.session)) {
        void this.disconnect();
        return;
      }
      if (cmd.roomCode !== this.session.roomCode || cmd.token !== this.session.token) {
        return;
      }

      if (cmd.type === 'hello') {
        this.status = 'connected';
        this.session = {
          ...this.session,
          peerDeviceName: cmd.deviceName,
          health: 'healthy',
        };
        this.emitStatus();
        // Reply with our own hello if we don't know peer yet or to confirm presence
        this.postRaw({
          type: 'pong',
          roomCode: this.session.roomCode,
          token: this.session.token,
          sentAt: cmd.sentAt,
          deviceName: this.session.deviceName,
        });
        return;
      }

      if (cmd.type === 'ping') {
        this.postRaw({
          type: 'pong',
          roomCode: this.session.roomCode,
          token: this.session.token,
          sentAt: cmd.sentAt,
          deviceName: this.session.deviceName,
        });
        return;
      }

      if (cmd.type === 'pong') {
        const rtt = Math.max(0, Date.now() - cmd.sentAt);
        this.status = 'connected';
        this.session = {
          ...this.session,
          peerDeviceName: cmd.deviceName,
          health: 'healthy',
          latencyMs: rtt,
        };
        this.emitStatus();
        if (this.pendingPingResolve) {
          const resolve = this.pendingPingResolve;
          this.pendingPingResolve = null;
          if (this.pendingPingTimeout !== null) {
            window.clearTimeout(this.pendingPingTimeout);
            this.pendingPingTimeout = null;
          }
          resolve(rtt);
        }
        return;
      }

      if (cmd.type === 'disconnect') {
        this.session = {
          ...this.session,
          peerDeviceName: null,
          health: 'disconnected',
        };
        this.status = 'disconnected';
        this.emitStatus();
        return;
      }

      for (const l of this.listeners) {
        l.onCommand?.(cmd);
      }
    };

    // Announce presence on channel
    this.postRaw({
      type: 'hello',
      roomCode,
      token,
      role: options.role,
      deviceName: this.session.deviceName,
      sentAt: now,
    });

    return this.session;
  }

  async connect(): Promise<void> {
    if (!this.session) {
      throw new Error('No pairing session configured. Generate or enter a room first.');
    }
    await this.startSession({
      roomCode: this.session.roomCode,
      token: this.session.token,
      role: this.session.role,
      deviceName: this.session.deviceName,
    });
  }

  async testConnection(timeoutMs = 1500): Promise<{
    readonly ok: boolean;
    readonly latencyMs: number | null;
    readonly health: ConnectionHealth;
  }> {
    if (!this.channel || !this.session) {
      return { ok: false, latencyMs: null, health: 'disconnected' };
    }
    if (isPairingSessionExpired(this.session)) {
      await this.disconnect();
      return { ok: false, latencyMs: null, health: 'disconnected' };
    }

    return new Promise((resolve) => {
      this.pendingPingResolve = (rtt) => {
        resolve({
          ok: rtt !== null,
          latencyMs: rtt,
          health: rtt !== null ? 'healthy' : 'stale',
        });
      };

      this.pendingPingTimeout = window.setTimeout(() => {
        if (this.pendingPingResolve) {
          this.pendingPingResolve = null;
          if (this.session) {
            this.session = {
              ...this.session,
              health: 'stale',
            };
            this.emitStatus();
          }
          resolve({ ok: false, latencyMs: null, health: 'stale' });
        }
      }, timeoutMs);

      this.postRaw({
        type: 'ping',
        roomCode: this.session!.roomCode,
        token: this.session!.token,
        sentAt: Date.now(),
      });
    });
  }

  sendCommand(command: ReceiverCommand): boolean {
    if (!this.channel || !this.session) {
      return false;
    }
    if (isPairingSessionExpired(this.session)) {
      void this.disconnect();
      return false;
    }
    this.postRaw(command);
    return true;
  }

  async disconnect(): Promise<void> {
    if (this.pendingPingTimeout !== null) {
      window.clearTimeout(this.pendingPingTimeout);
      this.pendingPingTimeout = null;
    }
    if (this.pendingPingResolve) {
      const res = this.pendingPingResolve;
      this.pendingPingResolve = null;
      res(null);
    }
    if (this.channel && this.session) {
      this.postRaw({
        type: 'disconnect',
        roomCode: this.session.roomCode,
        token: this.session.token,
        reason: 'User disconnected',
      });
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    this.status = 'disconnected';
    if (this.session) {
      this.session = {
        ...this.session,
        peerDeviceName: null,
        health: 'disconnected',
      };
    }
    this.emitStatus();
  }

  private postRaw(command: ReceiverCommand): void {
    try {
      this.channel?.postMessage(command);
    } catch {
      // Ignore postMessage on closed channel
    }
  }

  private emitStatus(): void {
    for (const l of this.listeners) {
      l.onStatusChange?.(this.status, this.session);
    }
  }
}

export const sharedBroadcastTransport = new BroadcastChannelTransport();
