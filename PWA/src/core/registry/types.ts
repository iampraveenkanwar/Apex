import type { TriggerAdapter } from '../triggers/types';
import type { PresentationSurface } from '../presentation/types';

export type ApexIconName =
  | 'home'
  | 'explore'
  | 'connection'
  | 'routines'
  | 'settings'
  | 'search'
  | 'star'
  | 'star-filled'
  | 'pin'
  | 'pin-filled'
  | 'plus'
  | 'chevron-right'
  | 'chevron-up'
  | 'chevron-down'
  | 'close'
  | 'check'
  | 'warning'
  | 'trash'
  | 'download'
  | 'upload'
  | 'refresh'
  | 'play'
  | 'sliders'
  | 'phone'
  | 'face-id'
  | 'hash'
  | 'text'
  | 'cards'
  | 'sparkles'
  | 'eye'
  | 'calculator'
  | 'notes'
  | 'globe'
  | 'camera'
  | 'remote'
  | 'link'
  | 'layers'
  | 'wrench'
  | 'clock';

export type EffectCategoryId =
  | 'phone-illusions'
  | 'face-unlock-illusions'
  | 'number-forces'
  | 'word-forces'
  | 'card-forces'
  | 'prediction-effects'
  | 'information-peeks'
  | 'calculator-magic'
  | 'notes-magic'
  | 'browser-magic'
  | 'camera-effects'
  | 'remote-controls'
  | 'two-device-effects'
  | 'custom-routines'
  | 'utility-tools';

export interface EffectCategoryDefinition {
  readonly id: EffectCategoryId;
  readonly title: string;
  readonly shortTitle: string;
  readonly description: string;
  readonly iconName: ApexIconName;
  readonly order: number;
}

export type EffectClassification = 'local' | 'connected';
export type ModulePhase = 'phase-1' | 'phase-2' | 'phase-3' | 'phase-4' | 'phase-5';
export type ImplementationStatus =
  | 'phase-1-utility'
  | 'live'
  | 'shell-preview'
  | 'planned';
export type CapabilityRequirement =
  | 'phase-1-local'
  | 'backend'
  | 'second-device'
  | 'native-ios';

export type EffectConfigPrimitive = string | number | boolean;

export interface EffectConfigField {
  readonly key: string;
  readonly label: string;
  readonly type: 'text' | 'number' | 'toggle' | 'select';
  readonly description?: string;
  readonly options?: ReadonlyArray<{ readonly label: string; readonly value: string }>;
  readonly min?: number;
  readonly max?: number;
  readonly maxLength?: number;
}

export interface EffectDefinition {
  readonly id: string;
  readonly moduleNumber?: string;
  readonly name: string;
  readonly category: EffectCategoryId;
  readonly classification: EffectClassification;
  readonly targetPhase: ModulePhase;
  readonly implementationStatus: ImplementationStatus;
  readonly capabilityRequirement: CapabilityRequirement;
  readonly shortDescription: string;
  readonly performerInstructions: readonly string[];
  readonly iconName: ApexIconName;
  readonly configSchema: readonly EffectConfigField[];
  readonly defaultConfig: Readonly<Record<string, EffectConfigPrimitive>>;
  readonly tags: readonly string[];
}

export interface ModuleRuntime {
  readonly effectId: string;
  mountPerformer?: (ctx: {
    config: Record<string, EffectConfigPrimitive>;
    triggers: TriggerAdapter[];
  }) => void;
  mountSpectator?: (surface: PresentationSurface) => void;
  dispose: () => void;
}

export interface EffectModule {
  readonly definition: EffectDefinition;
  createRuntime?: () => ModuleRuntime;
}

export interface EffectFilterOptions {
  readonly query?: string;
  readonly category?: EffectCategoryId | 'all';
  readonly classification?: EffectClassification | 'all';
}

export interface CategoryCount {
  readonly categoryId: EffectCategoryId;
  readonly count: number;
}
