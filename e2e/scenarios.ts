import { generateKeyPair, PredyxClient, signRequest, toPrivateKey, type Market } from '@predyx/partner-sdk';
import { check, eq, rejects, type Ctx, type Scenario } from './runner.ts';
import { idorScenario } from './idor.ts';

/**
 * The e2e suite (partner test plan §5). Ids match the plan. Each scenario names the levels it is
 * meaningful on; amounts are small and every run uses its own users and markets (`runId`), so
 * it can run again and again against the same test environment.
 */

const big = (v: unknown): bigint => BigInt(String(v ?? 0));
const sats = (env: NodeJS.ProcessEnv, name: string, fallback: number) => big(env[name]?.trim() || fallback);
const user = (c: Ctx, name: string) => `${c.runId}-${name}`;

async function waitFor<T>(what: string, fn: () => Promise<T | null | undefined | false>, timeoutMs = 60_000, everyMs = 1_000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, everyMs));
  }
}

async function newMarket(c: Ctx, title: string, pricing?: 'lmsr' | 'clob'): Promise<Market> {
  const liquidity = sats(c.env, 'E2E_MARKET_LIQUIDITY_SATS', 10_000);
  const m = await c.client.markets.create({
    title: `${title} [${c.runId}]`,
    description: 'Created by the partner-demo e2e suite.',
    type: 'binary',
    outcomes: [{ title: 'Yes' }, { title: 'No' }],
    endTime: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    // A pure order book has no curve to fund (the API refuses liquiditySats on clob).
    ...(c.level === 'full' && pricing !== 'clob' ? { liquiditySats: liquidity.toString() } : {}),
    ...(pricing ? { pricing } : {}),
  } as Parameters<typeof c.client.markets.create>[0]);
  if (c.level !== 'full') return m;
  // Funding and on-chain-of-record setup are asynchronous: wait until the market trades.
  return waitFor('the market to open', async () => {
    const got = await c.client.markets.get(m.marketId);
    return got.status === 'open' && got.outcomes.length >= 2 ? got : null;
  });
}

/** A sub-user with `amount` sats from the treasury. */
async function fundedUser(c: Ctx, name: string, amount: bigint): Promise<string> {
  const id = user(c, name);
  await c.client.users.create({ externalUserId: id });
  await c.client.users.allocate(id, { amountSats: amount.toString() });
  return id;
}

