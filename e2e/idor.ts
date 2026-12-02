import { PredyxApiError, PredyxClient, type Market } from '@predyxcom/partner-sdk';
import { checkRequest, PARTNER_REQUEST_OPERATIONS, type RequestSchema } from '@predyxcom/partner-sdk/contract';
import { check, type Ctx, type Scenario } from './runner.ts';

/**
 * SEC-IDOR: every route of the API document that takes an id is called by a second partner with
 * the first partner's ids (path, query and body). Each must answer 404, exactly as for an id that
 * does not exist, and nothing of the first partner may change. The route list comes from the
 * OpenAPI document (`@predyxcom/partner-sdk/contract`), so a new route with an id is covered without
 * touching this file; a route whose id kind is unknown here fails the scenario instead of being
 * skipped.
 */

/** Path and query parameters, and body fields, that name another partner's resource. */
const ID_KINDS: Record<string, 'user' | 'market' | 'clobMarket' | 'order' | 'deposit' | 'withdrawal' | 'outcome'> = {
  externalUserId: 'user',
  marketId: 'market',
  orderId: 'order',
  depositId: 'deposit',
  withdrawalId: 'withdrawal',
  outcomeId: 'outcome',
  winningOutcomeId: 'outcome',
};

/**
 * Routes that take an id but are not ownership checks: external user ids are per partner, so the
 * second partner creating `X` creates its own user `X` (the snapshot proves the first one is untouched).
 */
const NOT_OWNERSHIP = new Set(['POST /v1/users']);
/** Optional fields filled so a request also passes the business checks and reaches the ownership check. */
const HELPFUL = ['amountSats', 'price'];

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A valid value for a schema (so the request passes validation and reaches the ownership check). */
function sample(schema: RequestSchema | undefined, name: string, ids: Record<string, string>): unknown {
  const kind = ID_KINDS[name];
  if (kind) return ids[kind];
  if (!schema) return 'x';
  if (schema.enum?.length) return schema.enum[0];
  const types = schema.type === undefined ? [] : Array.isArray(schema.type) ? schema.type : [schema.type];
  if (name === 'amountSats') return '100';
  if (name === 'shares') return 100;
  if (name === 'price' || name === 'stopPrice') return 0.4;
  if (types.includes('object') || schema.properties) {
    const out: Record<string, unknown> = {};
    for (const r of schema.required ?? []) out[r] = sample(schema.properties?.[r], r, ids);
    for (const h of HELPFUL) if (schema.properties?.[h] && !(h in out)) out[h] = sample(schema.properties[h], h, ids);
    if (schema.minProperties && Object.keys(out).length < schema.minProperties) {
      const first = Object.keys(schema.properties ?? {}).find((k) => !(k in out));
      if (first) out[first] = sample(schema.properties![first], first, ids);
    }
    return out;
  }
  if (types.includes('array')) return [];
  if (types.includes('integer')) return Math.max(1, schema.minimum ?? 1);
  if (types.includes('number')) return 0.4;
  if (types.includes('boolean')) return false;
  if (schema.format === 'date-time') return new Date(Date.now() + 86_400_000).toISOString();
  if (schema.format === 'uuid') return ids.market;
  return 'Changed by another partner';
}

