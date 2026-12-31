import { collectBrowserDiagnosticItems } from './diagnostics';
import {
  DEFAULT_SESSION_TTL_MS,
  generateSecurePairingToken,
  isPairingSessionExpired,
  parseReceiverCommand,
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

export interface WebSocketTransportListener {
  onStatusChange?: (status: TransportStatus, session: PairingSession | null) => void;
  onCommand?: (command: ReceiverCommand) => void;
}

/**
 * Optional user-configured WebSocket (wss://) relay transport for cross-device pairing.
 * Never hardcodes endpoints or secrets; remains 'unconfigured' until a user supplies a wss:// URL.
 */
export class WebSocketRelayTransport implements ConnectivityTransport {
  readonly id = 'websocket-relay';
  readonly label = 'Custom WebSocket Relay (wss://)';
  status: TransportStatus = 'unconfigured';
  readonly capabilities = {
    supportsCrossNetwork: true,
    supportsLanP2P: false,
    requiresBackend: true,
    requiresNativeBridge: false,
  } as const;

  private relayUrl: string | null = null;
  private socket: WebSocket | null = null;
  private session: PairingSession | null = null;
  private listeners = new Set<WebSocketTransportListener>();

  setRelayUrl(url: string | null): { ok: boolean; error?: string } {
    if (!url || !url.trim()) {
      this.relayUrl = null;
      this.status = 'unconfigured';
      this.emitStatus();
      return { ok: true };
    }
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') {
        return { ok: false, error: 'Relay URL must use wss:// (or ws:// for local dev).' };
      }
      this.relayUrl = parsed.toString();
      this.status = 'disconnected';
      this.emitStatus();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid WebSocket URL.' };
    }
  }

  getRelayUrl(): string | null {
    return this.relayUrl;
  }

  getSession(): PairingSession | null {
    return this.session;
  }

  subscribe(listener: WebSocketTransportListener): () => void {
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
  }): Promise<void> {
    if (!this.relayUrl) {
      this.status = 'unconfigured';
      this.emitStatus();
      throw new Error('Configure a wss:// WebSocket relay URL before connecting.');
    }
    await this.disconnect();

    const now = Date.now();
    const roomCode = options.roomCode.trim().toUpperCase();
    const token = options.token ?? generateSecurePairingToken(16);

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
      transportKind: 'websocket-relay',
    };
    this.status = 'connecting';
    this.emitStatus();

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.relayUrl!);
      this.socket = ws;

      ws.onopen = () => {
        this.status = 'connected';
        if (this.session) {
          this.session = { ...this.session, health: 'healthy' };
        }
        this.sendCommand({
          type: 'hello',
          roomCode,
          token,
          role: options.role,
          deviceName: this.session!.deviceName,
          sentAt: Date.now(),
        });
        this.emitStatus();
        resolve();
      };

      ws.onerror = () => {
        this.status = 'error';
        if (this.session) {
          this.session = { ...this.session, health: 'disconnected' };
        }
        this.emitStatus();
        reject(new Error('WebSocket relay connection failed.'));
      };

      ws.onclose = () => {
        this.status = this.relayUrl ? 'disconnected' : 'unconfigured';
        if (this.session) {
          this.session = { ...this.session, peerDeviceName: null, health: 'disconnected' };
        }
        this.emitStatus();
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data));
          const cmd = parseReceiverCommand(parsed);
          if (!cmd || !this.session) return;
          if (isPairingSessionExpired(this.session)) {
            void this.disconnect();
            return;
          }
          if (cmd.roomCode !== this.session.roomCode || cmd.token !== this.session.token) {
            return;
          }
          if (cmd.type === 'hello' || cmd.type === 'pong') {
            this.session = {
              ...this.session,
              peerDeviceName: cmd.deviceName,
              health: 'healthy',
              latencyMs: cmd.type === 'pong' ? Math.max(0, Date.now() - cmd.sentAt) : this.session.latencyMs,
            };
            this.emitStatus();
          }
          for (const l of this.listeners) {
            l.onCommand?.(cmd);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      };
    });
  }

  async connect(): Promise<void> {
    if (!this.session) {
      throw new Error('No pairing session configured.');
    }
    await this.startSession({
      roomCode: this.session.roomCode,
      token: this.session.token,
      role: this.session.role,
      deviceName: this.session.deviceName,
    });
  }

  sendCommand(command: ReceiverCommand): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify(command));
    return true;
  }

  async disconnect(): Promise<void> {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.status = this.relayUrl ? 'disconnected' : 'unconfigured';
    if (this.session) {
      this.session = { ...this.session, peerDeviceName: null, health: 'disconnected' };
    }
    this.emitStatus();
  }

  private emitStatus(): void {
    for (const l of this.listeners) {
      l.onStatusChange?.(this.status, this.session);
    }
  }
}

export const sharedWebSocketTransport = new WebSocketRelayTransport();
