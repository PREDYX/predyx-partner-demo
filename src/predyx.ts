import { createTestBridge, generateKeyPair, PredyxClient } from '@predyx/partner-sdk';
import type { DemoConfig } from './config.ts';

export interface Predyx {
  client: PredyxClient;
  /** Only in test mode: the in-memory bridge (for its helpers). */
  testBridge: ReturnType<typeof createTestBridge> | null;
}

/**
 * The one place the demo builds its Predyx client. Live: signed requests to the bridge.
 * Test: the SDK's in-memory bridge (same contract, no network, no account), with a key pair
 * made on the spot because nothing checks the signature.
 */
export function createPredyx(cfg: DemoConfig): Predyx {
  if (cfg.mode === 'live') {
    return { client: new PredyxClient({ keyId: cfg.keyId, privateKey: cfg.privateKeyPem, baseUrl: cfg.baseUrl }), testBridge: null };
  }
  const testBridge = createTestBridge({ treasurySats: 5_000_000n });
  const privateKey = cfg.privateKeyPem || generateKeyPair().privateKeyPem;
  return { client: new PredyxClient({ keyId: cfg.keyId, privateKey, baseUrl: 'https://bridge.test', fetch: testBridge.fetch, retries: 0 }), testBridge };
}
