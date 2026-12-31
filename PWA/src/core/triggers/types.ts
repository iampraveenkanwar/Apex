export type TriggerKind =
  | 'corner-tap'
  | 'long-press'
  | 'sequence'
  | 'timer'
  | 'remote-action'
  | 'watch-companion';

export interface TriggerEvent {
  readonly kind: TriggerKind;
  readonly sourceId: string;
  readonly timestamp: number;
  readonly payload?: Record<string, string | number | boolean>;
}

export type TriggerHandler = (event: TriggerEvent) => void;

/**
 * Extension contract for Phase 2+ covert single-device and external trigger adapters
 * (e.g., corner tap zones, long-press timers, volume/remote events, Watch companion).
 */
export interface TriggerAdapter {
  readonly id: string;
  readonly kind: TriggerKind;
  readonly label: string;
  start(onTrigger: TriggerHandler): () => void;
  dispose(): void;
}
