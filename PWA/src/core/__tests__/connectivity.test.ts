import { afterEach, describe, expect, it } from 'vitest';
import {
  IOS_SAFARI_BLE_DISCLOSURE,
  collectBrowserCapabilities,
  collectBrowserDiagnosticItems,
} from '../connectivity/diagnostics';
import {
  NullUnpairedTransport,
  TransportRegistry,
  generateLocalPreviewCode,
  nullUnpairedTransport,
  transportRegistry,
  validatePairingInput,
} from '../connectivity/transportRegistry';
import type { ConnectivityTransport } from '../connectivity/types';

const originalBluetoothDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  'bluetooth',
);

afterEach(() => {
  if (originalBluetoothDescriptor) {
    Object.defineProperty(navigator, 'bluetooth', originalBluetoothDescriptor);
  } else {
    delete (navigator as unknown as { bluetooth?: unknown }).bluetooth;
  }
});

describe('NullUnpairedTransport & TransportRegistry', () => {
  it('stays disconnected, reports accurate capabilities, and refuses to fabricate connections', async () => {
    const transport = new NullUnpairedTransport();
    expect(transport.id).toBe('null-unpaired');
    expect(transport.status).toBe('disconnected');
    expect(transport.capabilities).toEqual({
      supportsCrossNetwork: false,
      supportsLanP2P: false,
      requiresBackend: true,
      requiresNativeBridge: false,
    });

    await expect(transport.connect()).rejects.toThrow(/Phase 4/i);
    expect(transport.status).toBe('disconnected');

    await expect(transport.disconnect()).resolves.toBeUndefined();
    expect(transport.status).toBe('disconnected');

    const diagnostics = await transport.getDiagnostics();
    expect(diagnostics.length).toBeGreaterThanOrEqual(7);
    expect(transport.validatePairingInput('apex://pair?room=APX999').valid).toBe(
      true,
    );
  });

  it('registers and resolves transports cleanly in TransportRegistry', () => {
    expect(transportRegistry.getActive()).toBe(nullUnpairedTransport);

    const registry = new TransportRegistry(nullUnpairedTransport);
    const customTransport: ConnectivityTransport = {
      id: 'mock-relay',
      label: 'Mock Relay',
      status: 'unconfigured',
      capabilities: {
        supportsCrossNetwork: true,
        supportsLanP2P: false,
        requiresBackend: true,
        requiresNativeBridge: false,
      },
      getDiagnostics: async () => [],
      validatePairingInput,
      connect: async () => undefined,
      disconnect: async () => undefined,
    };

    registry.register(customTransport);
    expect(registry.getAll()).toHaveLength(2);
    expect(registry.getById('mock-relay')).toBe(customTransport);
    expect(registry.setActive('mock-relay')).toBe(customTransport);
    expect(registry.getActive()).toBe(customTransport);
    expect(() => registry.setActive('missing-transport')).toThrow(
      /unknown transport/i,
    );
  });
});

