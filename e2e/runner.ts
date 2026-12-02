import { writeFileSync } from 'node:fs';
import type { PredyxClient } from '@predyxcom/partner-sdk';
import type { DemoConfig } from '../src/config.ts';

/**
 * Where the suite runs (partner test plan §1):
 *   test - the SDK's in-memory bridge, no network (every CI run, anywhere);
 *   stub - the Docker bridge with the stub core (signatures, replay, rate limits, routing);
 *   full - a real bridge with real services (local full stack, the test environment).
 */
export type Level = 'test' | 'stub' | 'full';

export interface Scenario {
  /** Id from the test plan, e.g. E2E-04. */
  id: string;
  title: string;
  levels: Level[];
  /** Moves no money and creates nothing: allowed in the prod smoke test (E2E_READ_ONLY=yes). */
  readOnly?: boolean;
  /** Settings the scenario needs beyond the base ones; skipped (with the reason) when missing. */
  needs?: string[];
  run: (ctx: Ctx) => Promise<void>;
}

export interface Ctx {
  level: Level;
  client: PredyxClient;
  cfg: DemoConfig;
  env: NodeJS.ProcessEnv;
  /** Unique per run, so runs against the same environment never collide. */
  runId: string;
  log: (line: string) => void;
}

export interface Result {
  id: string;
  title: string;
  status: 'pass' | 'fail' | 'skip';
  ms: number;
  detail?: string;
  log: string[];
}

export class AssertionError extends Error {}

export function check(cond: unknown, message: string): asserts cond {
  if (!cond) throw new AssertionError(message);
}

export function eq<T>(actual: T, expected: T, what: string): void {
  if (actual !== expected) throw new AssertionError(`${what}: expected ${String(expected)}, got ${String(actual)}`);
}

/** Runs `fn` and expects a PredyxApiError-like error with this status (and code, if given). */
export async function rejects(fn: () => Promise<unknown>, status: number, code?: string): Promise<void> {
  try {
    await fn();
  } catch (err) {
    const e = err as { status?: number; code?: string | null; message?: string };
    if (e.status === status && (!code || e.code === code)) return;
    throw new AssertionError(`expected ${status}${code ? ` ${code}` : ''}, got ${e.status ?? 'no status'} ${e.code ?? ''} ${e.message ?? ''}`.trim());
  }
  throw new AssertionError(`expected ${status}${code ? ` ${code}` : ''}, but the call succeeded`);
}

export async function runAll(scenarios: Scenario[], base: { level: Level; env: NodeJS.ProcessEnv; client: PredyxClient; cfg: DemoConfig }, only: string[]): Promise<Result[]> {
  const { level, env } = base;
  const runId = `e2e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const results: Result[] = [];
  for (const s of scenarios) {
    if (only.length && !only.some((o) => s.id.startsWith(o))) continue;
    const log: string[] = [];
    if (!s.levels.includes(level)) {
      results.push({ id: s.id, title: s.title, status: 'skip', ms: 0, detail: `not on level ${level}`, log });
      continue;
    }
    const missing = (s.needs ?? []).filter((k) => !env[k]?.trim());
    if (missing.length) {
      results.push({ id: s.id, title: s.title, status: 'skip', ms: 0, detail: `needs ${missing.join(', ')}`, log });
      continue;
    }
    const t0 = Date.now();
    try {
      await s.run({ ...base, runId, log: (l) => log.push(l) });
      results.push({ id: s.id, title: s.title, status: 'pass', ms: Date.now() - t0, log });
    } catch (err) {
      const e = err as Error & { status?: number; code?: string; requestId?: string };
      const extra = e.requestId ? ` (request ${e.requestId})` : '';
      results.push({ id: s.id, title: s.title, status: 'fail', ms: Date.now() - t0, detail: `${e.message}${extra}`, log });
    }
  }
  return results;
}

export function report(results: Result[]): string {
  const icon = { pass: 'ok  ', fail: 'FAIL', skip: 'skip' } as const;
  const lines = results.map((r) => `${icon[r.status]} ${r.id.padEnd(7)} ${r.title}${r.status === 'pass' ? ` (${r.ms} ms)` : r.detail ? ` - ${r.detail}` : ''}${(r.status === 'fail' || process.env.E2E_VERBOSE === '1') && r.log.length ? `\n       ${r.log.join('\n       ')}` : ''}`);
  const n = (s: Result['status']) => results.filter((r) => r.status === s).length;
  lines.push('', `${n('pass')} passed, ${n('fail')} failed, ${n('skip')} skipped`);
  return lines.join('\n');
}

/** JUnit XML for CircleCI's test summary (`store_test_results`). */
export function writeJUnit(file: string, results: Result[], suite: string): void {
  const x = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
  const cases = results
    .map((r) => {
      const inner = r.status === 'fail' ? `<failure message="${x(r.detail ?? '')}">${x(r.log.join('\n'))}</failure>` : r.status === 'skip' ? `<skipped message="${x(r.detail ?? '')}"/>` : '';
      return `  <testcase classname="${x(suite)}" name="${x(`${r.id} ${r.title}`)}" time="${(r.ms / 1000).toFixed(3)}">${inner}</testcase>`;
    })
    .join('\n');
  const fails = results.filter((r) => r.status === 'fail').length;
  const skips = results.filter((r) => r.status === 'skip').length;
  writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="${x(suite)}" tests="${results.length}" failures="${fails}" skipped="${skips}">\n${cases}\n</testsuite>\n`);
}
