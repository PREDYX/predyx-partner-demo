// npm run load
// One partner's traffic through the SDK (every request really signed), at a target rate, with a
// mix of reads, trades and money moves. Prints p50/p95/p99 per class and writes a JSON result
// for the measurements table in the partner test plan.
//
//   LOAD_RPS=50 LOAD_SECONDS=60 LOAD_USERS=20 LOAD_MIX=read:60,trade:30,money:10 npm run load
//   LOAD_SCENARIO=LOAD-02 LOAD_OUT=results/load-02.json ...
//
// Never against prod: it creates users and moves (small) amounts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { PredyxApiError, PredyxClient, type Market } from '@predyxcom/partner-sdk';
import { loadConfig } from '../src/config.ts';
import { createPredyx } from '../src/predyx.ts';

// trade = market buy, sell = market sell of held shares (lmsr), clob = limit orders on hybrid markets
// (a resting buy, or a sell of held shares priced to cross the resting buys, so orders fill).
type Cls = 'read' | 'trade' | 'sell' | 'clob' | 'money';
const CLASSES = ['read', 'trade', 'sell', 'clob', 'money'] as const;

const cfg = await loadConfig();
if (cfg.deployEnv === 'prod') throw new Error('load tests never run against prod (partner test plan §1)');
const env = process.env;
const rps = Number(env.LOAD_RPS ?? 20);
const seconds = Number(env.LOAD_SECONDS ?? 30);
const userCount = Number(env.LOAD_USERS ?? 10);
const concurrency = Number(env.LOAD_CONCURRENCY ?? 64);
const allocateSats = BigInt(env.LOAD_ALLOCATE_SATS ?? 5_000);
const mix = parseMix(env.LOAD_MIX ?? 'read:60,trade:30,money:10');
const scenario = env.LOAD_SCENARIO ?? 'LOAD-02';
// A market buy is at least 100 sats (400 below that).
const tradeSats = env.LOAD_TRADE_SATS ?? '100';
const timing = createTimingRecorder();
// Live: the same client as createPredyx, plus onTiming (bridge-auth and service times from the
// X-Bridge-Timing / Server-Timing headers). The in-memory bridge sends neither header.
const client: PredyxClient =
  cfg.mode === 'live'
    ? new PredyxClient(timing.withOptions({ keyId: cfg.keyId, privateKey: cfg.privateKeyPem, baseUrl: cfg.baseUrl }))
    : createPredyx(cfg).client;
const runId = `load${Date.now().toString(36)}`;

console.log(`partner-demo load: ${scenario} ${cfg.mode === 'live' ? cfg.baseUrl : 'in-memory bridge'} rps=${rps} for ${seconds}s, users=${userCount}, mix=${JSON.stringify(mix)}`);

