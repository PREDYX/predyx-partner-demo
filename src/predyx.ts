import { createTestBridge, generateKeyPair, PredyxClient } from '@predyx/partner-sdk';
import type { DemoConfig } from './config.ts';
import { createMarketSim } from './sim.ts';

export interface Predyx {
  client: PredyxClient;
  /** Only in test mode: the market simulator around the SDK's test bridge. */
  sim: ReturnType<typeof createMarketSim> | null;
}

/**
 * The one place the demo builds its Predyx client. Live: signed requests to the bridge.
 * Test: the SDK's in-memory bridge (same contract, no network, no account) inside the demo's
 * market simulator (src/sim.ts: moving prices, orders, lifecycle), with a key pair made on the
 * spot because nothing checks the signature. `plain: true` uses the SDK's test bridge alone, as
 * the e2e suite does.
 */
export function createPredyx(cfg: DemoConfig, o: { plain?: boolean } = {}): Predyx {
  if (cfg.mode === 'live') {
    return { client: new PredyxClient({ keyId: cfg.keyId, privateKey: cfg.privateKeyPem, baseUrl: cfg.baseUrl }), sim: null };
  }
  const privateKey = cfg.privateKeyPem || generateKeyPair().privateKeyPem;
  if (o.plain) {
    const bridge = createTestBridge({ treasurySats: 5_000_000n });
    return { client: new PredyxClient({ keyId: cfg.keyId, privateKey, baseUrl: 'https://bridge.test', fetch: bridge.fetch, retries: 0 }), sim: null };
  }
  const sim = createMarketSim({ treasurySats: 5_000_000n, activity: cfg.simActivity });
  return { client: new PredyxClient({ keyId: cfg.keyId, privateKey, baseUrl: 'https://bridge.test', fetch: sim.fetch, retries: 0 }), sim };
}
