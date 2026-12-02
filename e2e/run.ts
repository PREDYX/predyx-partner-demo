// npm run e2e [-- E2E-04 SEC]   (ids or prefixes; none = all)
// Level: E2E_LEVEL=test|stub|full; default `test` in PREDYX_MODE=test, otherwise `full`.
// Prod: E2E_READ_ONLY=yes runs only the scenarios that move no money.
// Report: printed; JUnit XML too when E2E_JUNIT=<file> (CircleCI store_test_results).
import { PredyxClient } from '@predyxcom/partner-sdk';
import { responseChecker, type PredyxContractError } from '@predyxcom/partner-sdk/contract';
import { loadConfig } from '../src/config.ts';
import { createPredyx } from '../src/predyx.ts';
import { report, runAll, writeJUnit, type Level, type Result } from './runner.ts';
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
// Every answer is checked against the API document (@predyxcom/partner-sdk/contract). On `full` a
// mismatch fails the CONTRACT line; on `test` and `stub` (in-memory bridge, stub core) it is
// reported only: those answer with stand-in shapes.
const contract: PredyxContractError[] = [];
const check = responseChecker((e) => contract.push(e));
let checked = 0;
const onResponse: typeof check = (info) => {
  checked++;
  check(info);
};
const { client: plain } = createPredyx(cfg, { plain: true });
const client =
  cfg.mode === 'live'
    ? new PredyxClient({ keyId: cfg.keyId, privateKey: cfg.privateKeyPem, baseUrl: cfg.baseUrl, onResponse })
    : plain;
console.log(`partner-demo e2e: level=${level} ${cfg.mode === 'live' ? cfg.baseUrl : 'in-memory bridge'}\n`);
const results = await runAll(readOnly ? scenarios.filter((s) => s.readOnly) : scenarios, { level, env: process.env, client, cfg }, process.argv.slice(2));
if (cfg.mode === 'live') {
  const seen = new Map<string, number>();
  for (const e of contract) seen.set(e.message, (seen.get(e.message) ?? 0) + 1);
  const lines = [...seen].map(([m, n]) => `${m}${n > 1 ? ` (x${n})` : ''}`);
  const contractResult: Result = {
    id: 'CONTRACT',
    title: `Every answer matches the API document (${checked} answers checked)`,
    status: contract.length === 0 ? 'pass' : level === 'full' ? 'fail' : 'skip',
    ms: 0,
    detail: contract.length ? `${contract.length} mismatching answer(s):\n    ${lines.join('\n    ')}` : undefined,
    log: [],
  };
  results.push(contractResult);
}
console.log(report(results));
if (process.env.E2E_JUNIT) writeJUnit(process.env.E2E_JUNIT, results, `partner-e2e-${level}`);
process.exitCode = results.some((r) => r.status === 'fail') ? 1 : 0;
