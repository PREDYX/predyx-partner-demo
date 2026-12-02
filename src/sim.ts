import { createHash, randomUUID } from 'node:crypto';
import { createTestBridge } from '@predyxcom/partner-sdk';

/**
 * Test mode market simulator. The SDK's in-memory test bridge (`createTestBridge`) keeps the
 * treasury, users, allocations, the event feed and the webhook settings, but trades at a fixed
 * price and has no order book, limit orders or market lifecycle. This wraps its `fetch` and adds
 * those, so the demo can be clicked through like a real product without any Predyx service:
 *
 *   - prices move with trades (each buy pushes its outcome up, each sell down);
 *   - a price history for the chart, starting when the market is created;
 *   - limit and stop orders that rest, lock funds, fill, expire and can be cancelled;
 *   - pause, resume, update, resolve (winning shares pay 1 sat each) and void (cost refunded);
 *   - per-user transactions, positions with cost basis, deposits (never settle), reconciliation;
 *   - optional simulated other traders (`activity`), so prices and volume move on their own.
 *
 * User balances stay in the test bridge: a buy takes sats back from the user, a sale or refund
 * allocates them (through the test bridge's own routes); those internal moves are kept out of the
 * event feed, which shows trade, payout and market events instead.
 *
 * Demo only; nothing here is how Predyx prices markets.
 */

type Json = Record<string, any>;
type Side = 'buy' | 'sell';

interface SimOrder {
  orderId: string;
  userId: string;
  marketId: string;
  outcomeId: string;
  side: Side;
  type: 'limit' | 'stop';
  stopType: 'limit' | 'market' | null;
  shares: number;
  price: number | null;
  stopPrice: number | null;
  timeInForce: string;
  expiresAt: string | null;
  status: 'open' | 'pending' | 'filled' | 'cancelled' | 'rejected' | 'expired';
  filledShares: number;
  averagePrice: number | null;
  lockedSats: bigint;
  lockedShares: number;
  createdAt: string;
  rejection: { code: string; message: string } | null;
}

interface Holding {
  shares: number;
  costSats: bigint;
  boughtSats: bigint;
  soldSats: bigint;
  lastTradeAt: string;
}

interface MarketState {
  raw: Json;
  prices: Map<string, number>;
  noIds: Map<string, string> | null;
  history: Array<{ outcomeId: string; time: number; price: number }>;
  trades: Json[];
  volume: bigint;
  traders: Set<string>;
  liquidity: number;
  paused: boolean;
  voided: boolean;
  resolved: string | null;
  updatedAt: string;
  /** Sats users put in (buys) minus what they took out (sales, payouts, refunds). */
  pool: bigint;
}

interface LedgerRow {
  transactionId: string;
  type: string;
  amountSats: string;
  marketId: string | null;
  outcomeId: string | null;
  orderId: string | null;
  createdAt: string;
}

export interface MarketSimOptions {
  treasurySats?: bigint;
  /** Simulated other traders per tick (0..1 chance per market). Default 0 (off). */
  activity?: number;
  /** Public stream events (what Predyx sends on its price stream): price, trade, book. */
  emit?: (event: 'price' | 'trade' | 'book', payload: Json) => void;
  /** Every new partner event, as the partner event stream would deliver it. */
  onEvent?: (event: { eventId: string; cursor: string; type: string; occurredAt: string; data: Json }) => void;
}

/** A winning share pays 1 sat (as in the UI kit, design §20). */
const SATS_PER_SHARE = 1;
const MAX_MOVE = 500_000n; // the test bridge's default per-request limit
const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const ceilSats = (n: number) => BigInt(Math.ceil(n - 1e-9));
const floorSats = (n: number) => BigInt(Math.floor(n + 1e-9));
const now = () => new Date().toISOString();
const isOpenOrder = (o: SimOrder) => o.status === 'open' || o.status === 'pending';