export const scenarios: Scenario[] = [
  {
    id: 'E2E-00',
    readOnly: true,
    title: 'Treasury balance is readable and consistent',
    levels: ['test', 'stub', 'full'],
    async run(c) {
      const b = await c.client.balance();
      for (const k of ['availableSats', 'allocatedAvailableSats', 'marketsSats', 'totalSats'] as const) check(/^\d+$/.test(String(b[k])), `${k} is a whole number of sats`);
      c.log(`treasury available ${b.availableSats}, total ${b.totalSats}`);
    },
  },
  {
    id: 'E2E-03',
    title: 'Create a user; creating it again returns the same user',
    levels: ['test', 'full'],
    async run(c) {
      const id = user(c, 'u03');
      const first = await c.client.users.create({ externalUserId: id, displayName: 'E2E user' });
      eq(first.created, true, 'first create');
      const again = await c.client.users.create({ externalUserId: id });
      eq(again.created, false, 'second create');
      eq((await c.client.users.get(id)).externalUserId, id, 'get by externalUserId');
      // Case-sensitive and exact: a different spelling is a different user (design §13.10).
      await rejects(() => c.client.users.get(id.toUpperCase()), 404);
    },
  },
  {
    id: 'E2E-03c',
    title: 'Create users in bulk: one row per user; sending the same batch again creates nothing',
    levels: ['test', 'full'],
    async run(c) {
      const ids = [user(c, 'bulk-a'), user(c, 'bulk-b'), user(c, 'bulk-c')];
      await c.client.users.create({ externalUserId: ids[0]! });
      const first = await c.client.users.createMany(ids.map((externalUserId) => ({ externalUserId })));
      eq(first.created, 2, 'new users');
      eq(first.failed, 0, 'refused users');
      check(first.users.map((u) => u.externalUserId).join() === ids.join(), 'rows in the order sent');
      const again = await c.client.users.createMany(ids.map((externalUserId) => ({ externalUserId })));
      eq(again.created, 0, 'new users on the second send');
      await rejects(() => c.client.users.createMany([{ externalUserId: ids[1]! }, { externalUserId: ids[1]! }]), 400);
    },
  },
  {
    id: 'E2E-03b',
    title: 'User create and read go through the bridge (stub core)',
    levels: ['stub'],
    async run(c) {
      const r = await c.client.users.create({ externalUserId: user(c, 'stub') });
      eq(r.externalUserId, user(c, 'stub'), 'echoed externalUserId');
      check((await c.client.users.list()).users.length > 0, 'list returns users');
    },
  },
  {
    id: 'E2E-04',
    title: 'Allocate, buy, sell, take back: balances add up',
    levels: ['test', 'full'],
    async run(c) {
      const amount = sats(c.env, 'E2E_ALLOCATE_SATS', 2_000);
      const before = await c.client.balance();
      const id = await fundedUser(c, 'u04', amount);
      eq(big((await c.client.users.get(id)).availableSats), amount, 'user balance after allocate');
      const m = await newMarket(c, 'E2E-04 trade');
      const outcome = m.outcomes[0]!.outcomeId;
      await c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: outcome, side: 'buy', amountSats: (amount / 2n).toString() });
      // The placement answer is "queued"; the fill (and the balance change) follows.
      const afterBuy = await waitFor('the buy fill', async () => {
        const v = big((await c.client.users.get(id)).availableSats);
        return v < amount ? v : null;
      }, 30_000);
      const positions = (await c.client.users.positions(id, { status: 'open' })) as { positions?: Array<{ marketId: string; shares: number | string }> };
      const held = Number(positions.positions?.find((p) => p.marketId === m.marketId)?.shares ?? 0);
      check(held > 0, 'the user holds shares');
      await c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: outcome, side: 'sell', shares: held });
      const afterSell = await waitFor('the sell fill', async () => {
        const v = big((await c.client.users.get(id)).availableSats);
        return v > afterBuy ? v : null;
      }, 30_000);
      await c.client.users.takeBack(id, { amountSats: afterSell.toString() });
      eq(big((await c.client.users.get(id)).availableSats), 0n, 'user balance after taking everything back');
      const after = await c.client.balance();
      c.log(`treasury ${before.availableSats} -> ${after.availableSats}; market liquidity and fees explain the difference`);
    },
  },
  {
    id: 'E2E-04b',
    title: 'Allocate through the bridge with an Idempotency-Key (stub core)',
    levels: ['stub'],
    async run(c) {
      const r = (await c.client.users.allocate(user(c, 'stub'), { amountSats: '1000' })) as { amountSats?: string };
      eq(r.amountSats, '1000', 'echoed amount');
    },
  },
  {
    id: 'E2E-05',
    title: 'Limit order: place, see it, cancel it',
    levels: ['full'],
    async run(c) {
      const id = await fundedUser(c, 'u05', sats(c.env, 'E2E_ALLOCATE_SATS', 2_000));
      // Limit and stop orders need an order book: a pure clob market (lmsr refuses them with 400;
      // hybrid is legacy and not tested).
      const m = await newMarket(c, 'E2E-05 limit', c.level === 'full' ? 'clob' : undefined);
      const placed = (await c.client.orders.create({ externalUserId: id, marketId: m.marketId, outcomeId: m.outcomes[0]!.outcomeId, side: 'buy', type: 'limit', shares: 100, price: 0.05 })) as { orderId?: string; order?: { orderId?: string } };
      const orderId = placed.orderId ?? placed.order?.orderId;
      check(orderId, 'order id returned');
      // Placement is queued; the order is listed once the worker has booked it.
      await waitFor('the order to be listed', async () => JSON.stringify(await c.client.users.orders(id, m.marketId)).includes(orderId!), 15_000, 300);
      await c.client.orders.cancel(orderId!, id);
      const locked = big((await c.client.users.get(id)).lockedSats);
      eq(locked, 0n, 'nothing stays locked after cancel');
    },
  },
  {
    id: 'E2E-06',
    title: 'Market lifecycle: update, pause, resume, resolve, winner paid',
    levels: ['full'],
    async run(c) {
      const id = await fundedUser(c, 'u06', sats(c.env, 'E2E_ALLOCATE_SATS', 2_000));
      const m = await newMarket(c, 'E2E-06 lifecycle');
      const updated = await c.client.markets.update(m.marketId, { description: 'Updated by e2e' });
      eq(updated.description, 'Updated by e2e', 'description after update');
      await c.client.markets.pause(m.marketId);
      await rejects(() => c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: m.outcomes[0]!.outcomeId, side: 'buy', amountSats: '100' }), 400);
      await c.client.markets.resume(m.marketId);
      const yes = m.outcomes[0]!.outcomeId;
      await c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: yes, side: 'buy', amountSats: '500' });
      const allocated = sats(c.env, 'E2E_ALLOCATE_SATS', 2_000);
      const beforeResolve = await waitFor('the buy fill', async () => {
        const v = big((await c.client.users.get(id)).availableSats);
        return v < allocated ? v : null;
      }, 30_000);
      await c.client.markets.resolve(m.marketId, yes);
      await waitFor('the winner payout', async () => big((await c.client.users.get(id)).availableSats) > beforeResolve, 120_000, 2_000);
      eq((await c.client.markets.get(m.marketId)).winningOutcomeId, yes, 'winning outcome');
      // A buy on the resolved market is refused, not accepted and dropped.
      await rejects(() => c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: yes, side: 'buy', amountSats: '100' }), 409, 'MARKET_RESOLVED');
    },
  },
  {
    id: 'E2E-06b',
    title: 'Void a market: stakes come back',
    levels: ['full'],
    async run(c) {
      const amount = sats(c.env, 'E2E_ALLOCATE_SATS', 2_000);
      const id = await fundedUser(c, 'u06b', amount);
      const m = await newMarket(c, 'E2E-06b void');
      await c.client.trades.create({ externalUserId: id, marketId: m.marketId, outcomeId: m.outcomes[1]!.outcomeId, side: 'buy', amountSats: '500' });
      // Void after the fill: a void right behind a queued buy is a known open issue (02-yol-haritasi).
      await waitFor('the buy fill', async () => big((await c.client.users.get(id)).availableSats) < amount, 30_000);
      await new Promise((r) => setTimeout(r, 1500));
      await c.client.markets.void(m.marketId);
      await waitFor('the refund', async () => big((await c.client.users.get(id)).availableSats) >= amount - 50n, 120_000, 2_000);
    },
  },
  {
    id: 'E2E-08',
    title: 'Every balance move is an event; the feed reads on from a cursor without gaps',
    levels: ['test', 'full'],
    async run(c) {
      let cursor = '0';
      for await (const e of c.client.events.iterate({ after: '0' })) cursor = e.cursor;
      const id = await fundedUser(c, 'u08', 1_000n);
      const seen = await waitFor('the allocation event', async () => {
        const page = await c.client.events.list({ after: cursor, limit: 100 });
        return page.events.find((e) => e.type === 'balance.allocated' && JSON.stringify(e.data).includes(id)) ?? null;
      }, 30_000);
      check(big(seen.cursor) > big(cursor), 'new event has a later cursor');
      const page = await c.client.events.list({ after: cursor, limit: 100 });
      const cursors = page.events.map((e) => big(e.cursor));
      check(cursors.every((v, i) => i === 0 || v > cursors[i - 1]!), 'cursors increase');
    },
  },
  {
    id: 'E2E-09',
    readOnly: true,
    title: 'Webhook settings and delivery log are readable',
    levels: ['test', 'full'],
    async run(c) {
      const w = await c.client.webhook.get();
      check(typeof w.enabled === 'boolean', 'webhook.enabled is a boolean');
      if (c.level === 'full') await c.client.webhook.deliveries({ limit: 5 });
    },
  },
  {
    id: 'E2E-10',
    title: 'Idempotency-Key: same request twice is one operation; reused for another body is refused',
    levels: ['test', 'full'],
    async run(c) {
      const id = user(c, 'u10');
      await c.client.users.create({ externalUserId: id });
      const key = `${c.runId}-idem`;
      const before = await c.client.balance();
      const a = (await c.client.users.allocate(id, { amountSats: '700' }, { idempotencyKey: key })) as { transactionId?: string };
      const b = (await c.client.users.allocate(id, { amountSats: '700' }, { idempotencyKey: key })) as { transactionId?: string; idempotentReplay?: boolean };
      eq(b.transactionId, a.transactionId, 'same transaction on replay');
      eq(big((await c.client.users.get(id)).availableSats), 700n, 'allocated once');
      await rejects(() => c.client.users.allocate(id, { amountSats: '800' }, { idempotencyKey: key }), 409);
      c.log(`treasury before ${before.availableSats}`);
      await c.client.users.takeBack(id, { amountSats: '700' });
    },
  },
  {
    id: 'E2E-11',
    readOnly: true,
    title: 'Partner reconciliation reports no drift',
    levels: ['full'],
    async run(c) {
      const r = (await c.client.reconciliation()) as { ok?: boolean } | null;
      if (r === null) return c.log('no reconciliation run yet');
      eq(r.ok, true, 'last closed-loop check');
    },
  },
  {
    id: 'SEC-01',
    readOnly: true,
    title: 'A request signed by another key pair is refused',
    levels: ['stub', 'full'],
    async run(c) {
      const forged = new PredyxClient({ keyId: c.cfg.keyId, privateKey: generateKeyPair().privateKeyPem, baseUrl: c.cfg.baseUrl, retries: 0 });
      await rejects(() => forged.balance(), 401);
    },
  },
  {
    id: 'SEC-02',
    title: 'Replaying a signed request is refused; so is a changed body or an old timestamp',
    levels: ['stub', 'full'],
    async run(c) {
      const key = toPrivateKey(c.cfg.privateKeyPem);
      const send = (headers: Record<string, string>, body?: string, method = 'GET', path = '/v1/balance') =>
        fetch(`${c.cfg.baseUrl}${path}`, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body });
      const h = signRequest({ keyId: c.cfg.keyId, privateKey: key, method: 'GET', pathAndQuery: '/v1/balance' });
      eq((await send(h)).status, 200, 'first use');
      eq((await send(h)).status, 401, 'replay');
      const old = signRequest({ keyId: c.cfg.keyId, privateKey: key, method: 'GET', pathAndQuery: '/v1/balance', nowSeconds: Math.floor(Date.now() / 1000) - 600 });
      eq((await send(old)).status, 401, 'ten minutes old');
      const body = JSON.stringify({ externalUserId: user(c, 'sec02') });
      const signed = signRequest({ keyId: c.cfg.keyId, privateKey: key, method: 'POST', pathAndQuery: '/v1/users', body, idempotencyKey: `${c.runId}-sec02` });
      const changed = await send(signed, body.replace('sec02', 'sec02x'), 'POST', '/v1/users');
      check(changed.status === 401 || changed.status === 400, `changed body refused (got ${changed.status})`);
    },
  },
  {
    id: 'SEC-03',
    title: "Another partner's users and markets are not visible",
    levels: ['full'],
    needs: ['E2E_OTHER_KEY_ID', 'E2E_OTHER_PRIVATE_KEY'],
    async run(c) {
      const other = new PredyxClient({ keyId: c.env.E2E_OTHER_KEY_ID!, privateKey: c.env.E2E_OTHER_PRIVATE_KEY!.replace(/\\n/g, '\n'), baseUrl: c.cfg.baseUrl, retries: 0 });
      const id = user(c, 'sec03');
      await c.client.users.create({ externalUserId: id });
      await rejects(() => other.users.get(id), 404);
      const m = await newMarket(c, 'SEC-03 private');
      await rejects(() => other.markets.get(m.marketId), 404);
    },
  },
  {
    id: 'SEC-04',
    readOnly: true,
    title: 'Routes that are not in the bridge list do not exist',
    levels: ['stub', 'full'],
    async run(c) {
      for (const path of ['/api/partners/balance', '/internal/bridge/keys/x', '/v1/../api/payments/partners/balance', '/v1/admin']) {
        const res = await fetch(`${c.cfg.baseUrl}${path}`);
        check(res.status === 404 || res.status === 400, `${path} answered ${res.status}`);
      }
    },
  },
  {
    id: 'SEC-08',
    readOnly: true,
    title: 'Withdrawals cannot be requested through the API (panel only, with 2FA)',
    levels: ['stub', 'full'],
    async run(c) {
      await rejects(() => c.client.request('POST', '/v1/withdrawals', { body: { amountSats: '1000', bolt11: 'lnbc1' }, idempotent: true }), 404);
    },
  },
  idorScenario,
];
