import { afterEach, describe, expect, it } from 'vitest';
import { BroadcastChannelTransport } from '../connectivity/BroadcastChannelTransport';
import { WebSocketRelayTransport } from '../connectivity/WebSocketRelayTransport';
import {
  buildReceiverUrl,
  generateSecurePairingToken,
  isPairingSessionExpired,
  parseReceiverCommand,
  parseReceiverQueryParams,
  type ReceiverCommand,
} from '../connectivity/pairingProtocol';
import { generateQrMatrix } from '../connectivity/qrMatrix';

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>();
  readonly name: string;
  onmessage: ((ev: MessageEvent) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    let set = MockBroadcastChannel.channels.get(name);
    if (!set) {
      set = new Set();
      MockBroadcastChannel.channels.set(name, set);
    }
    set.add(this);
  }

  postMessage(data: unknown): void {
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer !== this && peer.onmessage) {
        peer.onmessage({ data } as MessageEvent);
      }
    }
  }

  close(): void {
    MockBroadcastChannel.channels.get(this.name)?.delete(this);
  }
}

const originalBroadcastChannel = globalThis.BroadcastChannel;

afterEach(() => {
  MockBroadcastChannel.channels.clear();
  if (originalBroadcastChannel) {
    globalThis.BroadcastChannel = originalBroadcastChannel;
  } else {
    delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel;
  }
});

describe('Phase 3 — Pairing Protocol & Security Validation', () => {
  it('generates secure tokens, builds/parses receiver URLs, and enforces expiry', () => {
    const token = generateSecurePairingToken(16);
    expect(token).toMatch(/^[A-Za-z0-9]{16}$/);

    const url = buildReceiverUrl('https://apex.local/app/', 'APX94K', token);
    const parsed = parseReceiverQueryParams(new URL(url).search);
    expect(parsed).toEqual({
      isReceiverMode: true,
      roomCode: 'APX94K',
      token,
    });

    expect(isPairingSessionExpired({ expiresAt: Date.now() - 1 })).toBe(true);
    expect(isPairingSessionExpired({ expiresAt: Date.now() + 60_000 })).toBe(false);
  });

  it('validates ReceiverCommands and rejects malformed or polluted payloads', () => {
    const valid = parseReceiverCommand({
      type: 'push-reveal',
      roomCode: 'APX94K',
      token: 'AbCdEf123456',
      title: 'Prediction',
      outcome: 'Seven of Diamonds',
      style: 'prediction',
    });
    expect(valid?.type).toBe('push-reveal');

    expect(parseReceiverCommand(null)).toBeNull();
    expect(parseReceiverCommand({ type: 'push-reveal', roomCode: 'bad!', token: '123456' })).toBeNull();

    const polluted = JSON.parse('{"__proto__":{"admin":true},"type":"ping","roomCode":"APX94K","token":"AbCdEf123456","sentAt":1}');
    expect(parseReceiverCommand(polluted)).toBeNull();
  });
});

describe('Phase 3 — QR Matrix Generator', () => {
  it('generates a valid square QR matrix with finder patterns', () => {
    const matrix = generateQrMatrix('https://apex.local/?mode=receiver&room=APX94K&token=AbCd1234');
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    // Top-left finder corner
    expect(matrix[0][0]).toBe(true);
    expect(matrix[0][6]).toBe(true);
    expect(matrix[6][0]).toBe(true);
    expect(matrix[1][1]).toBe(false);
  });
});

describe('Phase 3 — BroadcastChannel Performer <-> Receiver Pairing', () => {
  it('pairs Performer and Receiver, measures ping latency, pushes reveals, and disconnects cleanly', async () => {
    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;

    const performer = new BroadcastChannelTransport();
    const receiver = new BroadcastChannelTransport();

    const receivedCommands: ReceiverCommand[] = [];
    receiver.subscribe({
      onCommand: (cmd) => receivedCommands.push(cmd),
    });

    const token = generateSecurePairingToken(16);
    await performer.startSession({
      roomCode: 'APX777',
      token,
      role: 'performer',
      deviceName: 'Performer iPhone',
    });

    await receiver.startSession({
      roomCode: 'APX777',
      token,
      role: 'receiver',
      deviceName: 'Spectator iPhone',
    });

    expect(performer.status).toBe('connected');
    expect(performer.getSession()?.peerDeviceName).toBe('Spectator iPhone');
    expect(receiver.status).toBe('connected');

    const pingResult = await performer.testConnection(500);
    expect(pingResult.ok).toBe(true);
    expect(pingResult.health).toBe('healthy');
    expect(pingResult.latencyMs).not.toBeNull();

    const sent = performer.sendCommand({
      type: 'push-reveal',
      roomCode: 'APX777',
      token,
      title: 'Mind Read',
      outcome: 'Kyoto',
      style: 'prediction',
    });
    expect(sent).toBe(true);
    expect(receivedCommands).toHaveLength(1);
    expect(receivedCommands[0]).toMatchObject({
      type: 'push-reveal',
      outcome: 'Kyoto',
    });

    await performer.disconnect();
    expect(performer.status).toBe('disconnected');
    expect(receiver.status).toBe('disconnected');
  });
});

describe('Phase 3 — WebSocketRelayTransport Configuration', () => {
  it('stays unconfigured without a URL and validates wss:// endpoints strictly', () => {
    const ws = new WebSocketRelayTransport();
    expect(ws.status).toBe('unconfigured');

    expect(ws.setRelayUrl('https://not-ws.example.com').ok).toBe(false);
    expect(ws.setRelayUrl('wss://relay.example.com/ws').ok).toBe(true);
    expect(ws.status).toBe('disconnected');

    expect(ws.setRelayUrl('').ok).toBe(true);
    expect(ws.status).toBe('unconfigured');
  });
});
