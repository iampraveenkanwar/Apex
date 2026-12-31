import type { ApexSettings } from '../persistence/types';

export type FeedbackKind = 'tap' | 'confirm' | 'warning';

interface AudioWindow {
  readonly AudioContext?: typeof AudioContext;
  readonly webkitAudioContext?: typeof AudioContext;
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as AudioWindow;
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioContext) {
    try {
      sharedAudioContext = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioContext;
}

function playMicroClick(kind: FeedbackKind): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    const frequency =
      kind === 'confirm' ? 760 : kind === 'warning' ? 320 : 580;
    const durationSec = kind === 'warning' ? 0.014 : 0.008;

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);

    // Keep volume subtle and low-key for live performance rooms
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.025, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now);
    oscillator.stop(now + durationSec + 0.002);
  } catch {
    // Fail silently when browser audio playback is restricted
  }
}

export function isVibrateSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'vibrate' in navigator &&
    typeof navigator.vibrate === 'function'
  );
}

export function triggerFeedback(
  kind: FeedbackKind,
  settings: Pick<ApexSettings, 'hapticEnabled' | 'soundEnabled'>,
): void {
  if (settings.hapticEnabled && isVibrateSupported()) {
    try {
      const pattern =
        kind === 'confirm' ? [12, 24, 14] : kind === 'warning' ? [22, 30, 22] : 10;
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors in restricted environments
    }
  }

  if (settings.soundEnabled) {
    playMicroClick(kind);
  }
}