export function createMarketSim(o: MarketSimOptions = {}) {
  const bridge = createTestBridge({ treasurySats: o.treasurySats ?? 5_000_000n });
  const inner = bridge.fetch;
  const markets = new Map<string, MarketState>();
  const holdings = new Map<string, Map<string, Holding>>(); // user -> "market|outcome"
  const orders = new Map<string, SimOrder>();
  const ledger = new Map<string, LedgerRow[]>();
  const deposits = new Map<string, Json>();
  let bookSeq = 1;
  const bookChanged = (marketId: string, outcomeId: string) => {
    bookSeq++;
    o.emit?.('book', { marketId, outcomeId, sequence: bookSeq });
  };

  // ------------------------------------------------------------------ event feed (merged)

  const log: Array<{ eventId: string; cursor: string; type: string; occurredAt: string; data: Json }> = [];
  let innerSeen = 0;
  const push = (type: string, data: Json, occurredAt = now()) => {
    const e = { eventId: `evt_${randomUUID().replace(/-/g, '').slice(0, 24)}`, cursor: String(log.length + 1), type, occurredAt, data };
    log.push(e);
    o.onEvent?.(e);
  };
  /** A public, stable pseudonym for a trader (the public stream never shows user ids). */
  const pseudonym = (id: string) => `pu_${createHash('sha256').update(id).digest('hex').slice(0, 8)}`;
  /** Copies new test bridge events into the feed; `hide` drops them (internal balance moves). */
  const syncInner = (hide: boolean) => {
    const all = bridge.events();
    for (const e of all.slice(innerSeen)) if (!hide) push(e.type, e.data, e.occurredAt);
    innerSeen = all.length;
  };

  // ------------------------------------------------------------------ inner bridge helpers

  const call = async (method: string, path: string, body?: unknown) => {
    const r = await inner(`https://bridge.test${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'idempotency-key': randomUUID() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: (await r.json()) as Json };
  };
  const err = (status: number, code: string, message: string) => ({ status, body: { statusCode: status, code, message } });

  /** Moves sats between treasury and user (in chunks the test bridge accepts), out of the feed. */
  const move = async (userId: string, sats: bigint, dir: 'credit' | 'debit'): Promise<{ status: number; body: Json } | null> => {
    syncInner(false);
    try {
      let left = sats;
      while (left > 0n) {
        const chunk = left > MAX_MOVE ? MAX_MOVE : left;
        const r = await call('POST', `/v1/users/${encodeURIComponent(userId)}/${dir === 'credit' ? 'allocate' : 'take-back'}`, { amountSats: chunk.toString() });
        if (r.status >= 300) return r;
        left -= chunk;
      }
      return null;
    } finally {
      syncInner(true);
    }
  };

  const record = (userId: string, type: string, sats: bigint, extra: Partial<LedgerRow> = {}) => {
    let rows = ledger.get(userId);
    if (!rows) ledger.set(userId, (rows = []));
    rows.unshift({ transactionId: randomUUID(), type, amountSats: sats.toString(), marketId: null, outcomeId: null, orderId: null, createdAt: now(), ...extra });
    if (rows.length > 500) rows.length = 500;
  };

  // ------------------------------------------------------------------ markets

  const state = (marketId: string | undefined) => (marketId ? markets.get(marketId) : undefined);
  const candidatesOf = (s: MarketState) => (s.raw.outcomes as Json[]).map((c) => c.outcomeId as string);
  const outcomeIdsOf = (s: MarketState) => {
    const ids = candidatesOf(s);
    if (s.noIds) ids.push(...s.noIds.values());
    return ids;
  };
  const priceOf = (s: MarketState, outcomeId: string) => s.prices.get(outcomeId) ?? 0.5;

  const statusOf = (s: MarketState): string => {
    if (s.resolved) return 'resolved';
    if (s.voided) return 'closed';
    if (s.paused) return 'paused';
    if (s.raw.endTime && new Date(s.raw.endTime).getTime() < Date.now()) return 'closed';
    return 'open';
  };

  const view = (s: MarketState): Json => ({
    ...s.raw,
    outcomes: (s.raw.outcomes as Json[]).map((oc) => (s.noIds?.get(oc.outcomeId) ? { ...oc, noOutcomeId: s.noIds.get(oc.outcomeId) } : oc)),
    status: statusOf(s),
    winningOutcomeId: s.resolved,
    voided: s.voided,
    volumeSats: s.volume.toString(),
    traderCount: s.traders.size,
  });

  const pricesView = (s: MarketState) => ({
    marketId: s.raw.marketId,
    outcomes: candidatesOf(s).map((id) => {
      const no = s.noIds?.get(id);
      return no ? { outcomeId: id, price: priceOf(s, id), noOutcomeId: no, noPrice: priceOf(s, no) } : { outcomeId: id, price: priceOf(s, id) };
    }),
    updatedAt: s.updatedAt,
  });

  const snapshot = (s: MarketState) => {
    const t = Math.floor(Date.now() / 1000);
    for (const id of candidatesOf(s)) s.history.push({ outcomeId: id, time: t, price: priceOf(s, id) });
    if (s.history.length > 50_000) s.history.splice(0, s.history.length - 50_000);
  };

  /** Starting prices: the request's initialProbabilities, else equal chances. */
  const track = (raw: Json, initial: unknown, liquidity: number) => {
    const ids = (raw.outcomes as Json[]).map((c) => c.outcomeId as string);
    const given = Array.isArray(initial) && initial.length === ids.length && initial.every((p) => typeof p === 'number' && p > 0 && p < 1) ? (initial as number[]) : null;
    const sum = given ? given.reduce((a, b) => a + b, 0) : 1;
    const s: MarketState = {
      raw,
      prices: new Map(),
      noIds: raw.type === 'multiple' ? new Map(ids.map((id) => [id, randomUUID()])) : null,
      history: [],
      trades: [],
      volume: 0n,
      traders: new Set(),
      liquidity,
      paused: false,
      voided: false,
      resolved: null,
      updatedAt: now(),
      pool: 0n,
    };
    ids.forEach((id, i) => {
      const p = round(given ? given[i]! / sum : 1 / ids.length, 3);
      s.prices.set(id, p);
      const no = s.noIds?.get(id);
      if (no) s.prices.set(no, round(1 - p, 3));
    });
    markets.set(raw.marketId, s);
    snapshot(s);
    return s;
  };

  /** Moves one outcome's price and keeps the market consistent (binary sums to 1, no = 1 - yes). */
  const nudge = (s: MarketState, outcomeId: string, delta: number) => {
    const ids = candidatesOf(s);
    let target = outcomeId;
    let d = delta;
    if (s.noIds) for (const [c, n] of s.noIds) if (n === outcomeId) {
      target = c;
      d = -delta;
    }
    if (s.raw.type === 'binary') {
      const yes = ids[0]!;
      const p = clamp(round(priceOf(s, yes) + (target === yes ? d : -d), 3), 0.01, 0.99);
      s.prices.set(yes, p);
      if (ids[1]) s.prices.set(ids[1], round(1 - p, 3));
    } else {
      s.prices.set(target, clamp(round(priceOf(s, target) + d, 3), 0.01, 0.99));
      const sum = ids.reduce((a, c) => a + priceOf(s, c), 0);
      for (const c of ids) {
        const p = clamp(round(priceOf(s, c) / sum, 3), 0.01, 0.99);
        s.prices.set(c, p);
        const no = s.noIds?.get(c);
        if (no) s.prices.set(no, round(1 - p, 3));
      }
    }
    s.updatedAt = now();
    snapshot(s);
    o.emit?.('price', pricesView(s));
  };

  const trade = (s: MarketState, outcomeId: string, side: Side, shares: number, price: number, sats: bigint, trader: string) => {
    s.volume += sats;
    s.traders.add(trader);
    const t = { marketId: s.raw.marketId, tradeId: randomUUID(), side, outcomeId, shares: round(shares), price: round(price, 3), amountSats: sats.toString(), trader: pseudonym(trader), at: now() };
    // The bridge's trades list names the user (the SDK handler turns it into an alias); the
    // public stream never does.
    s.trades.unshift({ ...t, externalUserId: trader, createdAt: t.at });
    if (s.trades.length > 100) s.trades.length = 100;
    o.emit?.('trade', t);
    nudge(s, outcomeId, (side === 'buy' ? 1 : -1) * Math.min(0.04, Number(sats) / s.liquidity));
  };

  // ------------------------------------------------------------------ positions and orders

  const holding = (userId: string, marketId: string, outcomeId: string): Holding => {
    let u = holdings.get(userId);
    if (!u) holdings.set(userId, (u = new Map()));
    const key = `${marketId}|${outcomeId}`;
    let h = u.get(key);
    if (!h) u.set(key, (h = { shares: 0, costSats: 0n, boughtSats: 0n, soldSats: 0n, lastTradeAt: now() }));
    return h;
  };
  /** Cost basis goes down in proportion to the shares sold. */
  const reduceCost = (h: Holding, sold: number) => {
    const before = h.shares + sold;
    h.costSats = before > 0 ? (h.costSats * BigInt(Math.round((h.shares / before) * 1e6))) / 1_000_000n : 0n;
  };

  const marketBuy = async (userId: string, s: MarketState, outcomeId: string, sats: bigint) => {
    const p = priceOf(s, outcomeId);
    const fail = await move(userId, sats, 'debit');
    if (fail) return fail;
    const shares = Number(sats) / (p * SATS_PER_SHARE);
    const h = holding(userId, s.raw.marketId, outcomeId);
    h.shares = round(h.shares + shares);
    h.costSats += sats;
    h.boughtSats += sats;
    h.lastTradeAt = now();
    s.pool += sats;
    trade(s, outcomeId, 'buy', shares, p, sats, userId);
    record(userId, 'trade.buy', -sats, { marketId: s.raw.marketId, outcomeId });
    push('trade.filled', { externalUserId: userId, marketId: s.raw.marketId, outcomeId, side: 'buy', kind: 'market', amountSats: sats.toString(), shares: round(shares), price: p });
    return { shares, price: p, proceeds: null as bigint | null };
  };

  const marketSell = async (userId: string, s: MarketState, outcomeId: string, shares: number) => {
    const h = holding(userId, s.raw.marketId, outcomeId);
    if (h.shares + 1e-9 < shares) return err(400, 'BAD_REQUEST', 'Not enough shares');
    const p = priceOf(s, outcomeId);
    const proceeds = floorSats(shares * p * SATS_PER_SHARE);
    h.shares = round(h.shares - shares);
    reduceCost(h, shares);
    h.soldSats += proceeds;
    h.lastTradeAt = now();
    s.pool -= proceeds;
    if (proceeds > 0n) await move(userId, proceeds, 'credit');
    trade(s, outcomeId, 'sell', shares, p, proceeds, userId);
    record(userId, 'trade.sell', proceeds, { marketId: s.raw.marketId, outcomeId });
    push('trade.filled', { externalUserId: userId, marketId: s.raw.marketId, outcomeId, side: 'sell', kind: 'market', proceedsSats: proceeds.toString(), shares: round(shares), price: p });
    return { shares, price: p, proceeds };
  };

  const orderView = (x: SimOrder) => ({
    orderId: x.orderId,
    status: x.status,
    type: x.type,
    side: x.side,
    marketId: x.marketId,
    outcomeId: x.outcomeId,
    shares: x.shares,
    amountSats: null,
    price: x.price,
    stopPrice: x.stopPrice,
    stopType: x.stopType,
    timeInForce: x.timeInForce,
    filledShares: x.filledShares,
    averagePrice: x.averagePrice,
    proceedsSats: null,
    rejection: x.rejection,
    createdAt: x.createdAt,
  });

  const refund = async (x: SimOrder) => {
    const r = x.lockedSats;
    if (r > 0n) {
      await move(x.userId, r, 'credit');
      record(x.userId, 'order.refund', r, { marketId: x.marketId, outcomeId: x.outcomeId, orderId: x.orderId });
    }
    if (x.lockedShares > 0) {
      const h = holding(x.userId, x.marketId, x.outcomeId);
      h.shares = round(h.shares + x.lockedShares);
    }
    x.lockedSats = 0n;
    x.lockedShares = 0;
    return r;
  };

  /** Fills a resting limit order (or a triggered stop) at the current price. */
  const fill = async (x: SimOrder, at: number) => {
    const s = markets.get(x.marketId)!;
    const h = holding(x.userId, x.marketId, x.outcomeId);
    if (x.side === 'buy') {
      const cost = ceilSats(x.shares * at * SATS_PER_SHARE);
      const spend = cost > x.lockedSats ? x.lockedSats : cost;
      const shares = cost > x.lockedSats ? Number(spend) / (at * SATS_PER_SHARE) : x.shares;
      x.lockedSats -= spend;
      h.shares = round(h.shares + shares);
      h.costSats += spend;
      h.boughtSats += spend;
      x.filledShares = round(shares);
      s.pool += spend;
      trade(s, x.outcomeId, 'buy', shares, at, spend, x.userId);
      push('trade.filled', { externalUserId: x.userId, marketId: x.marketId, outcomeId: x.outcomeId, orderId: x.orderId, side: 'buy', kind: x.type, amountSats: spend.toString(), shares: x.filledShares, price: at });
      await refund(x);
    } else {
      const proceeds = floorSats(x.lockedShares * at * SATS_PER_SHARE);
      x.filledShares = x.lockedShares;
      reduceCost(h, x.lockedShares);
      h.soldSats += proceeds;
      x.lockedShares = 0;
      s.pool -= proceeds;
      if (proceeds > 0n) await move(x.userId, proceeds, 'credit');
      record(x.userId, 'trade.sell', proceeds, { marketId: x.marketId, outcomeId: x.outcomeId, orderId: x.orderId });
      trade(s, x.outcomeId, 'sell', x.filledShares, at, proceeds, x.userId);
      push('trade.filled', { externalUserId: x.userId, marketId: x.marketId, outcomeId: x.outcomeId, orderId: x.orderId, side: 'sell', kind: x.type, proceedsSats: proceeds.toString(), shares: x.filledShares, price: at });
    }
    h.lastTradeAt = now();
    x.averagePrice = at;
    x.status = 'filled';
    bookChanged(x.marketId, x.outcomeId);
  };

  const marketable = (x: SimOrder, p: number) => x.price !== null && (x.side === 'buy' ? p <= x.price + 1e-9 : p >= x.price - 1e-9);
  const triggered = (x: SimOrder, p: number) => x.stopPrice !== null && (x.side === 'buy' ? p >= x.stopPrice - 1e-9 : p <= x.stopPrice + 1e-9);

  const placeOrder = async (userId: string, b: Json) => {
    const s = state(b.marketId);
    if (!s) return err(404, 'NOT_FOUND', 'Market not found');
    if (statusOf(s) !== 'open') return err(400, 'MARKET_NOT_OPEN', 'Market is not open');
    if (!outcomeIdsOf(s).includes(b.outcomeId)) return err(400, 'BAD_REQUEST', 'Unknown outcome for this market');
    const shares = Number(b.shares);
    if (!(shares > 0)) return err(400, 'BAD_REQUEST', 'shares must be a positive number');
    const inRange = (v: unknown) => typeof v === 'number' && v > 0 && v < 1;
    if (b.type !== 'limit' && b.type !== 'stop') return err(400, 'BAD_REQUEST', 'type must be limit or stop');
    if (b.type === 'limit' && !inRange(b.price)) return err(400, 'BAD_REQUEST', 'price must be between 0 and 1');
    if (b.type === 'stop' && !inRange(b.stopPrice)) return err(400, 'BAD_REQUEST', 'stopPrice must be between 0 and 1');
    if (b.type === 'stop' && (b.stopType ?? 'limit') === 'limit' && !inRange(b.price)) return err(400, 'BAD_REQUEST', 'price is required for a stop limit order');
    if (b.timeInForce === 'gtd' && !(b.expiresAt && new Date(b.expiresAt).getTime() > Date.now())) return err(400, 'BAD_REQUEST', 'expiresAt must be in the future');
    const x: SimOrder = {
      orderId: randomUUID(),
      userId,
      marketId: b.marketId,
      outcomeId: b.outcomeId,
      side: b.side === 'sell' ? 'sell' : 'buy',
      type: b.type,
      stopType: b.type === 'stop' ? (b.stopType ?? 'limit') : null,
      shares: round(shares),
      price: typeof b.price === 'number' ? b.price : null,
      stopPrice: typeof b.stopPrice === 'number' ? b.stopPrice : null,
      timeInForce: b.timeInForce ?? 'gtc',
      expiresAt: b.expiresAt ?? null,
      status: b.type === 'stop' ? 'pending' : 'open',
      filledShares: 0,
      averagePrice: null,
      lockedSats: 0n,
      lockedShares: 0,
      createdAt: now(),
      rejection: null,
    };
    const p = priceOf(s, x.outcomeId);
    if (x.type === 'limit' && b.postOnly && marketable(x, p)) {
      x.status = 'rejected';
      x.rejection = { code: 'POST_ONLY_WOULD_TAKE', message: 'A post-only order would fill at once' };
      orders.set(x.orderId, x);
      return { status: 202, body: { accepted: false, order: orderView(x) } };
    }
    // Lock what the order may use: sats for buys (at the limit, or above the stop for stop-market), shares for sells.
    if (x.side === 'buy') {
      const at = x.price ?? Math.min(0.99, (x.stopPrice ?? 0.5) * 1.1);
      const lock = ceilSats(x.shares * at * SATS_PER_SHARE);
      const fail = await move(userId, lock, 'debit');
      if (fail) return fail;
      x.lockedSats = lock;
      record(userId, 'order.lock', -lock, { marketId: x.marketId, outcomeId: x.outcomeId, orderId: x.orderId });
    } else {
      const h = holding(userId, x.marketId, x.outcomeId);
      if (h.shares + 1e-9 < x.shares) return err(400, 'BAD_REQUEST', 'Not enough shares');
      h.shares = round(h.shares - x.shares);
      x.lockedShares = x.shares;
    }
    orders.set(x.orderId, x);
    if (x.type === 'limit') {
      if (marketable(x, p)) await fill(x, p);
      else if (x.timeInForce === 'ioc' || x.timeInForce === 'fok') {
        await refund(x);
        x.status = 'cancelled';
      }
    }
    bookChanged(x.marketId, x.outcomeId);
    return { status: 202, body: { accepted: true, order: orderView(x) } };
  };

  const cancelOrder = async (orderId: string, userId: string | null) => {
    const x = orders.get(orderId);
    if (!x || x.userId !== userId) return err(404, 'NOT_FOUND', 'Order not found');
    if (!isOpenOrder(x)) return err(409, 'ORDER_NOT_OPEN', 'This order is no longer open');
    const refunded = await refund(x);
    x.status = 'cancelled';
    bookChanged(x.marketId, x.outcomeId);
    return { status: 200, body: { orderId, cancelled: true, refundSats: refunded > 0n ? refunded.toString() : null } };
  };

  /** Expiry, stop triggers and limit fills for one market at its current prices. */
  const matchOrders = async (s: MarketState) => {
    for (const x of orders.values()) {
      if (x.marketId !== s.raw.marketId || !isOpenOrder(x)) continue;
      const cur = priceOf(s, x.outcomeId);
      if (x.expiresAt && new Date(x.expiresAt).getTime() <= Date.now()) {
        await refund(x);
        x.status = 'expired';
        continue;
      }
      if (x.status === 'pending' && triggered(x, cur)) {
        if (x.stopType === 'market') await fill(x, cur);
        else x.status = 'open';
        continue;
      }
      if (x.status === 'open' && marketable(x, cur)) await fill(x, cur);
    }
  };

  /** Ends a market: cancels its open orders, then pays winners (resolve) or refunds cost (void). */
  const settle = async (s: MarketState, how: { winner: string } | { void: true }) => {
    for (const x of orders.values()) if (x.marketId === s.raw.marketId && isOpenOrder(x)) {
      await refund(x);
      x.status = 'cancelled';
    }
    const marketId = s.raw.marketId as string;
    // Multi-outcome: the "no" side of every losing candidate also wins.
    const winning = new Set<string>();
    if ('winner' in how) {
      winning.add(how.winner);
      if (s.noIds) for (const [c, n] of s.noIds) if (c !== how.winner) winning.add(n);
    }
    for (const [userId, map] of holdings) {
      for (const [key, h] of map) {
        const [mId, outcomeId] = key.split('|') as [string, string];
        if (mId !== marketId || h.shares <= 0) continue;
        const pay = 'winner' in how ? (winning.has(outcomeId) ? floorSats(h.shares * SATS_PER_SHARE) : 0n) : h.costSats;
        if (pay > 0n) {
          await move(userId, pay, 'credit');
          s.pool -= pay;
          record(userId, 'winner' in how ? 'payout' : 'market.refund', pay, { marketId, outcomeId });
          if ('winner' in how) push('payout.credited', { externalUserId: userId, marketId, outcomeId, amountSats: pay.toString(), shares: h.shares });
        }
      }
    }
    if ('winner' in how) {
      s.resolved = how.winner;
      for (const id of candidatesOf(s)) {
        s.prices.set(id, id === how.winner ? 1 : 0);
        const no = s.noIds?.get(id);
        if (no) s.prices.set(no, id === how.winner ? 0 : 1);
      }
      push('market.resolved', { marketId, winningOutcomeId: how.winner });
    } else {
      s.voided = true;
      push('market.voided', { marketId });
    }
    s.updatedAt = now();
    snapshot(s);
    o.emit?.('price', pricesView(s));
  };

  // ------------------------------------------------------------------ simulated other traders

  const tick = async () => {
    const chance = o.activity ?? 0;
    for (const s of markets.values()) {
      if (statusOf(s) !== 'open') continue;
      if (chance > 0 && Math.random() < chance) {
        const ids = candidatesOf(s);
        const oc = ids[Math.floor(Math.random() * ids.length)]!;
        const p = priceOf(s, oc);
        // Pulled gently towards the middle so prices do not drift to the edges.
        const side: Side = Math.random() < 0.5 + (0.5 - p) * 0.6 ? 'buy' : 'sell';
        const sats = BigInt(200 + Math.floor(Math.random() * 6_000));
        trade(s, oc, side, Number(sats) / p, p, sats, `sim-${Math.floor(Math.random() * 40)}`);
      } else snapshot(s);
      await matchOrders(s);
    }
  };

  // ------------------------------------------------------------------ views

  const PERIOD_S: Record<string, number> = { '15m': 900, '1d': 86_400, '1w': 7 * 86_400, '1m': 30 * 86_400, '1y': 365 * 86_400, all: Infinity };
  const chartView = (s: MarketState, period: string) => {
    const span = PERIOD_S[period] ?? Infinity;
    const from = span === Infinity ? 0 : Math.floor(Date.now() / 1000) - span;
    const byOutcome = new Map<string, typeof s.history>();
    for (const p of s.history) {
      if (p.time < from) continue;
      let a = byOutcome.get(p.outcomeId);
      if (!a) byOutcome.set(p.outcomeId, (a = []));
      a.push(p);
    }
    const points: Json[] = [];
    for (const a of byOutcome.values()) {
      const step = Math.max(1, Math.ceil(a.length / 200));
      for (let i = 0; i < a.length; i += step) {
        const ps = a.slice(i, i + step).map((x) => x.price);
        points.push({ outcomeId: a[i]!.outcomeId, time: a[Math.min(a.length - 1, i + step - 1)]!.time, price: ps.at(-1), open: ps[0], high: Math.max(...ps), low: Math.min(...ps), close: ps.at(-1) });
      }
    }
    return { marketId: s.raw.marketId, period, points };
  };

  /** Resting orders by price (only real orders: users' limit orders). */
  const bookView = (s: MarketState, outcomeId: string) => {
    const bids = new Map<number, number>();
    const asks = new Map<number, number>();
    for (const x of orders.values()) {
      if (x.marketId !== s.raw.marketId || x.outcomeId !== outcomeId || x.status !== 'open' || x.price === null) continue;
      const side = x.side === 'buy' ? bids : asks;
      const k = round(x.price, 2);
      side.set(k, round((side.get(k) ?? 0) + x.shares - x.filledShares));
    }
    return {
      marketId: s.raw.marketId,
      outcomeId,
      bids: [...bids].sort((a, b) => b[0] - a[0]).map(([price, shares]) => ({ price, shares })),
      asks: [...asks].sort((a, b) => a[0] - b[0]).map(([price, shares]) => ({ price, shares })),
      sequence: bookSeq,
    };
  };

  const lockedOf = (userId: string) => [...orders.values()].filter((x) => x.userId === userId && isOpenOrder(x)).reduce((n, x) => n + x.lockedSats, 0n);
  const allLocked = () => [...orders.values()].filter(isOpenOrder).reduce((n, x) => n + x.lockedSats, 0n);
  const inMarkets = () => [...markets.values()].reduce((n, s) => n + (s.pool > 0n ? s.pool : 0n), 0n);

  /** The treasury as the partner sees it: the test bridge's, minus what sits in markets and orders. */
  const balanceView = async (): Promise<Json> => {
    const r = await call('GET', '/v1/balance');
    const b = r.body;
    const locked = allLocked();
    const markets = inMarkets();
    const available = BigInt(b.availableSats) - locked - markets;
    return { ...b, availableSats: (available > 0n ? available : 0n).toString(), allocatedLockedSats: locked.toString(), marketsSats: markets.toString() };
  };

  const positionsView = (userId: string, status: string) => {
    const lockedShares = (key: string) => [...orders.values()].filter((x) => x.userId === userId && `${x.marketId}|${x.outcomeId}` === key && isOpenOrder(x)).reduce((n, x) => n + x.lockedShares, 0);
    const list = [...(holdings.get(userId) ?? new Map<string, Holding>())].map(([k, h]) => {
      const [marketId, outcomeId] = k.split('|') as [string, string];
      const s = markets.get(marketId);
      const shares = round(h.shares + lockedShares(k));
      const resolved = !!s && (!!s.resolved || s.voided);
      return { marketId, outcomeId, shares, costBasisSats: h.costSats.toString(), averagePrice: shares > 0 ? round(Number(h.costSats) / shares / SATS_PER_SHARE, 4) : 0, boughtSats: h.boughtSats.toString(), soldSats: h.soldSats.toString(), marketResolved: resolved, lastTradeAt: h.lastTradeAt };
    });
    const filtered = list.filter((x) => (status === 'all' ? true : status === 'open' ? x.shares > 0 && !x.marketResolved : status === 'resoluted' ? x.marketResolved : x.shares <= 0));
    return { positions: filtered, page: 1, limit: 100, total: filtered.length, hasMore: false };
  };

  // ------------------------------------------------------------------ the wrapped fetch

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const forward = async (url: string, init: RequestInit) => {
    const r = await inner(url, init);
    syncInner(false);
    return r;
  };

  const handle = async (url: string, init: RequestInit): Promise<Response> => {
    const u = new URL(url);
    const method = (init.method ?? 'GET').toUpperCase();
    const [, a, b, c] = u.pathname.split('/').filter(Boolean); // ['v1', ...]
    const body = init.body ? (JSON.parse(String(init.body)) as Json) : {};
    const q = u.searchParams;

    if (method === 'GET' && a === 'balance') return json(200, await balanceView());

    if (a === 'markets') {
      if (method === 'POST' && !b) {
        const r = await inner(url, init);
        const created = (await r.json()) as Json;
        if (r.status >= 300) return json(r.status, created);
        const { funded, ...raw } = created;
        const s = markets.get(raw.marketId) ?? track(raw, body.initialProbabilities, Math.max(50_000, Number(body.liquiditySats ?? 300_000)));
        return json(r.status, { ...view(s), funded: funded ?? true });
      }
      if (method === 'GET' && !b) {
        const status = q.get('status') ?? 'open';
        const limit = Math.min(Math.max(Number(q.get('limit') ?? 50) || 50, 1), 100);
        const all = [...markets.values()].map(view).filter((m) => (status === 'all' ? true : status === 'resolved' ? m.status === 'resolved' : m.status === 'open')).reverse();
        const start = Number(q.get('cursor') ?? 0) || 0;
        const page = all.slice(start, start + limit);
        return json(200, { markets: page, nextCursor: start + limit < all.length ? String(start + limit) : null });
      }
      const s = state(b);
      if (!s) return json(404, err(404, 'NOT_FOUND', 'Not Found').body);
      if (method === 'GET') {
        if (!c) return json(200, view(s));
        if (c === 'prices') return json(200, pricesView(s));
        if (c === 'chart') return json(200, chartView(s, q.get('period') ?? '1d'));
        if (c === 'orderbook') {
          const oc = q.get('outcomeId') ?? '';
          if (!outcomeIdsOf(s).includes(oc)) return json(404, err(404, 'NOT_FOUND', 'Outcome not found').body);
          return json(200, bookView(s, oc));
        }
        if (c === 'trades') return json(200, { trades: s.trades.slice(0, Math.min(Number(q.get('limit') ?? 50) || 50, 100)), nextCursor: null });
        if (c === 'settlement-preview') {
          const rows = candidatesOf(s).map((id) => {
            let shares = 0;
            let holders = 0;
            for (const map of holdings.values()) {
              const h = map.get(`${s.raw.marketId}|${id}`);
              if (h && h.shares > 0) {
                shares += h.shares;
                holders++;
              }
            }
            return { outcomeId: id, holders, payoutSats: floorSats(shares * SATS_PER_SHARE).toString() };
          });
          return json(200, { marketId: s.raw.marketId, outcomes: rows, poolSats: s.pool.toString() });
        }
      }
      if (method === 'PATCH' && !c) {
        if (s.resolved || s.voided) return json(409, err(409, 'MARKET_FINAL', 'This market has ended').body);
        for (const k of ['title', 'description', 'imageUrl', 'categories', 'endTime'] as const) if (body[k] !== undefined) s.raw[k] = body[k];
        if (body.fees) s.raw.fees = { ...s.raw.fees, ...body.fees };
        s.updatedAt = now();
        return json(200, view(s));
      }
      if (method === 'POST' && (c === 'pause' || c === 'resume')) {
        if (s.resolved || s.voided) return json(409, err(409, 'MARKET_FINAL', 'This market has ended').body);
        s.paused = c === 'pause';
        return json(200, view(s));
      }
      if (method === 'POST' && c === 'resolve') {
        if (s.resolved || s.voided) return json(409, err(409, 'MARKET_FINAL', 'This market has ended').body);
        if (!candidatesOf(s).includes(body.winningOutcomeId)) return json(400, err(400, 'BAD_REQUEST', 'winningOutcomeId is not an outcome of this market').body);
        await settle(s, { winner: body.winningOutcomeId });
        return json(200, view(s));
      }
      if (method === 'POST' && c === 'void') {
        if (s.resolved || s.voided) return json(409, err(409, 'MARKET_FINAL', 'This market has ended').body);
        await settle(s, { void: true });
        return json(200, view(s));
      }
    }

    if (a === 'users' && b && b !== 'batch') {
      const userId = decodeURIComponent(b);
      if (method === 'GET' && !c) {
        const r = await call('GET', u.pathname);
        return json(r.status, r.status === 200 ? { ...r.body, lockedSats: lockedOf(userId).toString() } : r.body);
      }
      if (method === 'POST' && (c === 'allocate' || c === 'take-back')) {
        const amount = /^[1-9]\d{0,15}$/.test(String(body.amountSats)) ? BigInt(body.amountSats) : null;
        // Market money sits in the test bridge's treasury; it is not the partner's to give out.
        if (c === 'allocate' && amount !== null && amount <= MAX_MOVE && amount > BigInt((await balanceView()).availableSats)) {
          return json(402, err(402, 'INSUFFICIENT_BALANCE', 'Insufficient balance').body);
        }
        const r = await forward(url, init);
        const replay = r.status < 300 && ((await r.clone().json()) as Json).idempotentReplay === true;
        if (r.status < 300 && !replay && amount !== null) record(userId, c === 'allocate' ? 'allocation' : 'take_back', c === 'allocate' ? amount : -amount);
        return r;
      }
      if (method === 'GET' && c === 'positions') return json(200, positionsView(userId, q.get('status') ?? 'open'));
      if (method === 'GET' && c === 'transactions') {
        const limit = Math.min(Math.max(Number(q.get('limit') ?? 25) || 25, 1), 100);
        return json(200, { entries: (ledger.get(userId) ?? []).slice(0, limit), nextCursor: null });
      }
      if (method === 'GET' && c === 'orders') {
        const marketId = q.get('marketId');
        if (!marketId) return json(400, err(400, 'BAD_REQUEST', 'marketId is required').body);
        if (!markets.has(marketId)) return json(404, err(404, 'NOT_FOUND', 'Market not found').body);
        return json(200, { orders: [...orders.values()].filter((x) => x.userId === userId && x.marketId === marketId).map(orderView).reverse() });
      }
    }

    if (a === 'users' && !b && method === 'GET') {
      const r = await call('GET', `/v1/users${u.search}`);
      return json(r.status, { ...r.body, users: (r.body.users as Json[]).map((x) => ({ ...x, lockedSats: lockedOf(x.externalUserId).toString() })) });
    }

    if (a === 'trades' && method === 'POST') {
      const s = state(body.marketId);
      if (!s) return json(404, err(404, 'NOT_FOUND', 'Market not found').body);
      if (!outcomeIdsOf(s).includes(body.outcomeId)) return json(400, err(400, 'BAD_REQUEST', 'Unknown outcome for this market').body);
      if (statusOf(s) !== 'open') return json(400, err(400, 'MARKET_NOT_OPEN', 'Market is not open').body);
      const userId = String(body.externalUserId);
      if (body.side === 'buy' && !/^[1-9]\d{0,15}$/.test(String(body.amountSats))) return json(400, err(400, 'BAD_REQUEST', 'amountSats must be a positive whole number of sats').body);
      if (body.side === 'sell' && !(Number(body.shares) > 0)) return json(400, err(400, 'BAD_REQUEST', 'shares must be a positive number').body);
      const r = body.side === 'buy' ? await marketBuy(userId, s, body.outcomeId, BigInt(body.amountSats)) : await marketSell(userId, s, body.outcomeId, Number(body.shares));
      if ('status' in r) return json(r.status, r.body);
      await matchOrders(s);
      return json(202, {
        accepted: true,
        order: { orderId: randomUUID(), status: 'filled', type: 'market', side: body.side, marketId: s.raw.marketId, outcomeId: body.outcomeId, shares: round(r.shares), amountSats: body.amountSats ?? null, price: null, stopPrice: null, filledShares: round(r.shares), averagePrice: r.price, proceedsSats: r.proceeds === null ? null : r.proceeds.toString(), rejection: null, createdAt: now() },
      });
    }
    if (a === 'orders' && method === 'POST' && !b) {
      const r = await placeOrder(String(body.externalUserId), body);
      return json(r.status, r.body);
    }
    if (a === 'orders' && method === 'DELETE' && b) {
      const r = await cancelOrder(b, q.get('externalUserId'));
      return json(r.status, r.body);
    }

    if (a === 'events' && !b && method === 'GET') {
      syncInner(false);
      const after = Number(q.get('after') ?? '0') || 0;
      const limit = Math.min(Math.max(Number(q.get('limit') ?? 100) || 100, 1), 500);
      const types = q.get('types')?.split(',').filter(Boolean);
      const page = log.filter((e) => Number(e.cursor) > after && (!types?.length || types.includes(e.type))).slice(0, limit);
      return json(200, { events: page, nextCursor: page.at(-1)?.cursor ?? String(after), hasMore: page.length === limit });
    }

    if (a === 'deposits') {
      if (method === 'POST' && !b) {
        const amount = /^[1-9]\d{0,15}$/.test(String(body.amountSats)) ? String(body.amountSats) : null;
        if (!amount) return json(400, err(400, 'BAD_REQUEST', 'amountSats must be a positive whole number of sats').body);
        const d = { depositId: randomUUID(), amountSats: amount, status: 'pending', paymentRequest: `lntest${randomUUID().replace(/-/g, '')}`, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), createdAt: now(), testMode: 'This invoice is not real and never settles.' };
        deposits.set(d.depositId, d);
        return json(201, d);
      }
      if (method === 'GET' && b) {
        const d = deposits.get(b);
        return d ? json(200, d) : json(404, err(404, 'NOT_FOUND', 'Not Found').body);
      }
    }
    if (a === 'fees' && method === 'GET') {
      const defaults = { buyBps: 35, sellBps: 45, winBps: 20, limitBuyBps: 0, limitSellBps: 0 };
      if (b === 'platform') return json(200, { feeShareBps: 2000, tradeFeeBps: 0, tradeFeeFixedSats: '0', depositFeeBps: 0, source: 'test mode (simulated, no fees are charged)' });
      if (!b) return json(200, { fees: defaults, overrides: {}, predyxDefaults: defaults, source: 'test mode (simulated, no fees are charged)' });
    }
    if (a === 'withdrawals' && method === 'GET' && !b) return json(200, { withdrawals: [], nextCursor: null });
    if (a === 'reconciliation' && method === 'GET') {
      const bal = await balanceView();
      const sum = BigInt(bal.availableSats) + BigInt(bal.allocatedAvailableSats) + BigInt(bal.allocatedLockedSats) + BigInt(bal.marketsSats);
      return json(200, { status: sum === BigInt(bal.totalSats) ? 'balanced' : 'difference', checkedAt: now(), expectedSats: bal.totalSats, actualSats: sum.toString(), differenceSats: (sum - BigInt(bal.totalSats)).toString(), source: 'test mode (simulated)' });
    }
    if (a === 'webhook' && b === 'deliveries' && method === 'GET') return json(200, { deliveries: [], note: 'Test mode sends no webhooks.' });

    return forward(url, init);
  };

  // Calls are handled one at a time, like a single bridge would; balance moves never interleave.
  let queue: Promise<unknown> = Promise.resolve();
  const fetchImpl = ((url: string, init: RequestInit = {}) => {
    const run = queue.then(() => handle(String(url), init));
    queue = run.catch(() => undefined);
    return run;
  }) as typeof fetch;

  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    fetch: fetchImpl,
    /** Starts the clock: order matching, chart points and (if `activity`) other traders. */
    start(ms = 2_000) {
      if (timer) return;
      timer = setInterval(() => {
        queue = queue.then(tick).catch((e) => console.error('partner-demo: simulator tick failed', e));
      }, ms);
      timer.unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    /** Current prices of a market (the stream stand-in answers a subscribe with them). */
    pricesFor(marketId: string): Json | null {
      const s = markets.get(marketId);
      return s ? pricesView(s) : null;
    },
    hasMarket: (marketId: string) => markets.has(marketId),
    /** Test helpers of the SDK's test bridge. */
    freezeUser: bridge.freezeUser,
  };
}
