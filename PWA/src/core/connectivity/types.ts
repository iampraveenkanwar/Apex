export type TransportStatus =
  | 'disconnected'
  | 'unconfigured'
  | 'connecting'
  | 'connected'
  | 'error';

export interface TransportCapabilities {
  readonly supportsCrossNetwork: boolean;
  readonly supportsLanP2P: boolean;
  readonly requiresBackend: boolean;
  readonly requiresNativeBridge: boolean;
}

export type DiagnosticState = 'available' | 'unavailable' | 'unsupported' | 'info';

export interface TransportDiagnosticItem {
  readonly id: string;
  readonly label: string;
  readonly status: DiagnosticState;
  readonly detail: string;
}

export interface PairingValidationResult {
  readonly valid: boolean;
  readonly normalizedCode?: string;
  readonly scheme?: 'apex-url' | 'https-url' | 'room-code';
  readonly message: string;
}

export interface ConnectivityTransport {
  readonly id: string;
  readonly label: string;
  readonly status: TransportStatus;
  readonly capabilities: TransportCapabilities;
  getDiagnostics(): Promise<readonly TransportDiagnosticItem[]>;
  validatePairingInput(raw: string): PairingValidationResult;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}
