// npm run e2e [-- E2E-04 SEC]   (ids or prefixes; none = all)
// Level: E2E_LEVEL=test|stub|full; default `test` in PREDYX_MODE=test, otherwise `full`.
// Prod: E2E_READ_ONLY=yes runs only the scenarios that move no money.
// Report: printed; JUnit XML too when E2E_JUNIT=<file> (CircleCI store_test_results).
import { loadConfig } from '../src/config.ts';
import { createPredyx } from '../src/predyx.ts';
import { report, runAll, writeJUnit, type Level } from './runner.ts';
import { scenarios } from './scenarios.ts';

const cfg = await loadConfig();
const level = (process.env.E2E_LEVEL || (cfg.mode === 'test' ? 'test' : 'full')) as Level;
if (!['test', 'stub', 'full'].includes(level)) throw new Error('E2E_LEVEL must be test, stub or full');
if (level !== 'test' && cfg.mode !== 'live') throw new Error(`E2E_LEVEL=${level} needs PREDYX_MODE=live`);
const readOnly = process.env.E2E_READ_ONLY === 'yes';
if (cfg.deployEnv === 'prod' && !readOnly && process.env.E2E_ALLOW_PROD !== 'yes') {
  throw new Error('refusing to move money on prod: E2E_READ_ONLY=yes runs the read-only smoke test; E2E_ALLOW_PROD=yes is for the manual one');
}

// The suite checks the SDK contract: in test mode it runs on the SDK's test bridge alone.
const { client } = createPredyx(cfg, { plain: true });
console.log(`partner-demo e2e: level=${level} ${cfg.mode === 'live' ? cfg.baseUrl : 'in-memory bridge'}\n`);
const results = await runAll(readOnly ? scenarios.filter((s) => s.readOnly) : scenarios, { level, env: process.env, client, cfg }, process.argv.slice(2));
console.log(report(results));
if (process.env.E2E_JUNIT) writeJUnit(process.env.E2E_JUNIT, results, `partner-e2e-${level}`);
process.exitCode = results.some((r) => r.status === 'fail') ? 1 : 0;