// ---------------------------------------------------------------- setup (not measured)
// LOAD_REUSE_USERS=1: sub-users that already hold at least LOAD_ALLOCATE_SATS (no allocation, e.g.
// when the partner's daily allocate limit is used up). LOAD_MARKETS=N: spread trades and reads over
// N open lmsr markets of the partner (one market serializes on its pool lock, ~20 buys/s).
const users: string[] = [];
if (env.LOAD_REUSE_USERS === '1') {
  for (let page = 0, cursor: string | undefined; page < 50 && users.length < userCount; page++) {
    const r = (await client.users.list({ limit: 100, ...(cursor ? { cursor } : {}) })) as unknown as { users: Array<{ externalUserId: string; availableSats: string }>; nextCursor?: string | null };
    for (const u of r.users) if (users.length < userCount && BigInt(u.availableSats) >= allocateSats) users.push(u.externalUserId);
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  if (!users.length) throw new Error('LOAD_REUSE_USERS: no sub-user with enough balance');
} else {
  for (let i = 0; i < userCount; i++) {
    const id = `${runId}-u${i}`;
    await client.users.create({ externalUserId: id });
    await client.users.allocate(id, { amountSats: allocateSats.toString() });
    users.push(id);
  }
}
const marketCount = Number(env.LOAD_MARKETS ?? 1);
const markets: Market[] = marketCount > 1 ? await openMarkets(client, marketCount) : [await setupMarket(client)];
const market = markets[0]!;
const outcome = market.outcomes[0]!.outcomeId;
const pickMarket = () => markets[Math.floor(Math.random() * markets.length)]!;
// LOAD_HYBRID_MARKETS=N: hybrid markets for the clob class (created when fewer are open).
const hybridCount = Number(env.LOAD_HYBRID_MARKETS ?? (mix.clob > 0 ? 4 : 0));
const hybrids: Market[] = hybridCount > 0 ? await hybridMarkets(client, hybridCount) : [];
const pickHybrid = () => hybrids[Math.floor(Math.random() * hybrids.length)]!;
// Shares a user holds per market (estimated from accepted buys; a buy of LOAD_TRADE_SATS at a
// price below ~0.9 gets more than SELL_SHARES), and when the last buy went in: a sell waits until
// the buy has had time to fill. Sells that still find nothing come back as 400 and are counted.
const SELL_SHARES = Number(env.LOAD_SELL_SHARES ?? 100);
const holdings = new Map<string, { shares: number; at: number }>();
const hold = (u: string, m: string) => holdings.get(`${u}|${m}`);
const addHolding = (u: string, m: string, shares: number) => {
  const h = hold(u, m) ?? { shares: 0, at: 0 };
  holdings.set(`${u}|${m}`, { shares: h.shares + shares, at: Date.now() });
};
const estShares = Math.floor(Number(tradeSats) * 0.9);
const heldPick = (pool: Market[]): { u: string; m: Market } | null => {
  for (let i = 0; i < 20; i++) {
    const u = pick();
    const m = pool[Math.floor(Math.random() * pool.length)]!;
    const h = hold(u, m.marketId);
    if (h && h.shares >= SELL_SHARES && Date.now() - h.at > 3_000) return { u, m };
  }
  return null;
};
console.log(`setup: ${users.length} users (${env.LOAD_REUSE_USERS === '1' ? 'reused' : `${allocateSats} sat each`}), ${markets.length} lmsr market(s), ${hybrids.length} hybrid market(s)`);

// ---------------------------------------------------------------- run
const samples: Record<Cls, number[]> = { read: [], trade: [], sell: [], clob: [], money: [] };
const statuses = new Map<string, number>();
let inFlight = 0;
let dropped = 0;
const pick = () => users[Math.floor(Math.random() * users.length)]!;

const ops: Record<Cls, () => Promise<unknown>> = {
  read: () => {
    const r = Math.random();
    if (r < 0.4) return client.users.get(pick());
    if (r < 0.7) return client.markets.prices(pickMarket().marketId);
    if (r < 0.9) return client.balance();
    const bm = pickMarket();
    return client.markets.orderbook(bm.marketId, bm.outcomes[0]!.outcomeId);
  },
  trade: async () => {
    // Buys build the holdings that sell and clob use: lmsr markets, and hybrid ones when clob runs.
    const tm = hybrids.length && Math.random() < 0.3 ? pickHybrid() : pickMarket();
    const u = pick();
    const r = await client.trades.create({ externalUserId: u, marketId: tm.marketId, outcomeId: tm.outcomes[0]!.outcomeId, side: 'buy', amountSats: tradeSats });
    addHolding(u, tm.marketId, estShares);
    return r;
  },
  sell: async () => {
    const h = heldPick(markets);
    if (!h) return ops.trade();
    addHolding(h.u, h.m.marketId, -SELL_SHARES);
    return client.trades.create({ externalUserId: h.u, marketId: h.m.marketId, outcomeId: h.m.outcomes[0]!.outcomeId, side: 'sell', shares: SELL_SHARES });
  },
  clob: async () => {
    // Resting bids at 0.30–0.34; sells of held shares at 0.30 cross the best bid and fill.
    const h = Math.random() < 0.5 ? heldPick(hybrids) : null;
    if (h) {
      addHolding(h.u, h.m.marketId, -SELL_SHARES);
      return client.orders.create({ externalUserId: h.u, marketId: h.m.marketId, outcomeId: h.m.outcomes[0]!.outcomeId, side: 'sell', type: 'limit', shares: SELL_SHARES, price: 0.3 });
    }
    const m = pickHybrid();
    const price = Number((0.3 + Math.floor(Math.random() * 5) / 100).toFixed(2));
    return client.orders.create({ externalUserId: pick(), marketId: m.marketId, outcomeId: m.outcomes[0]!.outcomeId, side: 'buy', type: 'limit', shares: SELL_SHARES, price });
  },
  money: () => (Math.random() < 0.5 ? client.users.allocate(pick(), { amountSats: '5' }) : client.users.takeBack(pick(), { amountSats: '5' })),
};

async function fire(cls: Cls): Promise<void> {
  if (inFlight >= concurrency) {
    dropped++;
    return;
  }
  inFlight++;
  const t0 = performance.now();
  let key = 'ok';
  try {
    await timing.run(cls, ops[cls]);
  } catch (err) {
    key = err instanceof PredyxApiError ? `${err.status}${err.code ? ` ${err.code}` : ''}` : `network ${(err as Error).message.slice(0, 60)}`;
  } finally {
    samples[cls].push(performance.now() - t0);
    statuses.set(`${cls} ${key}`, (statuses.get(`${cls} ${key}`) ?? 0) + 1);
    inFlight--;
  }
}

const started = Date.now();
const end = started + seconds * 1000;
const pending: Promise<void>[] = [];
let sent = 0;
while (Date.now() < end) {
  const due = Math.floor(((Date.now() - started) / 1000) * rps);
  while (sent < due) {
    pending.push(fire(chooseClass()));
    sent++;
  }
  await new Promise((r) => setTimeout(r, 5));
}
await Promise.all(pending);
const elapsed = (Date.now() - started) / 1000;

// ---------------------------------------------------------------- report
const result = {
  scenario,
  at: new Date().toISOString(),
  target: cfg.mode === 'live' ? cfg.baseUrl : 'test-mode',
  settings: { rps, seconds, users: userCount, concurrency, mix },
  achievedRps: Number((sent / elapsed).toFixed(1)),
  droppedAtClient: dropped,
  latencyMs: Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, summary(v)])),
  outcomes: Object.fromEntries([...statuses.entries()].sort()),
  // Per class, from onTiming: client = whole SDK call (with retries), bridgeAuth = bridge-auth's own
  // total (X-Bridge-Timing), service = the core service's total (Server-Timing), steps = p50/p95
  // of each service step and bridge-auth phase. Empty when the target sends no timing headers.
  timingMs: timing.summary(),
};
console.log(JSON.stringify(result, null, 2));
if (env.LOAD_OUT) {
  mkdirSync(dirname(env.LOAD_OUT), { recursive: true });
  writeFileSync(env.LOAD_OUT, JSON.stringify(result, null, 2));
}

