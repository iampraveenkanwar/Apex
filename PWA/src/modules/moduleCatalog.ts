import type React from 'react';
import type { LiveModuleViewProps } from '../core/presentation/LocalPresentationSurface';
import { BrowserForceModule } from './browser-force/BrowserForceModule';
import { CalculatorForceModule } from './calculator-force/CalculatorForceModule';
import { CameraPerformanceModule } from './camera-performance/CameraPerformanceModule';
import { FaceUnlockModule } from './face-unlock/FaceUnlockModule';
import { NotesSelfModule } from './notes-self/NotesSelfModule';
import { NumberForceModule } from './number-force/NumberForceModule';
import { PinUnlockModule } from './pin-unlock/PinUnlockModule';
import { VirtualDeckModule } from './virtual-deck/VirtualDeckModule';
import { WordForceModule } from './word-force/WordForceModule';

export type LiveModuleComponent = React.ComponentType<LiveModuleViewProps>;

const LIVE_MODULE_MAP = new Map<string, LiveModuleComponent>([
  ['cipher-calc', CalculatorForceModule],
  ['apex-number-matrix', NumberForceModule],
  ['phantom-notes', NotesSelfModule],
  ['lexicon-force', WordForceModule],
  ['phantom-deck', VirtualDeckModule],
  ['biometric-reveal', FaceUnlockModule],
  ['lock-state-mimic', PinUnlockModule],
  ['mirage-browser', BrowserForceModule],
  ['optical-impression', CameraPerformanceModule],
]);

export function getLiveModuleComponent(
  effectId: string,
): LiveModuleComponent | undefined {
  return LIVE_MODULE_MAP.get(effectId);
}

export function hasLiveModule(effectId: string): boolean {
  return LIVE_MODULE_MAP.has(effectId);
}
