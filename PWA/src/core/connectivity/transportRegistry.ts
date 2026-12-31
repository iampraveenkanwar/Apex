import { collectBrowserDiagnosticItems } from './diagnostics';
import type {
  ConnectivityTransport,
  PairingValidationResult,
  TransportDiagnosticItem,
} from './types';

const MAX_PAIRING_INPUT_LENGTH = 256;
const ROOM_CODE_PATTERN = /^[A-Z0-9]{6,8}$/;
const URL_ROOM_PARAM_PATTERN = /^[A-Z0-9]{4,12}$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

export function validatePairingInput(raw: string): PairingValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      message: 'Enter an apex://pair URL, https:// link, or 6–8 character room code.',
    };
  }

  if (trimmed.length > MAX_PAIRING_INPUT_LENGTH) {
    return {
      valid: false,
      message: `Pairing input exceeds ${MAX_PAIRING_INPUT_LENGTH} characters.`,
    };
  }

  if (CONTROL_CHAR_PATTERN.test(trimmed)) {
    return {
      valid: false,
      message: 'Pairing input contains invalid control characters.',
    };
  }

  const compactCode = trimmed.replace(/[-\s]/g, '').toUpperCase();
  if (ROOM_CODE_PATTERN.test(compactCode) && !trimmed.includes('://')) {
    return {
      valid: true,
      normalizedCode: compactCode,
      scheme: 'room-code',
      message: `Valid room code format (${compactCode}). Phase 4 relay is required to pair live.`,
    };
  }

  if (trimmed.toLowerCase().startsWith('apex://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== 'pair') {
        return {
          valid: false,
          message: 'Apex pairing URLs must use the apex://pair host.',
        };
      }
      const room = (parsed.searchParams.get('room') ?? '').trim().toUpperCase();
      if (!URL_ROOM_PARAM_PATTERN.test(room)) {
        return {
          valid: false,
          message: 'apex://pair URL must include a valid 4–12 character alphanumeric ?room= code.',
        };
      }
      return {
        valid: true,
        normalizedCode: room,
        scheme: 'apex-url',
        message: `Valid Apex pairing URI for room ${room}. Local validation only — Phase 4 relay not connected.`,
      };
    } catch {
      return {
        valid: false,
        message: 'Malformed apex://pair URI.',
      };
    }
  }

  if (trimmed.toLowerCase().startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      const room = (
        parsed.searchParams.get('room') ??
        parsed.searchParams.get('code') ??
        ''
      )
        .trim()
        .toUpperCase();

      if (!URL_ROOM_PARAM_PATTERN.test(room)) {
        return {
          valid: false,
          message: 'HTTPS pairing URL must include a valid ?room= or ?code= parameter (4–12 alphanumeric chars).',
        };
      }

      return {
        valid: true,
        normalizedCode: room,
        scheme: 'https-url',
        message: `Valid HTTPS receiver URL (${parsed.hostname}, room ${room}). Local validation only — Phase 4 relay not connected.`,
      };
    } catch {
      return {
        valid: false,
        message: 'Malformed HTTPS pairing URL.',
      };
    }
  }

  return {
    valid: false,
    message:
      'Unsupported format. Use a 6–8 character alphanumeric room code, apex://pair?room=..., or https://...?room=....',
  };
}

export function generateLocalPreviewCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `APX${suffix}`;
}

export class NullUnpairedTransport implements ConnectivityTransport {
  public readonly id = 'null-unpaired';
  public readonly label = 'Unpaired Local Mode (Phase 1)';
  public readonly status = 'disconnected' as const;
  public readonly capabilities = {
    supportsCrossNetwork: false,
    supportsLanP2P: false,
    requiresBackend: true,
    requiresNativeBridge: false,
  } as const;

  public async getDiagnostics(): Promise<readonly TransportDiagnosticItem[]> {
    return collectBrowserDiagnosticItems();
  }

  public validatePairingInput(raw: string): PairingValidationResult {
    return validatePairingInput(raw);
  }

  public async connect(): Promise<void> {
    throw new Error('Phase 4 transport backend not configured');
  }

  public async disconnect(): Promise<void> {
    // Always disconnected in Phase 1
  }
}

export class TransportRegistry {
  private readonly transports = new Map<string, ConnectivityTransport>();
  private activeId: string;

  public constructor(defaultTransport: ConnectivityTransport) {
    this.transports.set(defaultTransport.id, defaultTransport);
    this.activeId = defaultTransport.id;
  }

  public register(transport: ConnectivityTransport): void {
    this.transports.set(transport.id, transport);
  }

  public getAll(): readonly ConnectivityTransport[] {
    return Array.from(this.transports.values());
  }

  public getById(id: string): ConnectivityTransport | undefined {
    return this.transports.get(id);
  }

  public getActive(): ConnectivityTransport {
    const active = this.transports.get(this.activeId);
    if (!active) {
      throw new Error(`Active transport "${this.activeId}" is not registered`);
    }
    return active;
  }

  public setActive(id: string): ConnectivityTransport {
    const found = this.transports.get(id);
    if (!found) {
      throw new Error(`Cannot activate unknown transport "${id}"`);
    }
    this.activeId = id;
    return found;
  }
}

export const nullUnpairedTransport = new NullUnpairedTransport();
export const transportRegistry = new TransportRegistry(nullUnpairedTransport);