// Give the users' balances back to the treasury (best effort). LOAD_KEEP_BALANCES=1 skips it, so
// buys still queued after the run are not starved of balance (they would measure the wrong path).
for (const id of env.LOAD_KEEP_BALANCES === '1' ? [] : users) {
  try {
    const u = await client.users.get(id);
    if (BigInt(String(u.availableSats)) > 0n) await client.users.takeBack(id, { amountSats: String(u.availableSats) });
  } catch {
    /* left for the next reconciliation look */
  }
}

/** Collects onTiming per load class (AsyncLocalStorage carries the class into the callback). */
function createTimingRecorder() {
  interface TimingInfo {
    totalMs: number;
    attempts: number;
    serverTiming?: Record<string, number>;
    bridgeTiming?: Record<string, number>;
  }
  type Bucket = { client: number[]; bridgeAuth: number[]; service: number[]; retried: number; steps: Map<string, number[]> };
  const als = new AsyncLocalStorage<Cls>();
  const buckets = new Map<Cls, Bucket>();
  const push = (m: Map<string, number[]>, k: string, v: number) => (m.get(k) ?? m.set(k, []).get(k)!).push(v);
  const onTiming = (t: TimingInfo) => {
    const cls = als.getStore();
    if (!cls) return; // setup and clean-up calls are not measured
    let b = buckets.get(cls);
    if (!b) buckets.set(cls, (b = { client: [], bridgeAuth: [], service: [], retried: 0, steps: new Map() }));
    b.client.push(t.totalMs);
    if (t.attempts > 1) b.retried++;
    if (t.bridgeTiming?.total !== undefined) b.bridgeAuth.push(t.bridgeTiming.total);
    if (t.serverTiming?.total !== undefined) b.service.push(t.serverTiming.total);
    for (const [k, v] of Object.entries(t.serverTiming ?? {})) if (k !== 'total') push(b.steps, `service.${k}`, v);
    for (const [k, v] of Object.entries(t.bridgeTiming ?? {})) if (k !== 'total') push(b.steps, `bridgeAuth.${k}`, v);
  };
  const pq = (v: number[]) => {
    const s = summary(v);
    return s.n ? { n: s.n, p50: s.p50, p95: s.p95 } : { n: 0 };
  };
  return {
    run: <T>(cls: Cls, fn: () => Promise<T>) => als.run(cls, fn),
    /** Adds onTiming; typed loosely so this also builds against an SDK without the option. */
    withOptions: <O extends object>(o: O): O => ({ ...o, onTiming }) as O,
    summary: () =>
      Object.fromEntries(
        [...buckets.entries()].map(([cls, b]) => [
          cls,
          {
            client: pq(b.client),
            bridgeAuth: pq(b.bridgeAuth),
            service: pq(b.service),
            retried: b.retried,
            steps: Object.fromEntries([...b.steps.entries()].sort().map(([k, v]) => [k, pq(v)])),
          },
        ]),
      ),
  };
}