export const idorScenario: Scenario = {
  id: 'SEC-IDOR',
  title: "Another partner gets 404 on every route that takes this partner's ids, and changes nothing",
  levels: ['full'],
  needs: ['E2E_OTHER_KEY_ID', 'E2E_OTHER_PRIVATE_KEY'],
  async run(c: Ctx) {
    const a = c.client;
    const b = new PredyxClient({ keyId: c.env.E2E_OTHER_KEY_ID!, privateKey: c.env.E2E_OTHER_PRIVATE_KEY!.replace(/\\n/g, '\n'), baseUrl: c.cfg.baseUrl, retries: 0 });

    // --- the first partner's resources
    const userA = `${c.runId}-idor-a`;
    await a.users.create({ externalUserId: userA });
    await a.users.allocate(userA, { amountSats: '2000' });
    const open = async (m: Market) => {
      for (let i = 0; i < 60; i++) {
        const got = await a.markets.get(m.marketId);
        if (got.status === 'open' && got.outcomes.length >= 2) return got;
        await pause(1000);
      }
      throw new Error('market did not open');
    };
    const end = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const market = await open(await a.markets.create({ title: `IDOR lmsr [${c.runId}]`, type: 'binary', outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: end, liquiditySats: '10000' } as never));
    const clob = await open(await a.markets.create({ title: `IDOR clob [${c.runId}]`, type: 'binary', pricing: 'clob', outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: end } as never));
    const placed = (await a.orders.create({ externalUserId: userA, marketId: clob.marketId, outcomeId: clob.outcomes[0]!.outcomeId, side: 'buy', type: 'limit', shares: 100, price: 0.05 })) as { order?: { orderId?: string }; orderId?: string };
    const orderId = placed.order?.orderId ?? placed.orderId;
    check(orderId, 'the limit order has an id');
    const deposit = (await a.deposits.create({ amountSats: 1000 })) as { depositId: string };
    const withdrawals = (await a.withdrawals.list({ limit: 1 })) as { withdrawals?: Array<{ withdrawalId: string }> };
    const ids: Record<string, string> = {
      user: userA,
      market: market.marketId,
      clobMarket: clob.marketId,
      order: orderId!,
      deposit: deposit.depositId,
      // a withdrawal exists only if one was requested in the panel; a random id still checks the 404 path
      withdrawal: withdrawals.withdrawals?.[0]?.withdrawalId ?? '00000000-0000-4000-8000-000000000000',
      outcome: market.outcomes[0]!.outcomeId,
    };
    // the second partner's own user, for body fields that name a user next to a foreign market
    const userB = `${c.runId}-idor-b`;
    await b.users.create({ externalUserId: userB });

    const snapshot = async () =>
      JSON.stringify({
        treasury: (await a.balance()).availableSats,
        user: (await a.users.get(userA)) as unknown,
        market: await a.markets.get(market.marketId),
        clob: (await a.markets.get(clob.marketId)).status,
        orders: (await a.users.orders(userA, clob.marketId)) as unknown,
      }).replace(/"(lastActiveAt|updatedAt|volumeSats|traderCount|prices?|probability)":[^,}]*/g, '');
    const before = await snapshot();

    // --- every operation that takes an id
    const failures: string[] = [];
    let tried = 0;
    for (const op of PARTNER_REQUEST_OPERATIONS) {
      const pathNames = Object.keys(op.pathParams);
      const queryNames = Object.keys(op.query).filter((q) => ID_KINDS[q]);
      const bodyNames = Object.keys(op.body?.properties ?? {}).filter((f) => ID_KINDS[f] && (op.body?.required ?? []).includes(f));
      if (!pathNames.length && !queryNames.length && !bodyNames.length) continue;
      if (NOT_OWNERSHIP.has(`${op.method} ${op.path}`)) continue;
      const unknown = pathNames.filter((p) => !ID_KINDS[p]);
      if (unknown.length) {
        failures.push(`${op.method} ${op.path}: id kind of ${unknown.join(', ')} unknown to this scenario`);
        continue;
      }
      // orders, order book and order-scoped routes live on the clob market
      const usesClob = /orderbook|orders/.test(op.path) || op.query.outcomeId !== undefined;
      const local: Record<string, string> = { ...ids, ...(usesClob ? { market: ids.clobMarket, outcome: clob.outcomes[0]!.outcomeId } : {}) };
      // a body that names a market: pair the foreign market with B's own user (and A's user too)
      const variants: Array<{ label: string; body?: unknown }> = [];
      if (op.body) {
        const base = sample(op.body, '', local) as Record<string, unknown>;
        variants.push({ label: 'foreign ids', body: base });
        if ('externalUserId' in base && 'marketId' in base) variants.push({ label: 'own user, foreign market', body: { ...base, externalUserId: userB } });
      } else variants.push({ label: 'foreign ids' });
      for (const v of variants) {
        let path = op.path.replace(/\{([^}]+)\}/g, (_m, n: string) => encodeURIComponent(local[ID_KINDS[n]!]!));
        const query = queryNames.map((q) => `${q}=${encodeURIComponent(local[ID_KINDS[q]!]!)}`);
        const required = Object.entries(op.query).filter(([n, s]) => s.required && !queryNames.includes(n));
        for (const [n, s] of required) query.push(`${n}=${encodeURIComponent(String(sample(s.schema, n, local)))}`);
        if (query.length) path += `?${query.join('&')}`;
        const precheck = checkRequest(op.method, path, v.body);
        if (precheck === 'unknown_route' || precheck.length) {
          failures.push(`${op.method} ${path} (${v.label}): the scenario built an invalid request ${JSON.stringify(precheck)}`);
          continue;
        }
        tried++;
        const write = op.method !== 'GET';
        let status: number | string;
        try {
          await b.request(op.method, path, { body: v.body, idempotent: write });
          status = 'success';
        } catch (err) {
          status = err instanceof PredyxApiError ? err.status : `error ${(err as Error).message}`;
        }
        if (status !== 404) failures.push(`${op.method} ${path} (${v.label}): expected 404, got ${status}`);
        // the bridge write limit is 2/s (burst 10)
        await pause(write ? 600 : 50);
      }
    }
    c.log(`${tried} cross-partner calls`);
    check(tried >= 20, `only ${tried} routes with ids found in the API document`);

    const after = await snapshot();
    if (before !== after) failures.push(`the first partner's state changed: before ${before} after ${after}`);
    check(failures.length === 0, `${failures.length} problem(s):\n    ${failures.join('\n    ')}`);
  },
};
