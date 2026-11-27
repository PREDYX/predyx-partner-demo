import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadInfisicalSecrets } from './infisical.ts';

/**
 * Settings come from three places, in this order (an earlier one wins):
 *   1. the process environment (CircleCI writes plain settings into .env on deploy);
 *   2. `.env` in the working directory (local; copy `.env.example`);
 *   3. Infisical, when SECRETS_PROVIDER=infisical: secrets such as the API private key.
 * Every value is checked at start; a missing one stops the app with its name, never its value.
 */
export interface DemoConfig {
  /** `test`: the SDK's in-memory bridge, no Predyx account needed. `live`: a real bridge. */
  mode: 'test' | 'live';
  baseUrl: string;
  keyId: string;
  privateKeyPem: string;
  webhookPublicKeyPem: string | null;
  host: string;
  port: number;
  publicUrl: string;
  sessionSecret: string;
  adminPassword: string;
  dataDir: string;
  /** Read new events every this many ms (0 = only webhooks and the live stream). */
  eventPollMs: number;
  liveEvents: boolean;
  deployEnv: 'local' | 'test' | 'prod';
  /** Name and initial shown in the site header. */
  brandName: string;
  /** The UI kit's all-in-one build, served at /assets/predyx-ui-kit.js. */
  uiKitBundle: string;
  /** Test mode: chance per market and tick that a simulated other trader trades (0 = off). */
  simActivity: number;
  /** Test mode: create a few example markets at start (through the SDK, like an admin would). */
  seedMarkets: boolean;
  /** Publishable key (`pub_…`) for the UI kit's live price stream; empty = the kit polls. */
  publishableKey: string;
  streamUrl: string;
}

export class ConfigError extends Error {}

const TEST_KEY_ID = 'pk_000000000000000000000001';
/** Test mode: the key the local price stream stand-in accepts (publishable keys are not secret). */
export const TEST_PUBLISHABLE_KEY = 'pub_000000000000000000000001';

export async function loadConfig(env: NodeJS.ProcessEnv = process.env, opts: { envFile?: string | null } = {}): Promise<DemoConfig> {
  const envFile = opts.envFile === undefined ? '.env' : opts.envFile;
  if (envFile && existsSync(envFile) && env === process.env) process.loadEnvFile(envFile);
  if (String(env.SECRETS_PROVIDER ?? '').toLowerCase() === 'infisical') {
    const secrets = await loadInfisicalSecrets(env);
    for (const [k, v] of Object.entries(secrets)) if (!env[k]) env[k] = v;
  }

  const missing: string[] = [];
  const get = (name: string, fallback?: string): string => {
    const v = env[name]?.trim();
    if (v) return v;
    if (fallback !== undefined) return fallback;
    missing.push(name);
    return '';
  };
  const pem = (name: string, required: boolean): string | null => {
    const inline = env[name]?.trim();
    if (inline) return inline.replace(/\\n/g, '\n');
    const file = env[`${name}_FILE`]?.trim();
    if (file) {
      if (!existsSync(file)) throw new ConfigError(`${name}_FILE points to a file that does not exist`);
      return readFileSync(file, 'utf8');
    }
    if (required) missing.push(`${name} (or ${name}_FILE)`);
    return null;
  };

  const mode = get('PREDYX_MODE', 'test') === 'live' ? 'live' : 'test';
  const deployEnv = (['test', 'prod'].includes(String(env.DEPLOY_ENV)) ? env.DEPLOY_ENV : 'local') as DemoConfig['deployEnv'];
  const live = mode === 'live';
  const port = Number(get('PORT', '3200'));
  const host = get('HOST', '127.0.0.1');

  const cfg: DemoConfig = {
    mode,
    baseUrl: get('PREDYX_BASE_URL', 'https://bridge.predyx.com').replace(/\/$/, ''),
    keyId: live ? get('PREDYX_KEY_ID') : get('PREDYX_KEY_ID', TEST_KEY_ID),
    privateKeyPem: (live ? pem('PREDYX_PRIVATE_KEY', true) : pem('PREDYX_PRIVATE_KEY', false)) ?? '',
    webhookPublicKeyPem: pem('PREDYX_WEBHOOK_PUBLIC_KEY', false),
    host,
    port,
    publicUrl: get('DEMO_PUBLIC_URL', `http://${host}:${port}`).replace(/\/$/, ''),
    sessionSecret: get('DEMO_SESSION_SECRET', deployEnv === 'local' ? 'local-only-session-secret-change-me' : undefined),
    adminPassword: get('DEMO_ADMIN_PASSWORD', deployEnv === 'local' ? 'admin' : undefined),
    dataDir: get('DEMO_DATA_DIR', './data'),
    eventPollMs: Number(get('DEMO_EVENT_POLL_MS', '5000')),
    // Test mode runs a local stand-in of the event stream (src/streams.ts), so it is on there.
    liveEvents: get('DEMO_LIVE_EVENTS', mode === 'test' ? 'true' : 'false') === 'true',
    deployEnv,
    brandName: get('DEMO_BRAND_NAME', 'Pulse'),
    uiKitBundle: get('DEMO_UI_KIT_BUNDLE', fileURLToPath(new URL('../vendor/predyx-ui-kit.bundle.js', import.meta.url))),
    simActivity: Math.min(1, Math.max(0, Number(get('DEMO_SIM_ACTIVITY', '0.2')) || 0)),
    seedMarkets: get('DEMO_SEED_MARKETS', mode === 'test' ? 'true' : 'false') === 'true',
    publishableKey: get('PREDYX_PUBLISHABLE_KEY', mode === 'test' ? TEST_PUBLISHABLE_KEY : ''),
    // Test mode: empty = the stand-in on this very server (the browser uses the page's origin).
    streamUrl: get('PREDYX_STREAM_URL', mode === 'test' ? '' : 'https://stream.predyx.com').replace(/\/$/, ''),
  };
  if (cfg.publishableKey && !/^pub_[0-9a-f]{24}$/.test(cfg.publishableKey)) throw new ConfigError('PREDYX_PUBLISHABLE_KEY must look like pub_ followed by 24 hex characters');
  if (cfg.streamUrl && !/^https?:\/\//.test(cfg.streamUrl)) throw new ConfigError('PREDYX_STREAM_URL must start with https://');

  if (missing.length) throw new ConfigError(`missing settings: ${missing.join(', ')} (see .env.example)`);
  if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) throw new ConfigError('PORT must be a port number');
  if (!/^pk_[0-9a-f]{24}$/.test(cfg.keyId)) throw new ConfigError('PREDYX_KEY_ID must look like pk_ followed by 24 hex characters');
  if (live && !/^https?:\/\//.test(cfg.baseUrl)) throw new ConfigError('PREDYX_BASE_URL must start with https://');
  if (cfg.deployEnv !== 'local' && cfg.sessionSecret.length < 32) throw new ConfigError('DEMO_SESSION_SECRET must be at least 32 characters on a server');
  if (cfg.deployEnv !== 'local' && cfg.adminPassword.length < 12) throw new ConfigError('DEMO_ADMIN_PASSWORD must be at least 12 characters on a server');
  return cfg;
}

/** For logs: what the app runs against, without secrets. */
export function describeConfig(c: DemoConfig): string {
  return `mode=${c.mode} env=${c.deployEnv} bridge=${c.mode === 'live' ? c.baseUrl : '(in-memory test bridge)'} key=${c.keyId} webhook=${c.webhookPublicKeyPem ? 'verify' : 'off'} url=${c.publicUrl}`;
}
