import type { EffectCategoryId } from '../core/registry/types';

export type TabId = 'home' | 'explore' | 'connection' | 'routines' | 'settings';

export type NavigationIntent =
  | { readonly tab: 'home' }
  | {
      readonly tab: 'explore';
      readonly category?: EffectCategoryId | 'all';
      readonly query?: string;
      readonly classification?: 'all' | 'local' | 'connected';
    }
  | { readonly tab: 'connection' }
  | {
      readonly tab: 'routines';
      readonly routineId?: string;
      readonly createNew?: boolean;
      readonly initialEffectId?: string;
    }
  | { readonly tab: 'settings' };

export interface DispatchedIntent {
  readonly id: number;
  readonly intent: NavigationIntent;
}

export interface HomeViewProps {
  readonly onNavigate: (intent: NavigationIntent) => void;
  readonly onOpenEffect: (effectId: string) => void;
}

export interface ExploreViewProps {
  readonly navigationIntent: DispatchedIntent | null;
  readonly onOpenEffect: (effectId: string) => void;
}

export interface ConnectionViewProps {
  readonly onNavigate: (intent: NavigationIntent) => void;
}

export interface RoutinesViewProps {
  readonly navigationIntent: DispatchedIntent | null;
  readonly onOpenEffect: (effectId: string) => void;
  readonly onLaunchPerformance?: (effectId: string) => void;
}

export interface SettingsViewProps {
  readonly onNavigate: (intent: NavigationIntent) => void;
}

export interface ViewNavProps {
  readonly home: HomeViewProps;
  readonly explore: ExploreViewProps;
  readonly connection: ConnectionViewProps;
  readonly routines: RoutinesViewProps;
  readonly settings: SettingsViewProps;
}
