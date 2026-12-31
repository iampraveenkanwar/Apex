export type PresentationRole = 'performer' | 'spectator';

export interface PresentationSurfaceState {
  readonly role: PresentationRole;
  readonly isDimmed: boolean;
  readonly activeEffectId: string | null;
  readonly statusText: string;
}

/**
 * Extension contract for Phase 2+ dual-surface rendering separating
 * Performer workspace controls from Spectator presentation displays.
 */
export interface PresentationSurface {
  readonly id: string;
  readonly role: PresentationRole;
  getState(): PresentationSurfaceState;
  setDimmed(dimmed: boolean): void;
  presentCue(cue: { title: string; body: string; accentHint?: string }): void;
  clear(): void;
  dispose(): void;
}
