import { DemoApp } from './app.ts';
import { ConfigError, describeConfig, loadConfig } from './config.ts';
import { createPredyx } from './predyx.ts';
import { seedMarkets } from './seed.ts';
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
app.events.start(cfg.eventPollMs);
if (cfg.liveEvents && cfg.mode === 'live') {
  await app.events.startLive(cfg.keyId, cfg.privateKeyPem, cfg.baseUrl).catch((err) => console.error(`partner-demo: live events off: ${(err as Error).message}`));
}

const server = app.server();
server.listen(cfg.port, cfg.host, () => console.log(`partner-demo: ${describeConfig(cfg)}`));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    app.events.stop();
    predyx.sim?.stop();
    server.close(() => process.exit(0));
  });
}
