import { useCallback, useEffect, useRef } from 'react';
import type { TriggerAdapter, TriggerEvent, TriggerHandler } from './types';

export interface DoubleTapOptions {
  readonly sourceId: string;
  readonly windowMs?: number;
  readonly onTrigger: TriggerHandler;
}

/**
 * Reusable double-tap detector for covert performer gestures (e.g. Double-tap AC).
 */
export function useDoubleTapTrigger({
  sourceId,
  windowMs = 360,
  onTrigger,
}: DoubleTapOptions): () => void {
  const lastTapRef = useRef<number>(0);

  return useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current <= windowMs) {
      lastTapRef.current = 0;
      onTrigger({
        kind: 'corner-tap',
        sourceId,
        timestamp: now,
      });
    } else {
      lastTapRef.current = now;
    }
  }, [sourceId, windowMs, onTrigger]);
}

export interface LongPressOptions {
  readonly sourceId: string;
  readonly durationMs?: number;
  readonly onTrigger: TriggerHandler;
  readonly onProgress?: (progress: number) => void;
}

/**
 * Reusable long-press detector for deliberate covert transitions
 * (e.g., exiting Spectator Mode or arming a covert reveal).
 */
export function useLongPressTrigger({
  sourceId,
  durationMs = 700,
  onTrigger,
  onProgress,
}: LongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const activeRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    activeRef.current = false;
    onProgress?.(0);
  }, [onProgress]);

  useEffect(() => clearTimers, [clearTimers]);

  const onPointerDown = useCallback(() => {
    clearTimers();
    activeRef.current = true;
    startTimeRef.current = Date.now();

    if (onProgress) {
      const tick = () => {
        if (!activeRef.current) {
          return;
        }
        const elapsed = Date.now() - startTimeRef.current;
        const ratio = Math.min(1, elapsed / durationMs);
        onProgress(ratio);
        if (ratio < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    }

    timerRef.current = window.setTimeout(() => {
      if (!activeRef.current) {
        return;
      }
      clearTimers();
      onTrigger({
        kind: 'long-press',
        sourceId,
        timestamp: Date.now(),
      });
    }, durationMs);
  }, [clearTimers, durationMs, onProgress, onTrigger, sourceId]);

  const onPointerUp = useCallback(() => {
    clearTimers();
  }, [clearTimers]);

  return {
    onPointerDown,
    onPointerUp,
    onPointerLeave: onPointerUp,
    onPointerCancel: onPointerUp,
  };
}

/**
 * Imperative Timer TriggerAdapter implementation for scheduled cues.
 */
export class CountdownTriggerAdapter implements TriggerAdapter {
  readonly id: string;
  readonly kind = 'timer' as const;
  readonly label: string;
  private readonly delayMs: number;
  private timeoutId: number | null = null;

  constructor(id: string, label: string, delayMs: number) {
    this.id = id;
    this.label = label;
    this.delayMs = Math.max(50, delayMs);
  }

  start(onTrigger: TriggerHandler): () => void {
    this.dispose();
    this.timeoutId = window.setTimeout(() => {
      const event: TriggerEvent = {
        kind: 'timer',
        sourceId: this.id,
        timestamp: Date.now(),
      };
      onTrigger(event);
    }, this.delayMs);

    return () => this.dispose();
  }

  dispose(): void {
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }
}
