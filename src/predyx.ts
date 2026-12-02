import { createTestBridge, generateKeyPair, PredyxClient } from '@predyxcom/partner-sdk';
import type { DemoConfig } from './config.ts';
import { createMarketSim } from './sim.ts';
import { createStreamBus, type StreamBus } from './streams.ts';

export interface Predyx {
  client: PredyxClient;
  /** Only in test mode: the market simulator around the SDK's test bridge. */
  sim: ReturnType<typeof createMarketSim> | null;
  /** Only in test mode: what the simulator sends to the stream stand-ins (src/streams.ts). */
  bus: StreamBus | null;
  /** The key the client signs with (test mode makes one), for the SDK's event stream. */
  privateKeyPem: string;
}

/**
 * The one place the demo builds its Predyx client. Live: signed requests to the bridge.
 * Test: the SDK's in-memory bridge (same contract, no network, no account) inside the demo's
 * market simulator (src/sim.ts: moving prices, orders, lifecycle, stream events), with a key pair
 * made on the spot because nothing checks the signature. `plain: true` uses the SDK's test bridge
 * alone, as the e2e suite does.
 */
export function createPredyx(cfg: DemoConfig, o: { plain?: boolean } = {}): Predyx {
  if (cfg.mode === 'live') {
    return { client: new PredyxClient({ keyId: cfg.keyId, privateKey: cfg.privateKeyPem, baseUrl: cfg.baseUrl }), sim: null, bus: null, privateKeyPem: cfg.privateKeyPem };
  }
  const privateKeyPem = cfg.privateKeyPem || generateKeyPair().privateKeyPem;
  if (o.plain) {
    const bridge = createTestBridge({ treasurySats: 5_000_000n });
    return { client: new PredyxClient({ keyId: cfg.keyId, privateKey: privateKeyPem, baseUrl: 'https://bridge.test', fetch: bridge.fetch, retries: 0 }), sim: null, bus: null, privateKeyPem };
  }
  const bus = createStreamBus();
  const sim = createMarketSim({
    treasurySats: 5_000_000n,
    activity: cfg.simActivity,
    emit: (event, payload) => bus.emit('public', event, payload),
    onEvent: (e) => bus.emit('partner', e),
  });
  return { client: new PredyxClient({ keyId: cfg.keyId, privateKey: privateKeyPem, baseUrl: 'https://bridge.test', fetch: sim.fetch, retries: 0 }), sim, bus, privateKeyPem };
}