describe('Pairing Input Validation & Local Preview Code', () => {
  it('accepts valid apex://pair URIs, https:// room links, and 6–8 char room codes', () => {
    const apexUri = validatePairingInput('apex://pair?room=ab12cd');
    expect(apexUri.valid).toBe(true);
    expect(apexUri.scheme).toBe('apex-url');
    expect(apexUri.normalizedCode).toBe('AB12CD');

    const httpsRoom = validatePairingInput(
      'https://apex.example.com/join?room=STAGE99',
    );
    expect(httpsRoom.valid).toBe(true);
    expect(httpsRoom.scheme).toBe('https-url');
    expect(httpsRoom.normalizedCode).toBe('STAGE99');

    const httpsCode = validatePairingInput(
      'https://apex.example.com/join?code=xyz789',
    );
    expect(httpsCode.valid).toBe(true);
    expect(httpsCode.scheme).toBe('https-url');
    expect(httpsCode.normalizedCode).toBe('XYZ789');

    const compactCode = validatePairingInput('ab-12 c3');
    expect(compactCode.valid).toBe(true);
    expect(compactCode.scheme).toBe('room-code');
    expect(compactCode.normalizedCode).toBe('AB12C3');

    const eightCharCode = validatePairingInput('APEX2026');
    expect(eightCharCode.valid).toBe(true);
    expect(eightCharCode.scheme).toBe('room-code');
    expect(eightCharCode.normalizedCode).toBe('APEX2026');
  });

  it('rejects empty, oversized, control-char, malformed, and non-allowlisted inputs', () => {
    expect(validatePairingInput('').valid).toBe(false);
    expect(validatePairingInput('   ').valid).toBe(false);
    expect(validatePairingInput('A'.repeat(257)).valid).toBe(false);
    expect(validatePairingInput('ABC\n123').valid).toBe(false);
    expect(validatePairingInput('ABC\u0000123').valid).toBe(false);
    expect(validatePairingInput('ABC12').valid).toBe(false);
    expect(validatePairingInput('ABCDEFGHI').valid).toBe(false);

    // Non-allowlisted schemes
    expect(validatePairingInput('javascript:alert(1)').valid).toBe(false);
    expect(validatePairingInput('http://apex.example.com?room=ABC123').valid).toBe(
      false,
    );
    expect(validatePairingInput('ws://apex.example.com?room=ABC123').valid).toBe(
      false,
    );
    expect(validatePairingInput('file:///etc/passwd?room=ABC123').valid).toBe(
      false,
    );

    // Malformed apex:// and https:// links
    expect(validatePairingInput('apex://wronghost?room=ABC123').valid).toBe(
      false,
    );
    expect(validatePairingInput('apex://pair?room=bad!').valid).toBe(false);
    expect(validatePairingInput('apex://pair').valid).toBe(false);
    expect(validatePairingInput('https://apex.example.com/join').valid).toBe(
      false,
    );
    expect(validatePairingInput('https://').valid).toBe(false);
  });

  it('generates well-formed local preview codes matching room code rules', () => {
    const code = generateLocalPreviewCode();
    expect(code).toMatch(/^APX[A-Z2-9]{6}$/);
    const validation = validatePairingInput(code);
    expect(validation.valid).toBe(false); // 9 chars: deliberately distinct from 6-8 char live codes
    expect(code.length).toBe(9);
  });
});

describe('Browser Diagnostics & iOS Safari Web Bluetooth Disclosure', () => {
  it('reports Web Bluetooth as unsupported when navigator.bluetooth is absent', async () => {
    delete (navigator as unknown as { bluetooth?: unknown }).bluetooth;

    const capabilities = collectBrowserCapabilities();
    expect(capabilities.webBluetoothSupported).toBe(false);
    expect(capabilities.iosSafariBleDisclosure).toBe(IOS_SAFARI_BLE_DISCLOSURE);
    expect(IOS_SAFARI_BLE_DISCLOSURE).toContain('navigator.bluetooth');
    expect(IOS_SAFARI_BLE_DISCLOSURE).toContain('iOS Safari');

    const items = await collectBrowserDiagnosticItems();
    const bleItem = items.find((item) => item.id === 'web-bluetooth');
    expect(bleItem).toBeDefined();
    expect(bleItem?.status).toBe('unsupported');
    expect(bleItem?.detail).toContain('iOS Safari');
  });

  it('reports info with iOS Safari caveat even when navigator.bluetooth is present', async () => {
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: {},
    });

    const capabilities = collectBrowserCapabilities();
    expect(capabilities.webBluetoothSupported).toBe(true);

    const items = await collectBrowserDiagnosticItems();
    const bleItem = items.find((item) => item.id === 'web-bluetooth');
    expect(bleItem?.status).toBe('info');
    expect(bleItem?.detail).toContain('unavailable on iOS Safari');
  });
});
