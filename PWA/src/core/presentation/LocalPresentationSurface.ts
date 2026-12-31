import type {
  PresentationRole,
  PresentationSurface,
  PresentationSurfaceState,
} from './types';
import type { EffectConfigPrimitive, EffectDefinition } from '../registry/types';

/**
 * Concrete local-viewport implementation of PresentationSurface.
 * Tracks Performer vs Spectator role separation without leaking performer state.
 */
export class LocalPresentationSurface implements PresentationSurface {
  readonly id: string;
  role: PresentationRole;
  private isDimmed = false;
  private activeEffectId: string | null;
  private statusText = 'Standby';
  private listeners = new Set<(state: PresentationSurfaceState) => void>();

  constructor(
    id: string,
    initialRole: PresentationRole = 'performer',
    activeEffectId: string | null = null,
  ) {
    this.id = id;
    this.role = initialRole;
    this.activeEffectId = activeEffectId;
  }

  getState(): PresentationSurfaceState {
    return {
      role: this.role,
      isDimmed: this.isDimmed,
      activeEffectId: this.activeEffectId,
      statusText: this.statusText,
    };
  }

  setRole(role: PresentationRole): void {
    if (this.role === role) {
      return;
    }
    this.role = role;
    this.emit();
  }

  setDimmed(dimmed: boolean): void {
    this.isDimmed = dimmed;
    this.emit();
  }

  presentCue(cue: { title: string; body: string; accentHint?: string }): void {
    this.statusText = `${cue.title}: ${cue.body}`;
    this.emit();
  }

  clear(): void {
    this.statusText = 'Standby';
    this.emit();
  }

  subscribe(listener: (state: PresentationSurfaceState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    this.listeners.clear();
  }

  private emit(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

/**
 * Unified React component props contract for all live magic modules (Phase 2+).
 * Keeps Performer Mode and Spectator Mode cleanly separated inside each module.
 */
export interface LiveModuleViewProps {
  readonly effect: EffectDefinition;
  readonly role: PresentationRole;
  readonly config: Readonly<Record<string, EffectConfigPrimitive>>;
  readonly performerCueNote: string;
  readonly onUpdateConfig: (patch: Record<string, EffectConfigPrimitive>) => void;
  readonly onEnterSpectator: () => void;
  readonly onExitStage: () => void;
}
