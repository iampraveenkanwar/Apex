import React, { useCallback, useRef, useState } from 'react';
import { sharedBroadcastTransport } from '../core/connectivity/BroadcastChannelTransport';
import { parseReceiverQueryParams } from '../core/connectivity/pairingProtocol';
import type { TransportStatus } from '../core/connectivity/types';
import { triggerFeedback } from '../core/feedback/feedback';
import { AppStoreProvider, useAppStore } from '../core/persistence/appStore';
import { ConnectionView } from '../features/connection/ConnectionView';
import { ExploreView } from '../features/explore/ExploreView';
import { HomeView } from '../features/home/HomeView';
import { SpectatorReceiverView } from '../features/receiver/SpectatorReceiverView';
import { RoutinesView } from '../features/routines/RoutinesView';
import { SettingsView } from '../features/settings/SettingsView';
import { BottomTabBar } from '../ui/components/BottomTabBar';
import { EffectDetailSheet } from '../ui/components/EffectDetailSheet';
import { PerformanceStage } from '../ui/components/PerformanceStage';
import type { DispatchedIntent, NavigationIntent, TabId } from './navigation';

function ApexShell(): React.ReactElement {
  const { settings } = useAppStore();
  const [receiverParams, setReceiverParams] = useState(() =>
    typeof window !== 'undefined'
      ? parseReceiverQueryParams(window.location.search)
      : { isReceiverMode: false, roomCode: null, token: null },
  );
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [dispatchedIntent, setDispatchedIntent] =
    useState<DispatchedIntent | null>(null);
  const [selectedEffectId, setSelectedEffectId] = useState<string | null>(null);
  const [activePerformanceEffectId, setActivePerformanceEffectId] = useState<
    string | null
  >(null);
  const intentCounterRef = useRef<number>(0);

  const [connectionStatus, setConnectionStatus] = useState<TransportStatus>(
    sharedBroadcastTransport.status,
  );

  React.useEffect(() => {
    return sharedBroadcastTransport.subscribe({
      onStatusChange: (nextStatus) => {
        setConnectionStatus(nextStatus);
      },
    });
  }, []);

  const handleNavigate = useCallback(
    (intent: NavigationIntent) => {
      intentCounterRef.current += 1;
      setDispatchedIntent({
        id: intentCounterRef.current,
        intent,
      });
      setActiveTab(intent.tab);
      triggerFeedback('tap', settings);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [settings],
  );

  const handleSelectTab = useCallback(
    (tab: TabId) => {
      setDispatchedIntent(null);
      setActiveTab(tab);
      triggerFeedback('tap', settings);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [settings],
  );

  const handleOpenEffect = useCallback(
    (effectId: string) => {
      triggerFeedback('tap', settings);
      setSelectedEffectId(effectId);
    },
    [settings],
  );

  const handleCloseEffect = useCallback(() => {
    setSelectedEffectId(null);
  }, []);

  const handleLaunchPerformance = useCallback((effectId: string) => {
    setSelectedEffectId(null);
    setActivePerformanceEffectId(effectId);
  }, []);

  const handleClosePerformance = useCallback(() => {
    setActivePerformanceEffectId(null);
  }, []);

  if (receiverParams.isReceiverMode) {
    return (
      <div className="apex-viewport">
        <SpectatorReceiverView
          roomCode={receiverParams.roomCode}
          token={receiverParams.token}
          onExitReceiver={() => {
            setReceiverParams({ isReceiverMode: false, roomCode: null, token: null });
          }}
        />
        <div className="apex-dim-scrim" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="apex-viewport">
      <div className="apex-shell">
        <main className="apex-main">
          {activeTab === 'home' ? (
            <HomeView
              onNavigate={handleNavigate}
              onOpenEffect={handleOpenEffect}
            />
          ) : null}

          {activeTab === 'explore' ? (
            <ExploreView
              navigationIntent={dispatchedIntent}
              onOpenEffect={handleOpenEffect}
            />
          ) : null}

          {activeTab === 'connection' ? (
            <ConnectionView onNavigate={handleNavigate} />
          ) : null}

          {activeTab === 'routines' ? (
            <RoutinesView
              navigationIntent={dispatchedIntent}
              onOpenEffect={handleOpenEffect}
              onLaunchPerformance={handleLaunchPerformance}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsView onNavigate={handleNavigate} />
          ) : null}
        </main>

        <BottomTabBar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          connectionStatus={connectionStatus}
        />

        <EffectDetailSheet
          effectId={selectedEffectId}
          onClose={handleCloseEffect}
          onNavigate={handleNavigate}
          onLaunchPerformance={handleLaunchPerformance}
        />

        <PerformanceStage
          effectId={activePerformanceEffectId}
          onClose={handleClosePerformance}
        />
      </div>

      <div className="apex-dim-scrim" aria-hidden="true" />
    </div>
  );
}

export function App(): React.ReactElement {
  return (
    <AppStoreProvider>
      <ApexShell />
    </AppStoreProvider>
  );
}

export default App;