function chooseClass(): Cls {
  let r = Math.random() * CLASSES.reduce((a, c) => a + mix[c], 0);
  for (const c of CLASSES) {
    if ((r -= mix[c]) < 0) return c;
  }
  return 'read';
}

function parseMix(s: string): Record<Cls, number> {
  const out: Record<Cls, number> = { read: 0, trade: 0, sell: 0, clob: 0, money: 0 };
  for (const part of s.split(',')) {
    const [k, v] = part.split(':');
    if ((CLASSES as readonly string[]).includes(k!)) out[k as Cls] = Number(v);
  }
  return out;
}

function summary(v: number[]) {
  if (!v.length) return { n: 0 };
  const s = [...v].sort((a, b) => a - b);
  const q = (p: number) => Number(s[Math.min(s.length - 1, Math.floor(p * s.length))]!.toFixed(1));
  return { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: Number(s[s.length - 1]!.toFixed(1)) };
}

/** Up to n open lmsr markets of the partner (created earlier), newest first. */
async function openMarkets(c: PredyxClient, n: number): Promise<Market[]> {
  const out: Market[] = [];
  for (let page = 0, cursor: string | undefined; page < 20 && out.length < n; page++) {
    const r = (await c.markets.list({ status: 'open', limit: 100, ...(cursor ? { cursor } : {}) })) as unknown as { markets: Market[]; nextCursor?: string | null };
    for (const m of r.markets) {
      const pricing = (m as { pricing?: string }).pricing ?? 'lmsr';
      if (out.length < n && m.status === 'open' && pricing === 'lmsr' && m.outcomes.length >= 2) out.push(m);
    }
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  if (!out.length) throw new Error('LOAD_MARKETS: no open lmsr market');
  return out;
}

/** n open hybrid markets of the partner; creates the missing ones. */
async function hybridMarkets(c: PredyxClient, n: number): Promise<Market[]> {
  const out: Market[] = [];
  for (let page = 0, cursor: string | undefined; page < 20 && out.length < n; page++) {
    const r = (await c.markets.list({ status: 'open', limit: 100, ...(cursor ? { cursor } : {}) })) as unknown as { markets: Market[]; nextCursor?: string | null };
    for (const m of r.markets) if (out.length < n && m.status === 'open' && (m as { pricing?: string }).pricing === 'hybrid' && m.outcomes.length >= 2) out.push(m);
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  while (out.length < n) {
    const m = await c.markets.create({ title: `Load hybrid [${runId}-${out.length}]`, type: 'binary', pricing: 'hybrid', outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: new Date(Date.now() + 7 * 86_400_000).toISOString(), liquiditySats: '100000' });
    for (let i = 0; i < 60; i++) {
      const got = await c.markets.get(m.marketId);
      if (got.status === 'open') { out.push(got); break; }
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return out;
}

async function setupMarket(c: PredyxClient): Promise<Market> {
  if (env.LOAD_MARKET_ID) return c.markets.get(env.LOAD_MARKET_ID);
  const m = await c.markets.create({
    title: `Load test market [${runId}]`,
    type: 'binary',
    outcomes: [{ title: 'Yes' }, { title: 'No' }],
    endTime: new Date(Date.now() + 86_400_000).toISOString(),
    ...(cfg.mode === 'live' ? { liquiditySats: env.LOAD_MARKET_LIQUIDITY_SATS ?? '100000' } : {}),
  });
  for (let i = 0; i < 60 && cfg.mode === 'live'; i++) {
    const got = await c.markets.get(m.marketId);
    if (got.status === 'open') return got;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return m;
}
