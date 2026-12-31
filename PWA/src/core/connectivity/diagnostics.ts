import type { TransportDiagnosticItem } from './types';

export interface BrowserCapabilityReport {
  readonly online: boolean;
  readonly secureContext: boolean;
  readonly serviceWorkerSupported: boolean;
  readonly webSocketSupported: boolean;
  readonly webRtcSupported: boolean;
  readonly broadcastChannelSupported: boolean;
  readonly indexedDbSupported: boolean;
  readonly vibrateSupported: boolean;
  readonly webBluetoothSupported: boolean;
  readonly iosSafariBleDisclosure: string;
  readonly checkedAt: number;
}

export const IOS_SAFARI_BLE_DISCLOSURE =
  'Web Bluetooth (navigator.bluetooth) is not supported in iOS Safari or iOS Home Screen PWAs. External BLE clickers and Watch companions require a Phase 5 native iOS wrapper; Phase 4 two-device sync uses TLS WebSockets / WebRTC over IP.';

export function collectBrowserCapabilities(): BrowserCapabilityReport {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';

  return {
    online: hasNavigator ? navigator.onLine : false,
    secureContext: hasWindow ? Boolean(window.isSecureContext) : false,
    serviceWorkerSupported: hasNavigator && 'serviceWorker' in navigator,
    webSocketSupported: hasWindow && 'WebSocket' in window,
    webRtcSupported: hasWindow && 'RTCPeerConnection' in window,
    broadcastChannelSupported: hasWindow && 'BroadcastChannel' in window,
    indexedDbSupported: hasWindow && 'indexedDB' in window,
    vibrateSupported:
      hasNavigator &&
      'vibrate' in navigator &&
      typeof navigator.vibrate === 'function',
    webBluetoothSupported: hasNavigator && 'bluetooth' in navigator,
    iosSafariBleDisclosure: IOS_SAFARI_BLE_DISCLOSURE,
    checkedAt: Date.now(),
  };
}

export async function collectBrowserDiagnosticItems(): Promise<
  readonly TransportDiagnosticItem[]
> {
  const report = collectBrowserCapabilities();

  return [
    {
      id: 'network-online',
      label: 'Network Status',
      status: report.online ? 'available' : 'unavailable',
      detail: report.online
        ? 'Browser reports network reachability (Phase 1 stays local-only)'
        : 'Offline — Phase 1 shell & local persistence continue operating',
    },
    {
      id: 'secure-context',
      label: 'Secure Context (HTTPS)',
      status: report.secureContext ? 'available' : 'unavailable',
      detail: report.secureContext
        ? 'Secure context active for Service Worker and WebCrypto'
        : 'Non-HTTPS context — Service Worker requires HTTPS or localhost',
    },
    {
      id: 'service-worker',
      label: 'Service Worker',
      status: report.serviceWorkerSupported ? 'available' : 'unsupported',
      detail: report.serviceWorkerSupported
        ? 'Offline shell caching API supported'
        : 'Service Worker API unavailable in this browser context',
    },
    {
      id: 'websocket',
      label: 'WebSocket API',
      status: report.webSocketSupported ? 'available' : 'unsupported',
      detail: report.webSocketSupported
        ? 'Ready for Phase 4 relay transport (no active socket in Phase 1)'
        : 'WebSocket API unavailable',
    },
    {
      id: 'webrtc',
      label: 'WebRTC DataChannel',
      status: report.webRtcSupported ? 'available' : 'unsupported',
      detail: report.webRtcSupported
        ? 'RTCPeerConnection available for future LAN/P2P transport'
        : 'RTCPeerConnection unavailable',
    },
    {
      id: 'indexeddb',
      label: 'IndexedDB Storage',
      status: report.indexedDbSupported ? 'available' : 'unavailable',
      detail: report.indexedDbSupported
        ? 'Local apex-db persistence available'
        : 'IndexedDB unavailable — using LocalStorage fallback',
    },
    {
      id: 'vibrate',
      label: 'Navigator Haptics',
      status: report.vibrateSupported ? 'available' : 'info',
      detail: report.vibrateSupported
        ? 'navigator.vibrate supported'
        : 'navigator.vibrate unsupported on iOS Safari (safe no-op)',
    },
    {
      id: 'web-bluetooth',
      label: 'Web Bluetooth',
      status: report.webBluetoothSupported ? 'info' : 'unsupported',
      detail: report.webBluetoothSupported
        ? 'navigator.bluetooth detected in this browser, but unavailable on iOS Safari; Phase 1 uses no BLE'
        : 'Unsupported on iOS Safari — native iOS bridge required for BLE peripherals',
    },
  ];
}
