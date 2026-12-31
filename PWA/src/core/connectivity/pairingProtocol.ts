export type PairingRole = 'performer' | 'receiver';
export type ConnectionHealth = 'idle' | 'healthy' | 'stale' | 'disconnected';

export interface PairingSession {
  readonly roomCode: string;
  readonly token: string;
  readonly role: PairingRole;
  readonly deviceName: string;
  readonly peerDeviceName: string | null;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly health: ConnectionHealth;
  readonly latencyMs: number | null;
  readonly transportKind: 'broadcast-channel' | 'websocket-relay' | 'unpaired';
}

export type RevealStyle = 'minimal' | 'prediction' | 'number' | 'card';

export type ReceiverCommand =
  | {
      readonly type: 'hello';
      readonly roomCode: string;
      readonly token: string;
      readonly role: PairingRole;
      readonly deviceName: string;
      readonly sentAt: number;
    }
  | {
      readonly type: 'ping';
      readonly roomCode: string;
      readonly token: string;
      readonly sentAt: number;
    }
  | {
      readonly type: 'pong';
      readonly roomCode: string;
      readonly token: string;
      readonly sentAt: number;
      readonly deviceName: string;
    }
  | {
      readonly type: 'set-standby';
      readonly roomCode: string;
      readonly token: string;
      readonly message: string;
      readonly dimmed: boolean;
    }
  | {
      readonly type: 'push-reveal';
      readonly roomCode: string;
      readonly token: string;
      readonly title: string;
      readonly outcome: string;
      readonly style: RevealStyle;
    }
  | {
      readonly type: 'blackout';
      readonly roomCode: string;
      readonly token: string;
      readonly dimmed: boolean;
    }
  | {
      readonly type: 'disconnect';
      readonly roomCode: string;
      readonly token: string;
      readonly reason: string;
    };

export const DEFAULT_SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function generateSecurePairingToken(length = 16): string {
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += TOKEN_ALPHABET[Math.floor(Math.random() * TOKEN_ALPHABET.length)];
  }
  return out;
}

export function isPairingSessionExpired(
  session: Pick<PairingSession, 'expiresAt'>,
  now = Date.now(),
): boolean {
  return now >= session.expiresAt;
}

export function buildReceiverUrl(
  baseOriginAndPath: string,
  roomCode: string,
  token: string,
): string {
  const url = new URL(baseOriginAndPath);
  url.searchParams.set('mode', 'receiver');
  url.searchParams.set('room', roomCode);
  url.searchParams.set('token', token);
  return url.toString();
}

export function parseReceiverQueryParams(search: string): {
  readonly isReceiverMode: boolean;
  readonly roomCode: string | null;
  readonly token: string | null;
} {
  const params = new URLSearchParams(search);
  const isReceiverMode = params.get('mode') === 'receiver';
  const rawRoom = (params.get('room') ?? '').trim().toUpperCase();
  const rawToken = (params.get('token') ?? '').trim();
  const validRoom = /^[A-Z0-9]{4,12}$/.test(rawRoom) ? rawRoom : null;
  const validToken = /^[A-Za-z0-9]{6,64}$/.test(rawToken) ? rawToken : null;
  return {
    isReceiverMode,
    roomCode: validRoom,
    token: validToken,
  };
}

export function parseReceiverCommand(raw: unknown): ReceiverCommand | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return null;
    }
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.type !== 'string' ||
    typeof obj.roomCode !== 'string' ||
    typeof obj.token !== 'string'
  ) {
    return null;
  }
  if (!/^[A-Z0-9]{4,12}$/.test(obj.roomCode) || !/^[A-Za-z0-9]{6,64}$/.test(obj.token)) {
    return null;
  }

  switch (obj.type) {
    case 'hello':
      if (
        (obj.role === 'performer' || obj.role === 'receiver') &&
        typeof obj.deviceName === 'string' &&
        typeof obj.sentAt === 'number'
      ) {
        return {
          type: 'hello',
          roomCode: obj.roomCode,
          token: obj.token,
          role: obj.role,
          deviceName: obj.deviceName.slice(0, 48),
          sentAt: obj.sentAt,
        };
      }
      return null;
    case 'ping':
      if (typeof obj.sentAt === 'number') {
        return {
          type: 'ping',
          roomCode: obj.roomCode,
          token: obj.token,
          sentAt: obj.sentAt,
        };
      }
      return null;
    case 'pong':
      if (typeof obj.sentAt === 'number' && typeof obj.deviceName === 'string') {
        return {
          type: 'pong',
          roomCode: obj.roomCode,
          token: obj.token,
          sentAt: obj.sentAt,
          deviceName: obj.deviceName.slice(0, 48),
        };
      }
      return null;
    case 'set-standby':
      if (typeof obj.message === 'string' && typeof obj.dimmed === 'boolean') {
        return {
          type: 'set-standby',
          roomCode: obj.roomCode,
          token: obj.token,
          message: obj.message.slice(0, 120),
          dimmed: obj.dimmed,
        };
      }
      return null;
    case 'push-reveal': {
      const style: RevealStyle =
        obj.style === 'prediction' || obj.style === 'number' || obj.style === 'card'
          ? obj.style
          : 'minimal';
      if (typeof obj.title === 'string' && typeof obj.outcome === 'string') {
        return {
          type: 'push-reveal',
          roomCode: obj.roomCode,
          token: obj.token,
          title: obj.title.slice(0, 80),
          outcome: obj.outcome.slice(0, 200),
          style,
        };
      }
      return null;
    }
    case 'blackout':
      if (typeof obj.dimmed === 'boolean') {
        return {
          type: 'blackout',
          roomCode: obj.roomCode,
          token: obj.token,
          dimmed: obj.dimmed,
        };
      }
      return null;
    case 'disconnect':
      if (typeof obj.reason === 'string') {
        return {
          type: 'disconnect',
          roomCode: obj.roomCode,
          token: obj.token,
          reason: obj.reason.slice(0, 80),
        };
      }
      return null;
    default:
      return null;
  }
}
