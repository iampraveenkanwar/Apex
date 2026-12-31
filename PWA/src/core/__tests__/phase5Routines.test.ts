import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { AppStoreProvider, useAppStore } from '../persistence/appStore';
import { validateBackupPayload } from '../persistence/backupService';
import { DEFAULT_SETTINGS } from '../persistence/storageKeys';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Phase 5 — Routines Duplication & Step Trigger/Delay Persistence', () => {
  it('duplicates routines with fresh IDs and updates step triggerType and delaySeconds', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function Harness() {
      storeApi = useAppStore();
      return null;
    }

    const storage = createMemoryStorage();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(AppStoreProvider, {
          persistenceOptions: { storage, idbFactory: null },
          children: React.createElement(Harness),
        }),
      );
    });

    await act(async () => {
      const created = storeApi!.createRoutine({
        name: 'Opener Set',
        venue: 'Close-Up',
        targetMinutes: 12,
        notes: 'Test notes',
        initialEffectId: 'cipher-calc',
      });
      const stepId = created.steps[0].id;
      storeApi!.updateRoutineStepMeta(created.id, stepId, {
        triggerType: 'timer',
        delaySeconds: 15,
      });
      storeApi!.duplicateRoutine(created.id);
    });

    const routines = storeApi!.routines;
    const copy = routines.find((r) => r.name === 'Opener Set (Copy)');
    const orig = routines.find((r) => r.name === 'Opener Set');
    expect(copy).toBeDefined();
    expect(orig).toBeDefined();
    expect(copy!.id).not.toBe(orig!.id);
    expect(copy!.steps[0].id).not.toBe(orig!.steps[0].id);
    expect(copy!.steps[0].triggerType).toBe('timer');
    expect(copy!.steps[0].delaySeconds).toBe(15);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('validates and preserves step triggerType and delaySeconds in backup payloads', () => {
    const payload = {
      app: 'apex',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: DEFAULT_SETTINGS,
      favourites: [],
      quickLaunchIds: ['cipher-calc'],
      recentActivity: [],
      effectConfigs: {},
      routines: [
        {
          id: 'rtn-1',
          name: 'Stage Set',
          venue: 'Stage',
          targetMinutes: 20,
          notes: '',
          updatedAt: Date.now(),
          steps: [
            {
              id: 'step-1',
              effectId: 'cipher-calc',
              cueNote: 'Force 1089',
              triggerType: 'covert-gesture',
              delaySeconds: 10,
            },
          ],
        },
      ],
    };

    const valid = validateBackupPayload(payload);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.routines[0].steps[0].triggerType).toBe('covert-gesture');
      expect(valid.data.routines[0].steps[0].delaySeconds).toBe(10);
    }

    const badTrigger = structuredClone(payload);
    (badTrigger.routines[0].steps[0] as Record<string, unknown>).triggerType = 'invalid';
    expect(validateBackupPayload(badTrigger).ok).toBe(false);
  });
});
