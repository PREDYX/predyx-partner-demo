import { DemoApp } from './app.ts';
import { ConfigError, describeConfig, loadConfig } from './config.ts';
import { createPredyx } from './predyx.ts';
import { seedMarkets } from './seed.ts';
import { startStreamStandIns, type StandIns } from './streams.ts';
import { DemoStore } from './store.ts';

let cfg;
try {
  cfg = await loadConfig();
} catch (err) {
  console.error(`partner-demo: ${err instanceof ConfigError ? err.message : (err as Error).message}`);
  process.exit(1);
}

const predyx = createPredyx(cfg);
if (predyx.sim) {
  predyx.sim.start();
  if (cfg.seedMarkets) console.log(`partner-demo: test mode, ${await seedMarkets(predyx.client)} example markets created`);
}
const store = new DemoStore(cfg.mode === 'test' ? null : cfg.dataDir);
const app = new DemoApp(cfg, predyx, store);
const server = app.server();

// Test mode: local stand-ins of Predyx's price stream and partner event stream on this server.
let standIns: StandIns | null = null;
if (predyx.sim && predyx.bus) {
  const sim = predyx.sim;
  standIns = startStreamStandIns(server, { bus: predyx.bus, publishableKey: cfg.publishableKey, hasMarket: sim.hasMarket, pricesFor: sim.pricesFor });
}

server.listen(cfg.port, cfg.host, () => {
  console.log(`partner-demo: ${describeConfig(cfg)}`);
  app.events.start(cfg.eventPollMs);
  if (cfg.liveEvents) {
    // The SDK's live event stream: the bridge in live mode, the stand-in on this server in test mode.
    const base = cfg.mode === 'live' ? cfg.baseUrl : `http://${cfg.host}:${cfg.port}`;
    app.events.startLive(cfg.keyId, predyx.privateKeyPem, base).catch((err) => console.error(`partner-demo: live events off: ${(err as Error).message}`));
  }
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    app.events.stop();
    app.closeStreams();
    standIns?.close();
    predyx.sim?.stop();
    server.close(() => process.exit(0));
  });
}
