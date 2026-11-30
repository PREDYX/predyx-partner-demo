class $ extends Error {
  constructor(t, e, s = null) {
    super(s ?? e), this.name = "KitError", this.status = t, this.code = e, this.serverMessage = s;
  }
  /** The visitor is not signed in on the partner's site. */
  get isAuth() {
    return this.status === 401;
  }
  get isNetwork() {
    return this.status === 0;
  }
  get isRetryable() {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504 || this.status === 429;
  }
}
function at() {
  const o = globalThis.crypto;
  if (o?.randomUUID) return `kit-${o.randomUUID()}`;
  const t = new Uint8Array(16);
  if (o?.getRandomValues) o.getRandomValues(t);
  else for (let e = 0; e < t.length; e++) t[e] = Math.floor(Math.random() * 256);
  return `kit-${Array.from(t, (e) => e.toString(16).padStart(2, "0")).join("")}`;
}
const M = encodeURIComponent;
function Ct(o, t, e) {
  const s = o.replace(/\/+$/, ""), i = e ? Object.entries(e).filter(([, r]) => r != null && r !== "").map(([r, a]) => `${M(r)}=${M(String(a))}`).join("&") : "";
  return `${s}${t.startsWith("/") ? t : `/${t}`}${i ? `?${i}` : ""}`;
}
class lt {
  constructor(t = {}) {
    this.inflight = /* @__PURE__ */ new Map(), this.markets = (e = {}) => this.get("/markets", {
      status: e.status,
      sort: e.sort,
      category: e.category,
      type: e.type,
      pricing: e.pricing,
      q: e.q?.trim() || void 0,
      limit: e.limit,
      cursor: e.cursor ?? void 0
    }), this.pricesMany = (e) => this.get("/prices", { marketIds: e.slice(0, 50).join(",") }), this.categories = () => this.get("/categories"), this.quote = (e, s) => this.get(`/markets/${M(e)}/quote`, { outcomeId: s.outcomeId, side: s.side, amountSats: s.amountSats, shares: s.shares }), this.market = (e) => this.get(`/markets/${M(e)}`), this.prices = (e) => this.get(`/markets/${M(e)}/prices`), this.chart = (e, s) => this.get(`/markets/${M(e)}/chart`, { period: s }), this.orderbook = (e, s) => this.get(`/markets/${M(e)}/orderbook`, { outcomeId: s }), this.trades = (e, s = 30) => this.get(`/markets/${M(e)}/trades`, { limit: s }), this.me = () => this.get("/me"), this.positions = (e = {}) => this.get("/me/positions", e), this.orders = (e) => this.get("/me/orders", { marketId: e }), this.openOrders = (e = {}) => this.get("/me/orders", { page: e.page, limit: e.limit }), this.trade = (e, s = at()) => this.send("POST", "/trades", e, s), this.order = (e, s = at()) => this.send("POST", "/orders", e, s), this.transactions = (e = {}) => this.get("/me/transactions", { limit: e.limit, cursor: e.cursor ?? void 0 }), this.cancel = (e) => this.send("DELETE", `/orders/${M(e)}`, void 0, at()), this.o = t, this.baseUrl = t.baseUrl ?? "/predyx";
  }
  /** The same settings against another route (an element's own `base-url`). */
  withBaseUrl(t) {
    return new lt({ ...this.o, baseUrl: t });
  }
  // ------------------------------------------------------------------ plumbing
  /** GET; identical calls running at the same time share one request. */
  get(t, e) {
    const s = Ct(this.baseUrl, t, e), i = this.inflight.get(s);
    if (i) return i;
    const r = this.run("GET", s).finally(() => this.inflight.delete(s));
    return this.inflight.set(s, r), r;
  }
  send(t, e, s, i) {
    return this.run(t, Ct(this.baseUrl, e), s, i);
  }
  async run(t, e, s, i) {
    const r = Math.max(0, this.o.retries ?? 1), a = this.o.sleep ?? ((l) => new Promise((d) => setTimeout(d, l)));
    for (let l = 0; ; l++)
      try {
        return await this.once(t, e, s, i);
      } catch (d) {
        const c = d instanceof $ ? d : new $(0, "network");
        if (!(c.isRetryable && c.status !== 429 && l < r && (t === "GET" || !!i))) throw c;
        await a(400 * 2 ** l);
      }
  }
  async once(t, e, s, i) {
    const r = this.o.fetch ?? globalThis.fetch.bind(globalThis), l = { accept: "application/json", ...typeof this.o.headers == "function" ? await this.o.headers() : this.o.headers ?? {} };
    s !== void 0 && (l["content-type"] = "application/json"), i && (l["idempotency-key"] = i);
    const d = new AbortController(), c = setTimeout(() => d.abort(), this.o.timeoutMs ?? 15e3);
    let u;
    try {
      u = await r(e, {
        method: t,
        headers: l,
        body: s === void 0 ? void 0 : JSON.stringify(s),
        credentials: this.o.credentials ?? "same-origin",
        signal: d.signal
      });
    } catch {
      throw new $(0, d.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(c);
    }
    const m = await u.text().catch(() => "");
    let f = null;
    if (m)
      try {
        f = JSON.parse(m);
      } catch {
        if (u.ok) throw new $(u.status, "bad_response");
      }
    if (u.ok) return f;
    const p = f && typeof f == "object" ? f : {}, v = typeof p.error == "string" ? p.error : typeof p.code == "string" ? p.code : `http_${u.status}`, g = typeof p.message == "string" ? p.message : Array.isArray(p.message) ? p.message.join("; ") : null;
    throw new $(u.status, v, g);
  }
}
const Pt = {
  "common.retry": "Try again",
  "common.loading": "Loading…",
  "common.loadMore": "Load more",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.yes": "Yes",
  "common.no": "No",
  "common.sats": "sats",
  "common.live": "Live",
  "common.delayed": "Updates every few seconds",
  "error.network": "Could not reach the server. Check your connection.",
  "error.timeout": "The server took too long to answer.",
  "error.signIn": "Sign in to continue.",
  "error.notFound": "Not found.",
  "error.rateLimited": "Too many requests. Wait a moment and try again.",
  "error.unit": "Amounts cannot be shown right now (exchange rate unavailable).",
  "error.generic": "Something went wrong.",
  "error.tradingOff": "Trading is not available here.",
  "status.open": "Open",
  "status.pending": "Not started",
  "status.paused": "Paused",
  "status.closed": "Closed",
  "status.resolved": "Resolved",
  "markets.title": "Markets",
  "markets.search": "Search markets",
  "markets.searchPlaceholder": "Search…",
  "markets.allCategories": "All",
  "markets.categories": "Categories",
  "markets.sort": "Sort by",
  "markets.sort.volume": "Volume",
  "markets.sort.ending": "Ending soon",
  "markets.sort.newest": "Newest",
  "markets.filter.open": "Open",
  "markets.filter.resolved": "Resolved",
  "markets.filter.all": "All",
  "markets.status": "Status",
  "markets.empty": "No markets yet.",
  "markets.noMatch": "No markets match your search.",
  "markets.volume": "Volume",
  "markets.traders": "{n} traders",
  "markets.ends": "Ends {when}",
  "markets.ended": "Ended {when}",
  "markets.count": "{n} markets",
  "markets.more": "+{n} more",
  "market.chart": "Price history",
  "market.chartEmpty": "No price history yet.",
  "market.chartSummary": "{outcome}: from {from} to {to} over this period",
  "market.period": "Period",
  "market.period.15m": "15m",
  "market.period.1d": "1D",
  "market.period.1w": "1W",
  "market.period.1m": "1M",
  "market.period.1y": "1Y",
  "market.period.all": "All",
  "market.outcomes": "Outcomes",
  "market.chance": "chance",
  "market.about": "About",
  "market.endTime": "End date",
  "market.volume": "Volume",
  "market.traders": "Traders",
  "market.winner": "Winner",
  "market.orderbook": "Order book",
  "market.bids": "Bids",
  "market.asks": "Asks",
  "market.price": "Price",
  "market.shares": "Shares",
  "market.bookEmpty": "No resting orders.",
  "market.frozen": "Frozen",
  "market.recentTrades": "Recent trades",
  "market.noTrades": "No trades yet.",
  "market.select": "Select a market.",
  "trade.title": "Trade",
  "trade.buy": "Buy",
  "trade.sell": "Sell",
  "trade.outcome": "Outcome",
  "trade.orderType": "Order type",
  "trade.type.market": "Market",
  "trade.type.limit": "Limit",
  "trade.type.stopLimit": "Stop limit",
  "trade.type.stopMarket": "Stop market",
  "trade.amount": "Amount ({unit})",
  "trade.shares": "Shares",
  "trade.limitPrice": "Limit price (%)",
  "trade.stopPrice": "Stop price (%)",
  "trade.advanced": "Advanced",
  "trade.tif": "Time in force",
  "trade.tif.gtc": "Good till cancelled",
  "trade.tif.ioc": "Immediate or cancel",
  "trade.tif.fok": "Fill or kill",
  "trade.tif.gtd": "Good till date",
  "trade.expiresAt": "Expires at",
  "trade.postOnly": "Post only (never take liquidity)",
  "trade.slippage": "Max slippage (%)",
  "trade.available": "Available",
  "trade.max": "Max",
  "trade.price": "Price",
  "trade.estShares": "Estimated shares",
  "trade.estCost": "Estimated cost",
  "trade.estProceeds": "Estimated proceeds",
  "trade.payout": "Payout if it wins",
  "trade.youHold": "You hold {n} shares",
  "trade.submit.buy": "Buy {outcome}",
  "trade.submit.sell": "Sell {outcome}",
  "trade.submitting": "Sending order…",
  "trade.accepted": "Order accepted.",
  "trade.acceptedPending": "Order sent. It will show in your portfolio once it is processed.",
  "trade.rejected": "Order rejected: {reason}",
  "trade.signIn": "Sign in to trade.",
  "trade.closed": "This market is not open for trading.",
  "trade.frozenOutcome": "This outcome is frozen.",
  "trade.frozenUser": "Your account cannot trade right now.",
  "trade.stopHint.buy": "Triggers when the price rises to the stop price.",
  "trade.stopHint.sell": "Triggers when the price falls to the stop price.",
  "trade.v.amount": "Enter an amount greater than zero.",
  "trade.v.amountMin": "The smallest order is {min}.",
  "trade.v.balance": "Not enough balance.",
  "trade.v.shares": "Enter a number of shares greater than zero.",
  "trade.v.sharesHeld": "You only hold {n} shares.",
  "trade.v.price": "Enter a price between 0 and 100 (exclusive).",
  "trade.v.stopLimit": "For a buy stop limit, the limit price should be at or above the stop price.",
  "trade.v.stopLimitSell": "For a sell stop limit, the limit price should be at or below the stop price.",
  "trade.v.expires": "Choose a time in the future.",
  "portfolio.title": "Portfolio",
  "portfolio.balance": "Balance",
  "portfolio.available": "Available",
  "portfolio.locked": "In open orders",
  "portfolio.positionsValue": "Positions value",
  "portfolio.positions": "Positions",
  "portfolio.orders": "Open orders",
  "portfolio.market": "Market",
  "portfolio.outcome": "Outcome",
  "portfolio.shares": "Shares",
  "portfolio.avgPrice": "Avg. price",
  "portfolio.price": "Price",
  "portfolio.value": "Value",
  "portfolio.pnl": "P&L",
  "portfolio.noPositions": "No open positions.",
  "portfolio.noOrders": "No open orders.",
  "portfolio.signIn": "Sign in to see your portfolio.",
  "portfolio.side": "Side",
  "portfolio.type": "Type",
  "portfolio.filled": "Filled",
  "portfolio.created": "Placed",
  "portfolio.cancel": "Cancel order",
  "portfolio.cancelConfirm": "Cancel this order?",
  "portfolio.cancelled": "Order cancelled.",
  "portfolio.cancelledRefund": "Order cancelled. {amount} returned to your balance.",
  "portfolio.refresh": "Refresh",
  "portfolio.resolved": "Resolved",
  "portfolio.frozen": "Account frozen",
  "portfolio.ordersPartial": "Open orders are shown for the markets listed here.",
  "portfolio.openPnl": "Open P&L",
  "card.featured": "Featured",
  "card.trade": "Trade",
  "card.volume": "{amount} vol",
  "markets.seeAll": "See all",
  "summary.title": "Portfolio",
  "summary.viewAll": "View all",
  "summary.totalHint": "Cash, open orders and open positions at current prices",
  "summary.pnl": "on open positions",
  "summary.cash": "{amount} cash",
  "summary.noPositions": "No open positions yet.",
  "summary.noPositionsHint": "Pick a side in any market to make your first call.",
  "summary.signIn": "Sign in to trade",
  "summary.signInHint": "Your balance and positions show here once you are signed in.",
  "summary.signInAction": "Sign in",
  "balance.label": "Cash",
  "balance.signIn": "Sign in",
  "categories.title": "Explore categories",
  "categories.open": "{n} open",
  "categories.volume": "{amount} volume",
  "categories.empty": "No categories yet.",
  "orders.title": "Your orders",
  "orders.empty": "No orders in this market yet.",
  "orders.signIn": "Sign in to see your orders.",
  "orders.status": "Status",
  "orders.status.open": "Open",
  "orders.status.pending": "Waiting for stop",
  "orders.status.filled": "Filled",
  "orders.status.cancelled": "Cancelled",
  "orders.status.rejected": "Rejected",
  "orders.status.expired": "Expired",
  "tx.title": "Transactions",
  "tx.empty": "No transactions yet.",
  "tx.unavailable": "Transactions are not available from this site.",
  "tx.signIn": "Sign in to see your transactions.",
  "tx.when": "When",
  "tx.type": "Type",
  "tx.market": "Market",
  "tx.amount": "Amount",
  "tx.type.allocation": "Received from the site",
  "tx.type.take_back": "Returned to the site",
  "tx.type.trade.buy": "Bought shares",
  "tx.type.trade.sell": "Sold shares",
  "tx.type.order.lock": "Order placed (locked)",
  "tx.type.order.refund": "Order released",
  "tx.type.payout": "Winnings paid",
  "tx.type.market.refund": "Market voided: refund",
  // ledger types, as the API sends them
  "tx.type.PARTNER_ALLOCATE": "Received from the site",
  "tx.type.PARTNER_DEALLOCATE": "Returned to the site",
  "tx.type.BUY_SHARE": "Bought shares",
  "tx.type.SELL_SHARE": "Sold shares",
  "tx.type.PAIR_REDEEM": "Redeemed a Yes/No pair",
  "tx.type.NEGRISK_SPLIT": "Bought a full set",
  "tx.type.NEGRISK_MERGE": "Sold a full set",
  "tx.type.LIMIT_LOCK": "Order placed (locked)",
  "tx.type.LIMIT_UNLOCK": "Order released",
  "tx.type.LIMIT_FILL_SETTLE": "Order filled",
  "tx.type.LIMIT_FILL_FEE": "Order fee",
  "tx.type.STOP_ESCROW_LOCK": "Stop order placed (locked)",
  "tx.type.STOP_ESCROW_UNLOCK": "Stop order released",
  "tx.type.RESOLUTION_PAYOUT": "Winnings paid",
  "tx.type.REFUND": "Refund",
  "tx.type.REVERSAL": "Reversed",
  "tx.type.FEE": "Fee",
  "tx.type.REWARD": "Reward",
  "tx.type.ADMIN_ADJUSTMENT": "Adjustment",
  "tx.filter": "Show",
  "tx.filter.all": "All",
  "tx.filter.trades": "Trades",
  "tx.filter.orders": "Orders",
  "tx.filter.payouts": "Payouts and refunds",
  "tx.filter.balance": "Balance",
  "card.chance": "{outcome} chance",
  "card.changeDay": "Change over the last day",
  "card.badge.new": "New",
  "card.badge.hoursLeft": "{h}h {m}m left",
  "card.badge.minutesLeft": "{m}m left",
  "card.badge.daysLeft": "{n} days left",
  "card.resolvedTo": "Resolved to {outcome}",
  "card.voided": "Voided: stakes refunded",
  "card.awaiting": "Trading closed · awaiting resolution",
  "card.watch": "Add to watchlist",
  "card.unwatch": "Remove from watchlist",
  "card.quickTrade": "Trade: {market}",
  "markets.sort.trending": "Trending",
  "markets.sort.highStakes": "High stakes",
  "markets.filter.endsWithin": "Ends within",
  "markets.filter.anyTime": "Any time",
  "markets.filter.days": "{n} days",
  "markets.filter.type": "Type",
  "markets.filter.anyType": "Any type",
  "markets.filter.binary": "Yes / No",
  "markets.filter.multiple": "Multiple outcomes",
  "markets.filter.minVolume": "Min volume",
  "markets.filter.anyVolume": "Any volume",
  "markets.filter.watchlist": "Watchlist",
  "markets.filter.reset": "Reset filters",
  "markets.layout": "Layout",
  "markets.layout.grid": "Grid",
  "markets.layout.table": "Table",
  "markets.watchEmpty": "Your watchlist is empty. Use the bookmark on a market to add it.",
  "markets.prev": "Previous",
  "markets.next": "Next",
  "markets.slide": "Market {n} of {total}",
  "markets.col.market": "Market",
  "markets.col.chance": "Leading",
  "markets.col.volume": "Volume",
  "markets.col.traders": "Traders",
  "markets.col.ends": "Ends",
  "market.endsIn": "Ends {when}",
  "market.change": "{change} this period",
  "market.pricing": "Pricing",
  "market.pricing.lmsr": "Market maker",
  "market.pricing.clob": "Order book",
  "market.pricing.hybrid": "Market maker + order book",
  "market.fees": "Fees",
  "market.fees.text": "Buy {buy} · sell {sell} · on winnings {win}",
  "market.spread": "Spread",
  "market.last": "Last",
  "market.total": "Total",
  "market.bookHint": "Pick a price to place a limit order there.",
  "market.trader": "Trader",
  "market.ago": "{when}",
  "trade.fee": "Fee (estimate)",
  "trade.toWin": "To win",
  "trade.roi": "Return if it wins",
  "trade.avgPrice": "Average price",
  "trade.amountSell": "Amount to receive ({unit})",
  "trade.amountOrder": "Order amount ({unit})",
  "trade.youReceive": "You receive",
  "trade.sharesToSell": "Shares sold",
  "trade.total": "Total",
  "trade.priceImpact": "Price impact",
  "trade.canReceive": "Your position pays up to {amount} now",
  "trade.v.sellMax": "Your position pays at most {amount} now.",
  "trade.v.tick": "Use whole cents from 1 to 99.",
  "trade.v.orderMin": "The amount is less than one share at this price.",
  "trade.v.locked": "Not enough balance: this order locks {amount} (price, 1% margin and fee).",
  "trade.quoteFailed": "No estimate right now.",
  "trade.quick": "Add {amount}",
  "trade.all": "All",
  "trade.receipt.title": "Order filled",
  "trade.receipt.placed": "Order placed",
  "trade.receipt.shares": "Shares",
  "trade.receipt.spent": "Spent",
  "trade.receipt.received": "Received",
  "trade.receipt.payout": "Pays {amount} if {outcome} wins",
  "trade.receipt.done": "Done",
  "portfolio.toWin": "To win",
  "portfolio.pnlPct": "P&L %",
  "portfolio.filter.open": "Open",
  "portfolio.filter.resolved": "Settled",
  "portfolio.filter.all": "All",
  "portfolio.search": "Search positions",
  "portfolio.status.won": "Won",
  "portfolio.status.lost": "Lost",
  "balance.changed": "{amount} since the last update",
  "notify.title": "Notifications",
  "notify.dismiss": "Dismiss",
  "notify.bought": "Bought {shares} shares",
  "notify.sold": "Sold {shares} shares",
  "notify.payout": "You won {amount}",
  "notify.allocated": "{amount} added to your balance",
  "notify.deallocated": "{amount} returned to the site",
  "notify.resolved": "Market resolved: {outcome} won",
  "notify.voided": "Market voided: stakes are refunded",
  "notify.paused": "Trading paused",
  "notify.resumed": "Trading resumed",
  "notify.orderPlaced": "Order placed",
  "notify.orderCancelled": "Order cancelled"
};
class le {
  constructor(t = {}) {
    this.dicts = { en: { ...Pt } };
    for (const [e, s] of Object.entries(t)) this.dicts[e] = { ...this.dicts[e] ?? {}, ...s };
  }
  /** "de-AT" -> de when strings for de were given; anything unknown -> en. */
  language(t) {
    const e = t.toLowerCase();
    if (this.dicts[e]) return e;
    const s = e.split("-")[0] ?? "en";
    return this.dicts[s] ? s : "en";
  }
  t(t, e, s) {
    const i = this.dicts[this.language(t)]?.[e] ?? this.dicts.en?.[e] ?? Pt[e] ?? e;
    return s ? i.replace(/\{(\w+)\}/g, (r, a) => a in s ? String(s[a]) : r) : i;
  }
}
class de {
  constructor(t, e) {
    this.source = null, this.listeners = /* @__PURE__ */ new Set(), this.url = t;
    const s = globalThis.EventSource;
    this.make = e ?? (s ? (i) => new s(i, { withCredentials: !0 }) : null);
  }
  /** True when events are configured and the browser can receive them. */
  get enabled() {
    return !!this.url && !!this.make;
  }
  /** Listens; the connection opens with the first listener and closes after the last. */
  on(t) {
    return this.listeners.add(t), !this.source && this.enabled && this.open(), () => {
      this.listeners.delete(t), this.listeners.size === 0 && this.close();
    };
  }
  /** Delivers an event as if it came from the server (tests, or a partner's own sources). */
  dispatch(t) {
    for (const e of [...this.listeners])
      try {
        e(t);
      } catch (s) {
        console.error("[predyx] event listener failed", s);
      }
  }
  close() {
    this.source?.close(), this.source = null;
  }
  open() {
    this.source = this.make(this.url), this.source.addEventListener("predyx", (t) => {
      try {
        const e = JSON.parse(String(t.data));
        e && typeof e.type == "string" && this.dispatch({ ...e, data: e.data ?? {} });
      } catch {
      }
    });
  }
}
const q = (o) => typeof o.data.externalUserId == "string", P = (o) => o.type.startsWith("market.") && typeof o.data.marketId == "string" ? o.data.marketId : null, ce = "https://stream.predyx.com", Ot = /^pub_[0-9a-f]{24}$/, Lt = /^[0-9a-f-]{36}$/i, st = 50, he = 25;
class ue {
  constructor(t, e = {}) {
    this.api = t, this.o = e, this.subs = /* @__PURE__ */ new Map(), this.last = /* @__PURE__ */ new Map(), this.waiting = /* @__PURE__ */ new Map(), this.batchTimer = null, this.pollTimer = null, this.socket = null, this.allLive = !1, this.modeListeners = /* @__PURE__ */ new Set(), this.onVisibility = () => {
      typeof document < "u" && !document.hidden && this.schedulePoll(0);
    }, this.currentMode = this.idleMode, e.publishableKey && !Ot.test(e.publishableKey) && console.warn("[predyx] publishableKey should look like pub_ followed by 24 hex characters"), typeof document < "u" && document.addEventListener("visibilitychange", this.onVisibility);
  }
  get canStream() {
    return !!this.o.io && !!this.o.publishableKey && Ot.test(this.o.publishableKey);
  }
  get mode() {
    return this.currentMode;
  }
  onMode(t) {
    return this.modeListeners.add(t), () => this.modeListeners.delete(t);
  }
  /** The last price seen for a market (bulk read or stream), if any. */
  peek(t) {
    return this.last.get(t)?.prices ?? null;
  }
  /**
   * A market's current prices: from the feed when it is followed live or was read a moment ago,
   * otherwise in the next bulk request together with every other market asked for meanwhile.
   */
  get(t) {
    if (!Lt.test(t)) return Promise.reject(new Error("invalid market id"));
    const e = this.last.get(t), s = e && (this.isLive(t) || Date.now() - e.at < (this.o.cacheMs ?? 5e3));
    return e && s ? Promise.resolve(e.prices) : new Promise((i, r) => {
      const a = this.waiting.get(t) ?? [];
      a.push({ resolve: i, reject: r }), this.waiting.set(t, a), this.batchTimer || (this.batchTimer = setTimeout(() => {
        this.flushWaiting();
      }, he));
    });
  }
  /** Prices read elsewhere (e.g. a page of markets): shared with every element. */
  seed(t) {
    for (const e of t) this.deliver(e, !1);
  }
  /**
   * Follow a market's prices; returns an unsubscribe function. `onTrade` / `onBook` also join the
   * market's own room (only the market page needs those).
   */
  subscribe(t, e, s = {}) {
    if (!Lt.test(t)) return () => {
    };
    let i = this.subs.get(t);
    i || (i = { prices: /* @__PURE__ */ new Set(), trades: /* @__PURE__ */ new Set(), book: /* @__PURE__ */ new Set(), joined: !1 }, this.subs.set(t, i)), i.prices.add(e), s.onTrade && i.trades.add(s.onTrade), s.onBook && i.book.add(s.onBook);
    const r = this.last.get(t);
    return r ? e(r.prices) : this.get(t).catch(() => {
    }), this.canStream && (this.ensureSocket(), this.socket?.connected && this.needsRoom(i) && !i.joined && this.join(t)), this.schedulePoll(this.o.pollMs ?? 1e4), () => {
      const a = this.subs.get(t);
      a && (a.prices.delete(e), s.onTrade && a.trades.delete(s.onTrade), s.onBook && a.book.delete(s.onBook), a.joined && !this.needsRoom(a) && (a.joined = !1, this.socket?.emit("unsubscribe", { marketId: t })), a.prices.size === 0 && a.trades.size === 0 && a.book.size === 0 && (this.subs.delete(t), this.subs.size === 0 && this.closeSocket()));
    };
  }
  /** Stops everything (tests, page teardown). */
  close() {
    this.pollTimer && clearTimeout(this.pollTimer), this.batchTimer && clearTimeout(this.batchTimer), this.pollTimer = this.batchTimer = null, this.subs.clear(), this.closeSocket(), typeof document < "u" && document.removeEventListener("visibilitychange", this.onVisibility);
  }
  isLive(t) {
    return this.allLive || !!this.subs.get(t)?.joined;
  }
  needsRoom(t) {
    return t.trades.size > 0 || t.book.size > 0;
  }
  deliver(t, e) {
    if (!t?.marketId) return;
    const s = this.last.get(t.marketId)?.prices, i = e && s ? pe(t, s) : t;
    if (this.last.set(t.marketId, { prices: i, at: Date.now() }), this.last.size > 2e3) {
      const a = Date.now() - 6e4;
      for (const [l, d] of this.last) d.at < a && !this.subs.has(l) && this.last.delete(l);
    }
    this.subs.get(t.marketId)?.prices.forEach((a) => a(i));
    const r = this.waiting.get(t.marketId);
    r && (this.waiting.delete(t.marketId), r.forEach((a) => a.resolve(i)));
  }
  async flushWaiting() {
    this.batchTimer = null;
    const t = [...this.waiting.keys()];
    for (let e = 0; e < t.length; e += st) {
      const s = t.slice(e, e + st);
      try {
        const { prices: i } = await this.api.pricesMany(s);
        for (const r of i) this.deliver(r, !1);
        for (const r of s) {
          const a = this.waiting.get(r);
          a && (this.waiting.delete(r), a.forEach((l) => l.reject(new Error("not found"))));
        }
      } catch (i) {
        for (const r of s) {
          const a = this.waiting.get(r);
          this.waiting.delete(r), a?.forEach((l) => l.reject(i));
        }
      }
    }
  }
  // ------------------------------------------------------------------ socket
  ensureSocket() {
    if (this.socket || !this.o.io || !this.o.publishableKey) return;
    const t = (this.o.url || ce).replace(/\/+$/, ""), e = this.o.io(`${t}/partner`, {
      path: "/v1/stream/",
      transports: ["websocket"],
      query: { key: this.o.publishableKey },
      // The stream limits handshakes per IP; keep socket.io's backoff gentle.
      reconnectionDelay: 2e3,
      reconnectionDelayMax: 3e4
    });
    this.socket = e, e.on("connect", () => {
      e.emit("subscribe", { all: !0 }, (i) => {
        if (this.socket !== e || !i?.ok) return;
        this.allLive = !0, this.setMode("live");
        const r = [...this.subs.keys()];
        if (r.length) for (const a of r) this.get(a).catch(() => {
        });
      });
      for (const [i, r] of this.subs) this.needsRoom(r) && this.join(i);
    }), e.on("price", (i) => this.deliver(i, !0)), e.on("trade", (i) => this.subs.get(i?.marketId)?.trades.forEach((r) => r(i))), e.on("book", (i) => this.subs.get(i?.marketId)?.book.forEach((r) => r(i)));
    const s = () => {
      this.allLive = !1;
      for (const i of this.subs.values()) i.joined = !1;
      this.setMode("polling"), this.schedulePoll(0);
    };
    e.on("disconnect", (i) => {
      s(), i === "io server disconnect" && setTimeout(() => this.socket === e && e.connect?.(), 2e3);
    }), e.on("connect_error", s), e.on("stream.error", s);
  }
  join(t) {
    const e = this.socket;
    e && e.emit("subscribe", { marketId: t }, (s) => {
      const i = this.subs.get(t);
      i && s?.ok && (i.joined = !0, s.prices && this.deliver(s.prices, !1), this.setMode("live"));
    });
  }
  closeSocket() {
    const t = this.socket;
    this.socket = null, this.allLive = !1, t?.disconnect(), this.setMode(this.idleMode);
  }
  /** Mode while nothing is live on the socket. */
  get idleMode() {
    return this.canStream || (this.o.pollMs ?? 1e4) > 0 ? "polling" : "off";
  }
  setMode(t) {
    t !== this.currentMode && (this.currentMode = t, this.modeListeners.forEach((e) => e(t)));
  }
  // ------------------------------------------------------------------ polling
  /** One timer for every followed market that is not live: polled together in bulk. */
  schedulePoll(t) {
    const e = this.o.pollMs ?? 1e4;
    if (!(e <= 0)) {
      if (this.pollTimer) {
        if (t > 0) return;
        clearTimeout(this.pollTimer);
      }
      this.pollTimer = setTimeout(async () => {
        this.pollTimer = null;
        const s = [...this.subs.keys()].filter((i) => !this.isLive(i));
        if (s.length) {
          if (typeof document > "u" || !document.hidden)
            for (let i = 0; i < s.length; i += st)
              try {
                const { prices: r } = await this.api.pricesMany(s.slice(i, i + st));
                for (const a of r) this.isLive(a.marketId) || this.deliver(a, !1);
              } catch {
              }
          this.schedulePoll(e);
        }
      }, t);
    }
  }
}
function pe(o, t) {
  const e = new Map(t.outcomes.map((s) => [s.outcomeId, s]));
  return {
    ...t,
    ...o,
    volumeSats: o.volumeSats ?? t.volumeSats,
    traderCount: o.traderCount ?? t.traderCount,
    outcomes: o.outcomes.map((s) => {
      const i = e.get(s.outcomeId);
      return i ? { change1h: i.change1h, change1d: i.change1d, high1d: i.high1d, low1d: i.low1d, ...s } : s;
    })
  };
}
const Qt = 12, me = 8;
function it(o, t) {
  const e = typeof o == "number" ? fe(o) : o.trim(), s = /^(\d{1,18})(?:\.(\d{1,18}))?$/.exec(e);
  if (!s) throw new Error(`${t} must be a non-negative decimal`);
  const i = s[2] ?? "";
  return { n: BigInt(s[1] + i), scale: i.length };
}
function fe(o) {
  if (!Number.isFinite(o) || o < 0) throw new Error("rate must be a non-negative finite number");
  return o.toFixed(Qt).replace(/\.?0+$/, "");
}
function mt(o, t, e) {
  let s = o, i = t;
  i > e && (s = s / 10n ** BigInt(i - e), i = e);
  const r = s.toString().padStart(i + 1, "0"), a = r.slice(0, r.length - i), l = i ? r.slice(r.length - i).replace(/0+$/, "") : "";
  return l ? `${a}.${l}` : a;
}
class ge {
  code;
  decimals;
  source;
  cacheMs;
  now;
  cached = null;
  constructor(t) {
    if (!/^[A-Za-z0-9]{1,10}$/.test(t.code)) throw new Error("code must be 1-10 letters or digits");
    this.code = t.code.toUpperCase(), this.decimals = Math.max(0, Math.min(8, Math.floor(t.decimals ?? 0))), this.source = t.satsPerUnit, this.cacheMs = t.cacheMs ?? 3e4, this.now = t.now ?? Date.now, typeof t.satsPerUnit != "function" && (this.cached = { rate: this.checkRate(t.satsPerUnit), at: 1 / 0 });
  }
  /** The rate in force (sats per unit), as a decimal string. */
  async rate() {
    if (this.cached && (this.cached.at === 1 / 0 || this.now() - this.cached.at < this.cacheMs)) return this.cached.rate;
    const t = await this.source(), e = this.checkRate(t);
    return this.cached = { rate: e, at: this.now() }, e;
  }
  /** A user amount in the unit -> whole sats (rounded down) and the `display` record for the call. */
  async toSats(t) {
    const e = await this.rate(), s = it(t, "amount"), i = it(e, "rate");
    return { amountSats: (s.n * i.n / 10n ** BigInt(s.scale + i.scale)).toString(), display: { unit: this.code, amount: mt(s.n, s.scale, me), satsPerUnit: e } };
  }
  /** Sats -> the unit, rounded down to the unit's decimals. */
  async fromSats(t) {
    const e = await this.rate(), s = BigInt(typeof t == "number" ? Math.trunc(t) : t), i = it(e, "rate"), r = s * 10n ** BigInt(i.scale + this.decimals) / i.n;
    return mt(r, this.decimals, this.decimals);
  }
  checkRate(t) {
    const e = it(t, "satsPerUnit");
    if (e.n === 0n) throw new Error("satsPerUnit must be positive");
    return mt(e.n, e.scale, Qt);
  }
}
const be = 1n, ve = /^(-)?(\d+)(?:\.(\d+))?$/;
function ot(o) {
  const t = ve.exec(o.trim());
  if (!t) throw new Error(`not a decimal: ${o}`);
  const e = t[3] ?? "", s = BigInt((t[2] ?? "0") + e);
  return { n: t[1] ? -s : s, scale: e.length };
}
function Jt(o, t) {
  const e = o < 0n, s = (e ? -o : o).toString().padStart(t + 1, "0"), i = s.slice(0, s.length - t), r = t ? `.${s.slice(s.length - t)}` : "";
  return `${e ? "-" : ""}${i}${r}`;
}
class xt {
  constructor(t = {}) {
    const e = (t.code ?? "SAT").toUpperCase();
    this.isSats = e === "SAT" || e === "SATS", this.code = this.isSats ? "SAT" : e, this.du = new ge({
      code: this.code,
      decimals: this.isSats ? 0 : t.decimals,
      satsPerUnit: this.isSats ? 1 : t.satsPerUnit ?? 1,
      cacheMs: t.cacheMs
    }), this.decimals = this.du.decimals, this.symbol = t.symbol ?? null, this.position = t.position ?? (t.symbol ? "prefix" : "suffix");
    const s = this.isSats ? 1 : t.satsPerUnit ?? 1;
    this.rateStr = typeof s == "function" ? null : typeof s == "number" ? s.toFixed(12).replace(/\.?0+$/, "") : s.trim();
  }
  /** The rate is known (fixed, or fetched with refresh()). */
  get ready() {
    return this.rateStr !== null;
  }
  /** Sats per unit currently used for display. */
  get rate() {
    return this.rateStr;
  }
  /** Reads the rate through the SDK (fixed or cached partner source). Call before rendering. */
  async refresh() {
    return this.rateStr = await this.du.rate(), this.rateStr;
  }
  /**
   * Sats -> unit amount as a plain decimal string with `decimals` places (rounded towards zero),
   * same result as the SDK's `DisplayUnit.fromSats` for non-negative amounts; negative amounts
   * (profit and loss) keep their sign.
   */
  fromSats(t) {
    const e = typeof t == "bigint" ? t : BigInt(typeof t == "number" ? Math.trunc(t) : t);
    if (this.isSats) return e.toString();
    if (this.rateStr === null) throw new Error("unit rate not loaded: call refresh() first");
    const s = ot(this.rateStr), i = e < 0n, r = (i ? -e : e) * 10n ** BigInt(s.scale + this.decimals) / s.n;
    return Jt(i ? -r : r, this.decimals);
  }
  /**
   * Same rule as toSats, synchronous, for live form validation and estimates. Null if the input
   * is not a non-negative decimal or the rate is not loaded. Orders use the SDK's toSats.
   */
  toSatsSync(t) {
    const e = t.trim();
    if (!/^\d+(\.\d+)?$/.test(e) || this.rateStr === null) return null;
    const s = ot(e), i = ot(this.rateStr);
    return s.n * i.n / 10n ** BigInt(s.scale + i.scale);
  }
  /** A user's amount in the unit -> whole sats (rounded down), via the SDK. */
  async toSats(t) {
    const e = t.trim();
    if (!/^\d+(\.\d+)?$/.test(e)) throw new Error("invalid amount");
    return this.isSats ? e.split(".")[0] ?? "0" : (await this.du.toSats(e)).amountSats;
  }
  /**
   * Shares (fractional) x price (0..1) -> whole sats, rounded down. Used for estimates: cost of a
   * limit buy, value of a position, payout if the outcome wins (price 1).
   */
  static sharesValueSats(t, e = 1) {
    return !Number.isFinite(t) || !Number.isFinite(e) || t <= 0 || e <= 0 ? 0n : BigInt(Math.round(t * 1e6)) * BigInt(Math.round(e * 1e6)) * be / 1000000000000n;
  }
}
let N = {}, A = null, ye = 0;
const vt = /* @__PURE__ */ new Set();
function ke() {
  return (typeof document < "u" ? document.documentElement.lang : "") || "en";
}
function Gt(o, t) {
  const e = o.api instanceof lt ? o.api : new lt({ ...o.api ?? {}, baseUrl: o.baseUrl ?? o.api?.baseUrl });
  return t?.feed.close(), t?.events.close(), {
    api: e,
    unit: new xt(o.unit),
    i18n: new le(o.strings),
    feed: new ue(e, o.stream),
    locale: o.locale ?? ke(),
    theme: o.theme ?? null,
    minTradeSats: BigInt(Math.max(1, Math.floor(o.minTradeSats ?? 100))),
    priceFormat: o.priceFormat === "cents" ? "cents" : "percent",
    events: new de(o.events === !0 ? `${e.baseUrl.replace(/\/+$/, "")}/events` : o.events && typeof o.events == "object" ? o.events.url : null),
    version: ++ye
  };
}
function $e(o) {
  return N = {
    ...N,
    ...o,
    strings: o.strings ? { ...N.strings ?? {}, ...o.strings } : N.strings
  }, A = Gt(N, A), vt.forEach((t) => t(A)), A;
}
function Nt() {
  return A || (A = Gt(N, null)), A;
}
function xe(o) {
  return vt.add(o), () => vt.delete(o);
}
function _s() {
  A?.feed.close(), A?.events.close(), N = {}, A = null;
}
const Rt = /* @__PURE__ */ new Map();
function W(o, t = {}) {
  const e = `${o}|${JSON.stringify(t)}`;
  let s = Rt.get(e);
  return s || (s = new Intl.NumberFormat(o, t), Rt.set(e, s)), s;
}
function we(o) {
  return W(o).formatToParts(1.5).find((t) => t.type === "decimal")?.value ?? ".";
}
function Se(o, t, e = {}) {
  const { n: s, scale: i } = ot(o), r = e.maxDecimals ?? i;
  let a = s, l = i;
  l > r && (a = a / 10n ** BigInt(l - r), l = r);
  const d = Jt(a, l), c = d.startsWith("-"), [u = "0", m = ""] = (c ? d.slice(1) : d).split(".");
  let f = m.replace(/0+$/, "");
  const p = e.minDecimals ?? 0;
  f.length < p && (f = f.padEnd(p, "0"));
  const v = W(t).format(BigInt(u)), g = /^0*$/.test(u) && /^0*$/.test(f);
  return `${c && !g ? "−" : ""}${v}${f ? we(t) + f : ""}`;
}
function Ie(o, t, e, s = {}) {
  const i = t.fromSats(o);
  let r;
  s.compact && Math.abs(Number(i)) >= 1e4 ? r = W(e, { notation: "compact", maximumFractionDigits: 1 }).format(Number(i)) : r = Se(i, e, { minDecimals: t.decimals, maxDecimals: t.decimals });
  const a = s.signed && /[1-9]/.test(i) && !i.startsWith("-") ? "+" : "";
  if (t.isSats) return `${a}${r} ${s.satsLabel ?? "sats"}`;
  const l = t.symbol ?? t.code;
  if (t.position === "prefix") {
    const d = r.startsWith("−");
    return `${d ? "−" : a}${l}${t.symbol ? "" : " "}${d ? r.slice(1) : r}`;
  }
  return `${a}${r} ${l}`;
}
function yt(o, t, e = "percent") {
  if (o == null || !Number.isFinite(o)) return "—";
  const s = o * 100, i = s > 0 && s < 1 || s > 99 && s < 100 ? 1 : 0;
  return e === "cents" ? `${W(t, { minimumFractionDigits: 0, maximumFractionDigits: i }).format(s)}¢` : W(t, { style: "percent", minimumFractionDigits: 0, maximumFractionDigits: i }).format(o);
}
function Te(o, t) {
  return o == null || !Number.isFinite(o) ? "—" : W(t, { maximumFractionDigits: 2 }).format(o);
}
function Ee(o, t, e = !1) {
  if (!o) return "—";
  const s = new Date(o);
  return Number.isNaN(s.getTime()) ? "—" : new Intl.DateTimeFormat(t, e ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(s);
}
function _e(o, t, e = Date.now()) {
  if (!o) return "—";
  const s = new Date(o).getTime();
  if (Number.isNaN(s)) return "—";
  const i = (s - e) / 1e3, r = new Intl.RelativeTimeFormat(t, { numeric: "auto" }), a = Math.abs(i);
  return a < 3600 ? r.format(Math.round(i / 60), "minute") : a < 86400 ? r.format(Math.round(i / 3600), "hour") : a < 86400 * 45 ? r.format(Math.round(i / 86400), "day") : a < 86400 * 365 ? r.format(Math.round(i / (86400 * 30)), "month") : r.format(Math.round(i / (86400 * 365)), "year");
}
function As(o) {
  const t = o.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const e = Number(t) / 100;
  return e > 0 && e < 1 ? Math.round(e * 1e4) / 1e4 : null;
}
const Ae = {
  primary: "--predyx-color-primary",
  onPrimary: "--predyx-color-on-primary",
  background: "--predyx-color-bg",
  surface: "--predyx-color-surface",
  surfaceAlt: "--predyx-color-surface-alt",
  text: "--predyx-color-text",
  muted: "--predyx-color-muted",
  border: "--predyx-color-border",
  positive: "--predyx-color-positive",
  negative: "--predyx-color-negative",
  warning: "--predyx-color-warning",
  focus: "--predyx-color-focus",
  radius: "--predyx-radius",
  fontFamily: "--predyx-font-family",
  fontMono: "--predyx-font-mono",
  fontSize: "--predyx-font-size",
  space: "--predyx-space"
};
function Zt(o) {
  if (!o) return null;
  const t = o.trim();
  if (t === "light" || t === "dark" || t === "auto") return t;
  if (t.startsWith("{"))
    try {
      const e = JSON.parse(t);
      if (e && typeof e == "object" && !Array.isArray(e)) return e;
    } catch {
      console.warn("[predyx] theme attribute is not valid JSON");
    }
  return null;
}
const Ut = /^[#(),.%\w\s"'-]{1,200}$/;
function Me(o) {
  const t = {};
  for (const [e, s] of Object.entries(Ae)) {
    const i = o[e];
    typeof i == "string" && Ut.test(i) && !/url\s*\(/i.test(i) && (t[s] = i);
  }
  return (o.chart ?? []).slice(0, 8).forEach((e, s) => {
    typeof e == "string" && Ut.test(e) && (t[`--predyx-chart-${s + 1}`] = e);
  }), t;
}
function Ce(o) {
  return o ? typeof o == "string" ? o : o.mode ?? "light" : "light";
}
const Pe = /* @__PURE__ */ new Set(["filled", "cancelled", "canceled", "rejected", "expired", "failed", "settled", "completed"]), kt = (o) => o.type !== "market" && !Pe.has(o.status.toLowerCase());
const nt = globalThis, wt = nt.ShadowRoot && (nt.ShadyCSS === void 0 || nt.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, St = /* @__PURE__ */ Symbol(), Bt = /* @__PURE__ */ new WeakMap();
let Xt = class {
  constructor(t, e, s) {
    if (this._$cssResult$ = !0, s !== St) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = e;
  }
  get styleSheet() {
    let t = this.o;
    const e = this.t;
    if (wt && t === void 0) {
      const s = e !== void 0 && e.length === 1;
      s && (t = Bt.get(e)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), s && Bt.set(e, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const Oe = (o) => new Xt(typeof o == "string" ? o : o + "", void 0, St), x = (o, ...t) => {
  const e = o.length === 1 ? o[0] : t.reduce((s, i, r) => s + ((a) => {
    if (a._$cssResult$ === !0) return a.cssText;
    if (typeof a == "number") return a;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + a + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + o[r + 1], o[0]);
  return new Xt(e, o, St);
}, Le = (o, t) => {
  if (wt) o.adoptedStyleSheets = t.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
  else for (const e of t) {
    const s = document.createElement("style"), i = nt.litNonce;
    i !== void 0 && s.setAttribute("nonce", i), s.textContent = e.cssText, o.appendChild(s);
  }
}, zt = wt ? (o) => o : (o) => o instanceof CSSStyleSheet ? ((t) => {
  let e = "";
  for (const s of t.cssRules) e += s.cssText;
  return Oe(e);
})(o) : o;
const { is: Ne, defineProperty: Re, getOwnPropertyDescriptor: Ue, getOwnPropertyNames: Be, getOwnPropertySymbols: ze, getPrototypeOf: qe } = Object, ut = globalThis, qt = ut.trustedTypes, De = qt ? qt.emptyScript : "", He = ut.reactiveElementPolyfillSupport, J = (o, t) => o, $t = { toAttribute(o, t) {
  switch (t) {
    case Boolean:
      o = o ? De : null;
      break;
    case Object:
    case Array:
      o = o == null ? o : JSON.stringify(o);
  }
  return o;
}, fromAttribute(o, t) {
  let e = o;
  switch (t) {
    case Boolean:
      e = o !== null;
      break;
    case Number:
      e = o === null ? null : Number(o);
      break;
    case Object:
    case Array:
      try {
        e = JSON.parse(o);
      } catch {
        e = null;
      }
  }
  return e;
} }, te = (o, t) => !Ne(o, t), Dt = { attribute: !0, type: String, converter: $t, reflect: !1, useDefault: !1, hasChanged: te };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), ut.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let D = class extends HTMLElement {
  static addInitializer(t) {
    this._$Ei(), (this.l ??= []).push(t);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t, e = Dt) {
    if (e.state && (e.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(t) && ((e = Object.create(e)).wrapped = !0), this.elementProperties.set(t, e), !e.noAccessor) {
      const s = /* @__PURE__ */ Symbol(), i = this.getPropertyDescriptor(t, s, e);
      i !== void 0 && Re(this.prototype, t, i);
    }
  }
  static getPropertyDescriptor(t, e, s) {
    const { get: i, set: r } = Ue(this.prototype, t) ?? { get() {
      return this[e];
    }, set(a) {
      this[e] = a;
    } };
    return { get: i, set(a) {
      const l = i?.call(this);
      r?.call(this, a), this.requestUpdate(t, l, s);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? Dt;
  }
  static _$Ei() {
    if (this.hasOwnProperty(J("elementProperties"))) return;
    const t = qe(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(J("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(J("properties"))) {
      const e = this.properties, s = [...Be(e), ...ze(e)];
      for (const i of s) this.createProperty(i, e[i]);
    }
    const t = this[Symbol.metadata];
    if (t !== null) {
      const e = litPropertyMetadata.get(t);
      if (e !== void 0) for (const [s, i] of e) this.elementProperties.set(s, i);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [e, s] of this.elementProperties) {
      const i = this._$Eu(e, s);
      i !== void 0 && this._$Eh.set(i, e);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(t) {
    const e = [];
    if (Array.isArray(t)) {
      const s = new Set(t.flat(1 / 0).reverse());
      for (const i of s) e.unshift(zt(i));
    } else t !== void 0 && e.push(zt(t));
    return e;
  }
  static _$Eu(t, e) {
    const s = e.attribute;
    return s === !1 ? void 0 : typeof s == "string" ? s : typeof t == "string" ? t.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((t) => this.enableUpdating = t), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((t) => t(this));
  }
  addController(t) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(t), this.renderRoot !== void 0 && this.isConnected && t.hostConnected?.();
  }
  removeController(t) {
    this._$EO?.delete(t);
  }
  _$E_() {
    const t = /* @__PURE__ */ new Map(), e = this.constructor.elementProperties;
    for (const s of e.keys()) this.hasOwnProperty(s) && (t.set(s, this[s]), delete this[s]);
    t.size > 0 && (this._$Ep = t);
  }
  createRenderRoot() {
    const t = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return Le(t, this.constructor.elementStyles), t;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((t) => t.hostConnected?.());
  }
  enableUpdating(t) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((t) => t.hostDisconnected?.());
  }
  attributeChangedCallback(t, e, s) {
    this._$AK(t, s);
  }
  _$ET(t, e) {
    const s = this.constructor.elementProperties.get(t), i = this.constructor._$Eu(t, s);
    if (i !== void 0 && s.reflect === !0) {
      const r = (s.converter?.toAttribute !== void 0 ? s.converter : $t).toAttribute(e, s.type);
      this._$Em = t, r == null ? this.removeAttribute(i) : this.setAttribute(i, r), this._$Em = null;
    }
  }
  _$AK(t, e) {
    const s = this.constructor, i = s._$Eh.get(t);
    if (i !== void 0 && this._$Em !== i) {
      const r = s.getPropertyOptions(i), a = typeof r.converter == "function" ? { fromAttribute: r.converter } : r.converter?.fromAttribute !== void 0 ? r.converter : $t;
      this._$Em = i;
      const l = a.fromAttribute(e, r.type);
      this[i] = l ?? this._$Ej?.get(i) ?? l, this._$Em = null;
    }
  }
  requestUpdate(t, e, s, i = !1, r) {
    if (t !== void 0) {
      const a = this.constructor;
      if (i === !1 && (r = this[t]), s ??= a.getPropertyOptions(t), !((s.hasChanged ?? te)(r, e) || s.useDefault && s.reflect && r === this._$Ej?.get(t) && !this.hasAttribute(a._$Eu(t, s)))) return;
      this.C(t, e, s);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(t, e, { useDefault: s, reflect: i, wrapped: r }, a) {
    s && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t) && (this._$Ej.set(t, a ?? e ?? this[t]), r !== !0 || a !== void 0) || (this._$AL.has(t) || (this.hasUpdated || s || (e = void 0), this._$AL.set(t, e)), i === !0 && this._$Em !== t && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t));
  }
  async _$EP() {
    this.isUpdatePending = !0;
    try {
      await this._$ES;
    } catch (e) {
      Promise.reject(e);
    }
    const t = this.scheduleUpdate();
    return t != null && await t, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [i, r] of this._$Ep) this[i] = r;
        this._$Ep = void 0;
      }
      const s = this.constructor.elementProperties;
      if (s.size > 0) for (const [i, r] of s) {
        const { wrapped: a } = r, l = this[i];
        a !== !0 || this._$AL.has(i) || l === void 0 || this.C(i, void 0, r, l);
      }
    }
    let t = !1;
    const e = this._$AL;
    try {
      t = this.shouldUpdate(e), t ? (this.willUpdate(e), this._$EO?.forEach((s) => s.hostUpdate?.()), this.update(e)) : this._$EM();
    } catch (s) {
      throw t = !1, this._$EM(), s;
    }
    t && this._$AE(e);
  }
  willUpdate(t) {
  }
  _$AE(t) {
    this._$EO?.forEach((e) => e.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(t)), this.updated(t);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(t) {
    return !0;
  }
  update(t) {
    this._$Eq &&= this._$Eq.forEach((e) => this._$ET(e, this[e])), this._$EM();
  }
  updated(t) {
  }
  firstUpdated(t) {
  }
};
D.elementStyles = [], D.shadowRootOptions = { mode: "open" }, D[J("elementProperties")] = /* @__PURE__ */ new Map(), D[J("finalized")] = /* @__PURE__ */ new Map(), He?.({ ReactiveElement: D }), (ut.reactiveElementVersions ??= []).push("2.1.2");
const It = globalThis, Ht = (o) => o, dt = It.trustedTypes, Ft = dt ? dt.createPolicy("lit-html", { createHTML: (o) => o }) : void 0, ee = "$lit$", C = `lit$${Math.random().toFixed(9).slice(2)}$`, se = "?" + C, Fe = `<${se}>`, B = document, Z = () => B.createComment(""), X = (o) => o === null || typeof o != "object" && typeof o != "function", Tt = Array.isArray, je = (o) => Tt(o) || typeof o?.[Symbol.iterator] == "function", ft = `[ 	
\f\r]`, Y = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, jt = /-->/g, Wt = />/g, L = RegExp(`>|${ft}(?:([^\\s"'>=/]+)(${ft}*=${ft}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), Kt = /'/g, Vt = /"/g, ie = /^(?:script|style|textarea|title)$/i, re = (o) => (t, ...e) => ({ _$litType$: o, strings: t, values: e }), n = re(1), H = re(2), K = /* @__PURE__ */ Symbol.for("lit-noChange"), h = /* @__PURE__ */ Symbol.for("lit-nothing"), Yt = /* @__PURE__ */ new WeakMap(), R = B.createTreeWalker(B, 129);
function ae(o, t) {
  if (!Tt(o) || !o.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return Ft !== void 0 ? Ft.createHTML(t) : t;
}
const We = (o, t) => {
  const e = o.length - 1, s = [];
  let i, r = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", a = Y;
  for (let l = 0; l < e; l++) {
    const d = o[l];
    let c, u, m = -1, f = 0;
    for (; f < d.length && (a.lastIndex = f, u = a.exec(d), u !== null); ) f = a.lastIndex, a === Y ? u[1] === "!--" ? a = jt : u[1] !== void 0 ? a = Wt : u[2] !== void 0 ? (ie.test(u[2]) && (i = RegExp("</" + u[2], "g")), a = L) : u[3] !== void 0 && (a = L) : a === L ? u[0] === ">" ? (a = i ?? Y, m = -1) : u[1] === void 0 ? m = -2 : (m = a.lastIndex - u[2].length, c = u[1], a = u[3] === void 0 ? L : u[3] === '"' ? Vt : Kt) : a === Vt || a === Kt ? a = L : a === jt || a === Wt ? a = Y : (a = L, i = void 0);
    const p = a === L && o[l + 1].startsWith("/>") ? " " : "";
    r += a === Y ? d + Fe : m >= 0 ? (s.push(c), d.slice(0, m) + ee + d.slice(m) + C + p) : d + C + (m === -2 ? l : p);
  }
  return [ae(o, r + (o[e] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), s];
};
class tt {
  constructor({ strings: t, _$litType$: e }, s) {
    let i;
    this.parts = [];
    let r = 0, a = 0;
    const l = t.length - 1, d = this.parts, [c, u] = We(t, e);
    if (this.el = tt.createElement(c, s), R.currentNode = this.el.content, e === 2 || e === 3) {
      const m = this.el.content.firstChild;
      m.replaceWith(...m.childNodes);
    }
    for (; (i = R.nextNode()) !== null && d.length < l; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const m of i.getAttributeNames()) if (m.endsWith(ee)) {
          const f = u[a++], p = i.getAttribute(m).split(C), v = /([.?@])?(.*)/.exec(f);
          d.push({ type: 1, index: r, name: v[2], strings: p, ctor: v[1] === "." ? Ve : v[1] === "?" ? Ye : v[1] === "@" ? Qe : pt }), i.removeAttribute(m);
        } else m.startsWith(C) && (d.push({ type: 6, index: r }), i.removeAttribute(m));
        if (ie.test(i.tagName)) {
          const m = i.textContent.split(C), f = m.length - 1;
          if (f > 0) {
            i.textContent = dt ? dt.emptyScript : "";
            for (let p = 0; p < f; p++) i.append(m[p], Z()), R.nextNode(), d.push({ type: 2, index: ++r });
            i.append(m[f], Z());
          }
        }
      } else if (i.nodeType === 8) if (i.data === se) d.push({ type: 2, index: r });
      else {
        let m = -1;
        for (; (m = i.data.indexOf(C, m + 1)) !== -1; ) d.push({ type: 7, index: r }), m += C.length - 1;
      }
      r++;
    }
  }
  static createElement(t, e) {
    const s = B.createElement("template");
    return s.innerHTML = t, s;
  }
}
function V(o, t, e = o, s) {
  if (t === K) return t;
  let i = s !== void 0 ? e._$Co?.[s] : e._$Cl;
  const r = X(t) ? void 0 : t._$litDirective$;
  return i?.constructor !== r && (i?._$AO?.(!1), r === void 0 ? i = void 0 : (i = new r(o), i._$AT(o, e, s)), s !== void 0 ? (e._$Co ??= [])[s] = i : e._$Cl = i), i !== void 0 && (t = V(o, i._$AS(o, t.values), i, s)), t;
}
class Ke {
  constructor(t, e) {
    this._$AV = [], this._$AN = void 0, this._$AD = t, this._$AM = e;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(t) {
    const { el: { content: e }, parts: s } = this._$AD, i = (t?.creationScope ?? B).importNode(e, !0);
    R.currentNode = i;
    let r = R.nextNode(), a = 0, l = 0, d = s[0];
    for (; d !== void 0; ) {
      if (a === d.index) {
        let c;
        d.type === 2 ? c = new et(r, r.nextSibling, this, t) : d.type === 1 ? c = new d.ctor(r, d.name, d.strings, this, t) : d.type === 6 && (c = new Je(r, this, t)), this._$AV.push(c), d = s[++l];
      }
      a !== d?.index && (r = R.nextNode(), a++);
    }
    return R.currentNode = B, i;
  }
  p(t) {
    let e = 0;
    for (const s of this._$AV) s !== void 0 && (s.strings !== void 0 ? (s._$AI(t, s, e), e += s.strings.length - 2) : s._$AI(t[e])), e++;
  }
}
class et {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t, e, s, i) {
    this.type = 2, this._$AH = h, this._$AN = void 0, this._$AA = t, this._$AB = e, this._$AM = s, this.options = i, this._$Cv = i?.isConnected ?? !0;
  }
  get parentNode() {
    let t = this._$AA.parentNode;
    const e = this._$AM;
    return e !== void 0 && t?.nodeType === 11 && (t = e.parentNode), t;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(t, e = this) {
    t = V(this, t, e), X(t) ? t === h || t == null || t === "" ? (this._$AH !== h && this._$AR(), this._$AH = h) : t !== this._$AH && t !== K && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : je(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== h && X(this._$AH) ? this._$AA.nextSibling.data = t : this.T(B.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: e, _$litType$: s } = t, i = typeof s == "number" ? this._$AC(t) : (s.el === void 0 && (s.el = tt.createElement(ae(s.h, s.h[0]), this.options)), s);
    if (this._$AH?._$AD === i) this._$AH.p(e);
    else {
      const r = new Ke(i, this), a = r.u(this.options);
      r.p(e), this.T(a), this._$AH = r;
    }
  }
  _$AC(t) {
    let e = Yt.get(t.strings);
    return e === void 0 && Yt.set(t.strings, e = new tt(t)), e;
  }
  k(t) {
    Tt(this._$AH) || (this._$AH = [], this._$AR());
    const e = this._$AH;
    let s, i = 0;
    for (const r of t) i === e.length ? e.push(s = new et(this.O(Z()), this.O(Z()), this, this.options)) : s = e[i], s._$AI(r), i++;
    i < e.length && (this._$AR(s && s._$AB.nextSibling, i), e.length = i);
  }
  _$AR(t = this._$AA.nextSibling, e) {
    for (this._$AP?.(!1, !0, e); t !== this._$AB; ) {
      const s = Ht(t).nextSibling;
      Ht(t).remove(), t = s;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
let pt = class {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t, e, s, i, r) {
    this.type = 1, this._$AH = h, this._$AN = void 0, this.element = t, this.name = e, this._$AM = i, this.options = r, s.length > 2 || s[0] !== "" || s[1] !== "" ? (this._$AH = Array(s.length - 1).fill(new String()), this.strings = s) : this._$AH = h;
  }
  _$AI(t, e = this, s, i) {
    const r = this.strings;
    let a = !1;
    if (r === void 0) t = V(this, t, e, 0), a = !X(t) || t !== this._$AH && t !== K, a && (this._$AH = t);
    else {
      const l = t;
      let d, c;
      for (t = r[0], d = 0; d < r.length - 1; d++) c = V(this, l[s + d], e, d), c === K && (c = this._$AH[d]), a ||= !X(c) || c !== this._$AH[d], c === h ? t = h : t !== h && (t += (c ?? "") + r[d + 1]), this._$AH[d] = c;
    }
    a && !i && this.j(t);
  }
  j(t) {
    t === h ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
};
class Ve extends pt {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === h ? void 0 : t;
  }
}
class Ye extends pt {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== h);
  }
}
class Qe extends pt {
  constructor(t, e, s, i, r) {
    super(t, e, s, i, r), this.type = 5;
  }
  _$AI(t, e = this) {
    if ((t = V(this, t, e, 0) ?? h) === K) return;
    const s = this._$AH, i = t === h && s !== h || t.capture !== s.capture || t.once !== s.once || t.passive !== s.passive, r = t !== h && (s === h || i);
    i && this.element.removeEventListener(this.name, this, s), r && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Je {
  constructor(t, e, s) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = e, this.options = s;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    V(this, t);
  }
}
const Ge = It.litHtmlPolyfillSupport;
Ge?.(tt, et), (It.litHtmlVersions ??= []).push("3.3.3");
const Ze = (o, t, e) => {
  const s = e?.renderBefore ?? t;
  let i = s._$litPart$;
  if (i === void 0) {
    const r = e?.renderBefore ?? null;
    s._$litPart$ = i = new et(t.insertBefore(Z(), r), r, void 0, e ?? {});
  }
  return i._$AI(o), i;
};
const Et = globalThis;
class F extends D {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t.firstChild, t;
  }
  update(t) {
    const e = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t), this._$Do = Ze(e, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return K;
  }
}
F._$litElement$ = !0, F.finalized = !0, Et.litElementHydrateSupport?.({ LitElement: F });
const Xe = Et.litElementPolyfillSupport;
Xe?.({ LitElement: F });
(Et.litElementVersions ??= []).push("4.2.2");
function U(o, t = Date.now()) {
  if (o.status === "open" && o.endTime) {
    const e = new Date(o.endTime).getTime();
    if (Number.isFinite(e) && e <= t) return "closed";
  }
  return o.status;
}
function ts(o, t = Date.now()) {
  if (o.status !== "open" || !o.endTime) return null;
  const e = new Date(o.endTime).getTime();
  return Number.isFinite(e) && e > t ? e - t : null;
}
function ct(o, t) {
  return { volumeSats: t?.volumeSats ?? o.volumeSats, traderCount: t?.traderCount ?? o.traderCount };
}
const oe = "predyx-watchlist", gt = "predyx-watchlist-change";
function bt() {
  try {
    const o = JSON.parse(globalThis.localStorage?.getItem(oe) ?? "[]");
    return Array.isArray(o) ? o.filter((t) => typeof t == "string") : [];
  } catch {
    return [];
  }
}
const j = {
  ids() {
    return bt();
  },
  has(o) {
    return bt().includes(o);
  },
  /** Adds or removes a market; returns whether it is watched now. */
  toggle(o) {
    const t = bt(), e = !t.includes(o), s = e ? [o, ...t].slice(0, 500) : t.filter((i) => i !== o);
    try {
      globalThis.localStorage?.setItem(oe, JSON.stringify(s));
    } catch {
    }
    return typeof document < "u" && document.dispatchEvent(new CustomEvent(gt, { detail: { marketId: o, watched: e, ids: s } })), e;
  },
  /** Listens for changes from any component on the page. */
  on(o) {
    return typeof document > "u" ? () => {
    } : (document.addEventListener(gt, o), () => document.removeEventListener(gt, o));
  }
}, T = x`
  :host {
    --_bg: #ffffff;
    --_surface: #ffffff;
    --_surface-alt: #f4f6f9;
    --_text: #121722;
    --_muted: #5b6475;
    --_border: #dfe3ea;
    --_primary: #2952e3;
    --_on-primary: #ffffff;
    --_positive: #0f8a4f;
    --_negative: #c62f3a;
    --_warning: #9a6100;
    --_focus: #2952e3;
    --_c1: #2952e3;
    --_c2: #e0662b;
    --_c3: #0f8a4f;
    --_c4: #9b3fc6;
    --_c5: #c62f3a;
    --_c6: #0f7f99;
    --_c7: #8a6d00;
    --_c8: #5b6475;

    --p-bg: var(--predyx-color-bg, var(--_bg));
    --p-surface: var(--predyx-color-surface, var(--_surface));
    --p-surface-alt: var(--predyx-color-surface-alt, var(--_surface-alt));
    --p-text: var(--predyx-color-text, var(--_text));
    --p-muted: var(--predyx-color-muted, var(--_muted));
    --p-border: var(--predyx-color-border, var(--_border));
    --p-primary: var(--predyx-color-primary, var(--_primary));
    --p-on-primary: var(--predyx-color-on-primary, var(--_on-primary));
    --p-positive: var(--predyx-color-positive, var(--_positive));
    --p-negative: var(--predyx-color-negative, var(--_negative));
    --p-warning: var(--predyx-color-warning, var(--_warning));
    --p-focus: var(--predyx-color-focus, var(--_focus));
    --p-radius: var(--predyx-radius, 10px);
    --p-radius-sm: calc(var(--p-radius) * 0.6);
    --p-space: var(--predyx-space, 8px);
    --p-font: var(--predyx-font-family, inherit);
    --p-font-mono: var(--predyx-font-mono, inherit);
    --p-font-size: var(--predyx-font-size, 15px);

    display: block;
    container-type: inline-size;
    box-sizing: border-box;
    color: var(--p-text);
    font-family: var(--p-font);
    font-size: var(--p-font-size);
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  :host([hidden]) {
    display: none;
  }
  :host([theme='dark']),
  :host([data-mode='dark']) {
    --_bg: #0f131a;
    --_surface: #161b24;
    --_surface-alt: #1e2530;
    --_text: #e8ecf3;
    --_muted: #9aa4b5;
    --_border: #2c3441;
    --_primary: #7d9bff;
    --_on-primary: #0b1020;
    --_positive: #4cc98a;
    --_negative: #ff7a83;
    --_warning: #f0b44c;
    --_focus: #9db4ff;
    --_c1: #7d9bff;
    --_c2: #ff9a5f;
    --_c3: #4cc98a;
    --_c4: #c98cf0;
    --_c5: #ff7a83;
    --_c6: #4fc3dc;
    --_c7: #e3c45a;
    --_c8: #9aa4b5;
  }
  @media (prefers-color-scheme: dark) {
    :host([theme='auto']),
    :host([data-mode='auto']) {
      --_bg: #0f131a;
      --_surface: #161b24;
      --_surface-alt: #1e2530;
      --_text: #e8ecf3;
      --_muted: #9aa4b5;
      --_border: #2c3441;
      --_primary: #7d9bff;
      --_on-primary: #0b1020;
      --_positive: #4cc98a;
      --_negative: #ff7a83;
      --_warning: #f0b44c;
      --_focus: #9db4ff;
      --_c1: #7d9bff;
      --_c2: #ff9a5f;
      --_c3: #4cc98a;
      --_c4: #c98cf0;
      --_c5: #ff7a83;
      --_c6: #4fc3dc;
      --_c7: #e3c45a;
      --_c8: #9aa4b5;
    }
  }
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
`, E = x`
  .card {
    background: var(--p-surface);
    border: 1px solid var(--p-border);
    border-radius: var(--p-radius);
    padding: calc(var(--p-space) * 2);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--p-space);
  }
  .between {
    justify-content: space-between;
  }
  .wrap {
    flex-wrap: wrap;
  }
  .muted {
    color: var(--p-muted);
  }
  .small {
    font-size: 0.86em;
  }
  .num {
    font-variant-numeric: tabular-nums;
    font-family: var(--p-font-mono);
  }
  .pos {
    color: var(--p-positive);
  }
  .neg {
    color: var(--p-negative);
  }
  h2,
  h3,
  h4 {
    margin: 0;
    line-height: 1.25;
  }
  h2 {
    font-size: 1.3em;
  }
  h3 {
    font-size: 1.08em;
  }
  h4 {
    font-size: 0.95em;
  }
  p {
    margin: 0;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  :focus-visible {
    outline: 2px solid var(--p-focus);
    outline-offset: 2px;
  }
  button,
  input,
  select {
    font: inherit;
    color: inherit;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: calc(var(--p-space) * 0.75);
    min-height: 40px;
    padding: 0 calc(var(--p-space) * 2);
    border-radius: var(--p-radius-sm);
    border: 1px solid var(--p-border);
    background: var(--p-surface);
    color: var(--p-text);
    cursor: pointer;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }
  .btn:hover:not(:disabled) {
    background: var(--p-surface-alt);
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .btn.primary {
    background: var(--p-primary);
    border-color: var(--p-primary);
    color: var(--p-on-primary);
  }
  .btn.primary:hover:not(:disabled) {
    filter: brightness(1.08);
    background: var(--p-primary);
  }
  .btn.block {
    width: 100%;
  }
  .btn.sm {
    min-height: 32px;
    padding: 0 calc(var(--p-space) * 1.25);
    font-size: 0.9em;
  }
  .btn.danger {
    color: var(--p-negative);
  }
  .field {
    display: grid;
    gap: 4px;
  }
  .field label,
  .label {
    font-size: 0.86em;
    font-weight: 600;
    color: var(--p-muted);
  }
  .input {
    width: 100%;
    min-height: 40px;
    padding: 0 calc(var(--p-space) * 1.25);
    border-radius: var(--p-radius-sm);
    border: 1px solid var(--p-border);
    background: var(--p-bg);
  }
  .input[aria-invalid='true'] {
    border-color: var(--p-negative);
  }
  .hint {
    font-size: 0.82em;
    color: var(--p-muted);
  }
  .err {
    font-size: 0.82em;
    color: var(--p-negative);
  }
  .tabs {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: var(--p-radius-sm);
    background: var(--p-surface-alt);
  }
  .tabs [role='tab'],
  .tabs button {
    flex: 1;
    min-height: 34px;
    border: 0;
    border-radius: calc(var(--p-radius-sm) * 0.8);
    background: transparent;
    cursor: pointer;
    font-weight: 600;
    color: var(--p-muted);
    padding: 0 var(--p-space);
  }
  .tabs [aria-selected='true'],
  .tabs [aria-pressed='true'] {
    background: var(--p-surface);
    color: var(--p-text);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 0.78em;
    font-weight: 600;
    background: var(--p-surface-alt);
    color: var(--p-muted);
    white-space: nowrap;
  }
  .badge.open {
    color: var(--p-positive);
  }
  .badge.resolved {
    color: var(--p-primary);
  }
  .badge.paused,
  .badge.closed {
    color: var(--p-warning);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
  }
  .state {
    display: grid;
    justify-items: center;
    gap: var(--p-space);
    padding: calc(var(--p-space) * 4) calc(var(--p-space) * 2);
    text-align: center;
    color: var(--p-muted);
  }
  .skeleton {
    border-radius: var(--p-radius-sm);
    background: linear-gradient(90deg, var(--p-surface-alt) 25%, var(--p-border) 50%, var(--p-surface-alt) 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite linear;
  }
  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .skeleton {
      animation: none;
    }
  }
  .notice {
    padding: var(--p-space) calc(var(--p-space) * 1.5);
    border-radius: var(--p-radius-sm);
    background: var(--p-surface-alt);
    font-size: 0.9em;
  }
  .notice.error {
    color: var(--p-negative);
  }
  .notice.ok {
    color: var(--p-positive);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th,
  td {
    text-align: left;
    padding: calc(var(--p-space) * 1) calc(var(--p-space) * 0.75);
    border-bottom: 1px solid var(--p-border);
    vertical-align: middle;
  }
  th {
    font-size: 0.8em;
    font-weight: 600;
    color: var(--p-muted);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  td.r,
  th.r {
    text-align: right;
  }
`, ht = (o) => `var(--predyx-chart-${o % 8 + 1}, var(--_c${o % 8 + 1}))`;
class _ extends F {
  constructor() {
    super(...arguments), this.kit = Nt(), this.ownApi = null, this.offKit = null, this.offEvents = null, this.appliedVars = [], this.unitError = !1, this.ownApiOf = null;
  }
  static {
    this.properties = {
      locale: { type: String },
      baseUrl: { type: String, attribute: "base-url" },
      theme: {
        // Attribute: "light" | "dark" | "auto" | JSON. Property: the same or a theme object.
        converter: { fromAttribute: (t) => Zt(t) }
      }
    };
  }
  connectedCallback() {
    super.connectedCallback(), this.kit = Nt(), this.offKit = xe((t) => {
      this.kit = t, this.unitError = !1, this.listenSiteEvents(), this.onKitChanged();
    }), this.listenSiteEvents(), this.refreshUnit();
  }
  listenSiteEvents() {
    this.offEvents?.(), this.offEvents = this.wantsSiteEvents ? this.kit.events.on((t) => this.onSiteEvent(t)) : null;
  }
  /** Subclasses that react to live account / market events set this and override onSiteEvent. */
  get wantsSiteEvents() {
    return !1;
  }
  /** A live event from the partner's backend (configure({ events })). */
  onSiteEvent(t) {
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.offKit?.(), this.offKit = null, this.offEvents?.(), this.offEvents = null;
  }
  /** Settings changed (configure() called again). Default: re-read the rate and re-render. */
  onKitChanged() {
    this.refreshUnit(), this.requestUpdate();
  }
  /** Reads the display unit's rate through the SDK (instant for fixed rates). */
  async refreshUnit() {
    try {
      return await this.kit.unit.refresh(), this.unitError = !1, this.requestUpdate(), !0;
    } catch {
      return this.unitError = !0, this.requestUpdate(), !1;
    }
  }
  willUpdate(t) {
    super.willUpdate(t);
    const e = this.theme ?? this.kit.theme, s = Ce(e);
    this.getAttribute("data-mode") !== s && this.setAttribute("data-mode", s);
    for (const i of this.appliedVars) this.style.removeProperty(i);
    if (this.appliedVars = [], e && typeof e == "object")
      for (const [i, r] of Object.entries(Me(e)))
        this.style.setProperty(i, r), this.appliedVars.push(i);
  }
  // ------------------------------------------------------------------ helpers for subclasses
  /** The request layer: the kit's, or one for this element's `base-url`. */
  get api() {
    return this.baseUrl ? ((!this.ownApi || this.ownApi.baseUrl !== this.baseUrl || this.ownApiOf !== this.kit.api) && (this.ownApi = this.kit.api.withBaseUrl(this.baseUrl), this.ownApiOf = this.kit.api), this.ownApi) : this.kit.api;
  }
  get loc() {
    return this.locale || this.kit.locale;
  }
  t(t, e) {
    return this.kit.i18n.t(this.loc, t, e);
  }
  /** Sats in the partner's display unit. "…" until the rate is known. */
  money(t, e = {}) {
    if (t == null || t === "") return "—";
    if (!this.kit.unit.ready) return this.unitError ? "—" : "…";
    try {
      return Ie(t, this.kit.unit, this.loc, { satsLabel: this.t("common.sats"), ...e });
    } catch {
      return "—";
    }
  }
  price(t) {
    return yt(t, this.loc, this.kit.priceFormat);
  }
  shares(t) {
    return Te(t, this.loc);
  }
  date(t, e = !1) {
    return Ee(t, this.loc, e);
  }
  relative(t) {
    return _e(t, this.loc);
  }
  statusLabel(t) {
    return this.t(`status.${t}`);
  }
  /** Dispatches `predyx-<name>`; returns false if a listener called preventDefault(). */
  emit(t, e, s = !1) {
    return this.dispatchEvent(new CustomEvent(`predyx-${t}`, { detail: e, bubbles: !0, composed: !0, cancelable: s }));
  }
  errorText(t) {
    if (t instanceof $) {
      if (t.isAuth) return this.t("error.signIn");
      if (t.code === "timeout") return this.t("error.timeout");
      if (t.isNetwork) return this.t("error.network");
      if (t.status === 429 || t.code === "rate_limited") return this.t("error.rateLimited");
      if (t.status === 404) return this.t("error.notFound");
      if (t.code === "SUB_USER_FROZEN") return this.t("trade.frozenUser");
      if (t.code === "INSUFFICIENT_BALANCE") return this.t("trade.v.balance");
      if (t.serverMessage) return t.serverMessage;
    }
    return this.t("error.generic");
  }
  renderError(t, e) {
    return n`<div class="state" role="alert">
      <p>${this.errorText(t)}</p>
      ${e ? n`<button class="btn sm" @click=${e}>${this.t("common.retry")}</button>` : h}
    </div>`;
  }
  renderStatus(t) {
    return n`<span class="badge ${t}" part="status"><span class="dot" aria-hidden="true"></span>${this.statusLabel(t)}</span>`;
  }
}
const z = (o) => o.slice(0, 1).toLocaleUpperCase() + o.slice(1);
async function G(o, t, e) {
  const s = new Array(o.length);
  let i = 0;
  const r = async () => {
    for (; i < o.length; ) {
      const a = i++;
      try {
        s[a] = { status: "fulfilled", value: await e(o[a]) };
      } catch (l) {
        s[a] = { status: "rejected", reason: l };
      }
    }
  };
  return await Promise.all(Array.from({ length: Math.min(t, o.length) }, r)), s;
}
function S(o, t) {
  typeof customElements < "u" && !customElements.get(o) && customElements.define(o, t);
}
const es = 1n;
class ss extends _ {
  constructor() {
    super(), this.quoteTimer = null, this.pending = null, this.unsubscribe = null, this.refreshTimer = null, this.onExternalChange = () => this.scheduleAccountRefresh(300), this.endTimer = null, this.side = "buy", this.kind = "market", this.loaded = { state: "idle" }, this.me = { state: "idle" }, this.held = /* @__PURE__ */ new Map(), this.amount = "", this.sharesIn = "", this.limitIn = "", this.stopIn = "", this.tif = "gtc", this.expiresIn = "", this.postOnly = !1, this.slippageIn = "1", this.quote = null, this.sellAllQuote = null, this.sellShares = null, this.touched = /* @__PURE__ */ new Set(), this.submitting = !1, this.result = null, this.ownPrices = null;
  }
  static {
    this.properties = {
      marketId: { type: String, attribute: "market-id" },
      outcomeId: { type: String, attribute: "outcome-id" },
      side: { type: String, reflect: !0 },
      kind: { type: String },
      market: { attribute: !1 },
      livePrices: { attribute: !1 },
      loaded: { state: !0 },
      me: { state: !0 },
      held: { state: !0 },
      amount: { state: !0 },
      sharesIn: { state: !0 },
      limitIn: { state: !0 },
      stopIn: { state: !0 },
      tif: { state: !0 },
      expiresIn: { state: !0 },
      postOnly: { state: !0 },
      slippageIn: { state: !0 },
      touched: { state: !0 },
      submitting: { state: !0 },
      result: { state: !0 },
      ownPrices: { state: !0 },
      quote: { state: !0 },
      sellAllQuote: { state: !0 },
      sellShares: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      form {
        display: grid;
        gap: calc(var(--p-space) * 1.5);
      }
      .two {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--p-space);
      }
      @container (max-width: 300px) {
        .two {
          grid-template-columns: 1fr;
        }
      }
      .side-tabs button[aria-pressed='true'].buy {
        color: var(--p-positive);
      }
      .side-tabs button[aria-pressed='true'].sell {
        color: var(--p-negative);
      }
      .input-wrap {
        position: relative;
      }
      .quick {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .quick .btn {
        flex: 1;
        min-height: 30px;
        font-size: 0.85em;
        font-family: var(--p-font-mono);
      }
      .receipt b {
        display: block;
        margin-bottom: 4px;
      }
      .receipt ul {
        margin: 0;
        padding-left: 18px;
      }
      .input-wrap .btn {
        position: absolute;
        right: 4px;
        top: 4px;
        min-height: 32px;
      }
      .input-wrap .input {
        padding-right: 64px;
      }
      dl {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 4px var(--p-space);
        margin: 0;
        font-size: 0.9em;
      }
      dt {
        color: var(--p-muted);
      }
      dd {
        margin: 0;
        text-align: right;
        font-variant-numeric: tabular-nums;
        font-weight: 600;
      }
      details {
        border-top: 1px solid var(--p-border);
        padding-top: var(--p-space);
      }
      summary {
        cursor: pointer;
        font-weight: 600;
        font-size: 0.9em;
        color: var(--p-muted);
      }
      details[open] summary {
        margin-bottom: var(--p-space);
      }
      .adv {
        display: grid;
        gap: var(--p-space);
      }
      .check {
        display: flex;
        gap: var(--p-space);
        align-items: center;
        font-size: 0.9em;
      }
      .check input {
        width: 18px;
        height: 18px;
      }
      .oc-tabs {
        flex-wrap: wrap;
      }
      .sub {
        min-height: 46px;
        font-size: 1.02em;
      }
      .sub.sell {
        background: var(--p-negative);
        border-color: var(--p-negative);
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-cancelled", this.onExternalChange), document.addEventListener("predyx-order-placed", this.onExternalChange), !this.market && this.marketId && this.loadMarket(), this.loadAccount();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-cancelled", this.onExternalChange), document.removeEventListener("predyx-order-placed", this.onExternalChange), this.endTimer && clearTimeout(this.endTimer), this.quoteTimer && clearTimeout(this.quoteTimer), this.unsubscribe?.(), this.unsubscribe = null, this.refreshTimer && clearTimeout(this.refreshTimer);
  }
  onKitChanged() {
    super.onKitChanged(), !this.market && this.marketId && this.loadMarket(), this.loadAccount();
  }
  // willUpdate, not updated: state set here is part of this render, not a second update.
  willUpdate(t) {
    super.willUpdate(t), t.has("marketId") && t.get("marketId") !== void 0 && !this.market && this.loadMarket(), (t.has("market") || t.has("marketId")) && (this.result = null, this.ensureOutcome()), t.has("livePrices") && this.livePrices && (this.unsubscribe?.(), this.unsubscribe = null), this.kinds.includes(this.kind) || (this.kind = "market"), this.scheduleQuote(), (t.has("market") || t.has("loaded")) && this.armEndTimer();
  }
  /** Re-renders the moment the market reaches its end time, so the panel locks without a reload. */
  armEndTimer() {
    this.endTimer && clearTimeout(this.endTimer), this.endTimer = null;
    const t = this.m, e = t ? ts(t) : null;
    e !== null && e < 2 ** 31 - 1 && (this.endTimer = setTimeout(() => this.requestUpdate(), e + 50));
  }
  /** The market in use: given by the parent or loaded here. */
  get m() {
    return this.market ?? (this.loaded.state === "ready" ? this.loaded.data : null);
  }
  get prices() {
    return this.livePrices ?? this.ownPrices;
  }
  async loadMarket() {
    const t = this.marketId;
    if (t) {
      this.loaded = { state: "loading" };
      try {
        const e = await this.api.market(t);
        if (t !== this.marketId) return;
        this.loaded = { state: "ready", data: e }, this.ensureOutcome(), this.ownPrices = await this.kit.feed.get(t).catch(() => null), this.unsubscribe?.(), this.livePrices || (this.unsubscribe = this.kit.feed.subscribe(t, (s) => this.ownPrices = s));
      } catch (e) {
        t === this.marketId && (this.loaded = { state: "error", error: e });
      }
    }
  }
  /** Balance and held shares. A 401 means "not signed in", not an error. */
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    q(t) ? this.loadAccount() : !this.market && P(t) === this.marketId && this.loadMarket();
  }
  async loadAccount() {
    this.me.state !== "ready" && (this.me = { state: "loading" });
    try {
      const [t, e] = await Promise.all([this.api.me(), this.api.positions({ status: "open", limit: 100 }).catch(() => ({ positions: [] }))]), s = /* @__PURE__ */ new Map();
      for (const i of e.positions ?? []) i.outcomeId && s.set(`${i.marketId}|${i.outcomeId}`, (s.get(`${i.marketId}|${i.outcomeId}`) ?? 0) + Number(i.shares || 0));
      this.held = s, this.me = { state: "ready", data: t };
    } catch (t) {
      t instanceof $ && t.isAuth ? this.me = { state: "ready", data: null } : this.me = { state: "error", error: t };
    }
  }
  scheduleAccountRefresh(t) {
    this.refreshTimer && clearTimeout(this.refreshTimer), this.refreshTimer = setTimeout(() => {
      this.loadAccount();
    }, t);
  }
  ensureOutcome() {
    const t = this.m;
    if (!t) return;
    t.outcomes.some((s) => s.outcomeId === this.outcomeId || s.noOutcomeId === this.outcomeId) || (this.outcomeId = t.outcomes[0]?.outcomeId);
  }
  // ------------------------------------------------------------------ derived values
  /** The candidate row of the selected outcome, and whether its "no" side is chosen. */
  selection() {
    const t = this.m;
    if (!t || !this.outcomeId) return null;
    const e = t.outcomes.find((a) => a.outcomeId === this.outcomeId || a.noOutcomeId === this.outcomeId);
    if (!e) return null;
    const s = e.noOutcomeId === this.outcomeId, i = t.type === "multiple" && !!e.noOutcomeId;
    return { title: i ? `${e.title} · ${s ? this.t("common.no") : this.t("common.yes")}` : e.title, frozen: e.frozen, candidateId: e.outcomeId, isNo: s, hasNo: i };
  }
  /**
   * Prefills a limit order (e.g. from a price picked in the order book): side and limit price; the
   * visitor enters the shares and submits.
   */
  prefill(t) {
    const e = Math.min(99, Math.max(1, Math.round(t.price * 100))), s = t.shares ? this.kit.unit.fromSats(BigInt(Math.max(1, Math.round(t.shares * (e / 100))))) : void 0;
    this.set({ kind: "limit", side: t.side ?? this.side, limitIn: String(e), ...s ? { amount: s } : {} }), this.updateComplete.then(() => this.renderRoot.querySelector("#amount")?.focus());
  }
  /** Limit and stop orders need an order book: not offered on a pure LMSR market (as on Predyx). */
  get kinds() {
    return this.m?.pricing === "lmsr" ? ["market"] : ["market", "limit", "stopLimit", "stopMarket"];
  }
  amountSats() {
    const t = this.kit.unit.toSatsSync(this.amount.replace(",", "."));
    return t !== null && t > 0n ? t : null;
  }
  /** A limit or stop price in whole cents (1-99), as a probability; null when not a valid tick. */
  tickPrice(t) {
    const e = t.trim().replace(",", ".");
    if (!/^\d{1,2}$/.test(e)) return null;
    const s = Number(e);
    return s >= 1 && s <= 99 ? s / 100 : null;
  }
  /** The price a limit / stop order is sized at: the limit price, or the trigger for stop-market. */
  orderPrice() {
    return this.kind === "stopMarket" ? this.tickPrice(this.stopIn) : this.tickPrice(this.limitIn);
  }
  /** Whole shares of a limit / stop order given as an amount (the server sizes it the same way). */
  orderShares() {
    const t = this.amountSats(), e = this.orderPrice();
    if (t === null || e === null) return null;
    const s = Number(t) / e, i = this.side === "buy" ? Math.floor(s + 1e-9) : Math.ceil(s - 1e-9);
    return i >= 1 ? i : null;
  }
  /** Predyx's fee rule: ceil(value x rate) plus the fixed 1 sat. */
  feeSats(t, e) {
    const s = BigInt(Math.max(0, Math.floor(e ?? 0)));
    return (t * s + 9999n) / 10000n + es;
  }
  /** What winning shares pay after the win fee: floor(shares - floor(shares x win rate) - 1). */
  winPayout(t) {
    const e = (this.m?.fees?.winBps ?? 0) / 1e4;
    return BigInt(Math.max(0, Math.floor(t - Math.floor(t * e) - 1)));
  }
  // ------------------------------------------------------------------ quotes
  /** Inputs the market-order quote depends on; the quote shown must match them. */
  quoteKey() {
    const t = this.m;
    if (!t || !this.outcomeId || this.kind !== "market" || t.status !== "open") return null;
    if (this.side === "sell" && this.sellShares) return `${t.marketId}|${this.outcomeId}|sell|shares|${this.sellShares}`;
    const e = this.amountSats();
    return e === null ? null : `${t.marketId}|${this.outcomeId}|${this.side}|amount|${e}`;
  }
  scheduleQuote() {
    const t = this.quoteKey();
    if (this.quote?.key !== t) {
      if (this.quoteTimer && clearTimeout(this.quoteTimer), !t) {
        this.quote = null;
        return;
      }
      this.quote = { key: t, state: "loading" }, this.quoteTimer = setTimeout(() => {
        this.fetchQuote(t);
      }, 250);
    }
  }
  async fetchQuote(t) {
    const [e, s, i, r, a] = t.split("|");
    try {
      const l = await this.api.quote(e, { outcomeId: s, side: i, ...r === "shares" ? { shares: Number(a) } : { amountSats: a } });
      this.quote?.key === t && (this.quote = { key: t, state: "ready", data: l });
    } catch {
      this.quote?.key === t && (this.quote = { key: t, state: "error" });
    }
  }
  /** What the whole holding of the selected outcome pays now (sell limit, hint, All). */
  async loadSellAll() {
    const t = this.m, e = Math.floor(this.heldShares());
    if (!t || !this.outcomeId || this.side !== "sell" || e < 1 || t.status !== "open") return;
    const s = `${t.marketId}|${this.outcomeId}|${e}`;
    if (this.sellAllQuote?.key !== s)
      try {
        const i = await this.api.quote(t.marketId, { outcomeId: this.outcomeId, side: "sell", shares: e });
        `${this.m?.marketId}|${this.outcomeId}|${Math.floor(this.heldShares())}` === s && (this.sellAllQuote = { key: s, data: i });
      } catch {
      }
  }
  updated(t) {
    super.updated(t), (t.has("side") || t.has("outcomeId") || t.has("held") || t.has("loaded") || t.has("market")) && this.loadSellAll();
  }
  readyQuote() {
    return this.quote?.state === "ready" && this.quote.key === this.quoteKey() ? this.quote.data ?? null : null;
  }
  /** Adds sats to the amount (quick buttons). */
  quickAdd(t) {
    const e = this.kit.unit, s = e.toSatsSync(this.amount.replace(",", ".")) ?? 0n;
    this.set({ amount: e.fromSats((s > 0n ? s : 0n) + t) }, "amount");
  }
  currentPrice() {
    const t = this.selection();
    if (!t) return null;
    const e = this.prices?.outcomes.find((s) => s.outcomeId === t.candidateId);
    return e ? t.isNo ? e.noPrice ?? (e.price !== null ? 1 - e.price : null) : e.price : null;
  }
  heldShares() {
    const t = this.m;
    return t && this.outcomeId ? this.held.get(`${t.marketId}|${this.outcomeId}`) ?? 0 : 0;
  }
  available() {
    return this.me.state === "ready" && this.me.data ? BigInt(this.me.data.availableSats || "0") : null;
  }
  /** Field errors, computed from the current input. */
  errors() {
    const t = {}, e = this.available(), s = this.heldShares(), i = this.me.state === "ready" && !!this.me.data, r = this.amountSats(), a = this.kind === "market" && this.side === "sell" && !!this.sellShares;
    !a && r === null ? t.amount = this.t("trade.v.amount") : this.kind === "market" && this.side === "buy" ? r < this.kit.minTradeSats ? t.amount = this.t("trade.v.amountMin", { min: this.money(this.kit.minTradeSats) }) : e !== null && r > e && (t.amount = this.t("trade.v.balance")) : this.kind === "market" && this.side === "sell" && i && (s <= 0 ? t.amount = this.t("trade.v.sharesHeld", { n: this.shares(0) }) : !a && this.sellAllQuote && r > BigInt(this.sellAllQuote.data.amountSats) && (t.amount = this.t("trade.v.sellMax", { amount: this.money(this.sellAllQuote.data.amountSats) })));
    const l = this.tickPrice(this.limitIn), d = this.tickPrice(this.stopIn);
    if ((this.kind === "limit" || this.kind === "stopLimit") && l === null && (t.limit = this.limitIn.trim() ? this.t("trade.v.tick") : this.t("trade.v.price")), (this.kind === "stopLimit" || this.kind === "stopMarket") && d === null && (t.stop = this.stopIn.trim() ? this.t("trade.v.tick") : this.t("trade.v.price")), this.kind === "stopLimit" && l !== null && d !== null && (this.side === "buy" && l < d && (t.limit = this.t("trade.v.stopLimit")), this.side === "sell" && l > d && (t.limit = this.t("trade.v.stopLimitSell"))), this.kind !== "market" && !t.amount && this.orderPrice() !== null) {
      const c = this.orderShares();
      if (c === null) t.amount = this.t("trade.v.orderMin");
      else if (this.side === "sell" && i && c > s) t.amount = this.t("trade.v.sharesHeld", { n: this.shares(s) });
      else if (this.side === "buy" && e !== null) {
        const u = BigInt(Math.ceil(c * this.orderPrice() * 1.01)), m = u + this.feeSats(u, this.m?.fees?.limitBuyBps);
        m > e && (t.amount = this.t("trade.v.locked", { amount: this.money(m) }));
      }
    }
    if (this.kind !== "market" && this.tif === "gtd") {
      const c = new Date(this.expiresIn).getTime();
      (!this.expiresIn || Number.isNaN(c) || c <= Date.now()) && (t.expires = this.t("trade.v.expires"));
    }
    return t;
  }
  /**
   * The order summary. Market orders show the server quote (Predyx's own preview: book first, then
   * the curve, real fees), "—" until it arrives; limit and stop orders are sized at their price.
   */
  estimates() {
    const t = this.currentPrice(), e = [[this.t("trade.price"), this.price(t)]], s = this.quote?.state === "error" ? this.t("trade.quoteFailed") : "—";
    if (this.kind === "market") {
      const d = this.readyQuote();
      if (this.side === "buy") {
        const u = d?.side === "buy" ? d : null;
        return e.push([this.t("trade.estShares"), u ? this.shares(u.shares) : s]), e.push([this.t("trade.avgPrice"), u?.averagePrice != null ? this.price(u.averagePrice) : "—"]), u?.priceImpact != null && Math.abs(u.priceImpact) >= 1e-3 && e.push([this.t("trade.priceImpact"), this.percent(u.priceImpact)]), e.push([this.t("trade.fee"), u ? this.money(u.feeSats) : "—"]), e.push(...this.winRows(u ? u.shares : 0, u ? BigInt(u.totalSats) : 0n)), e;
      }
      const c = d?.side === "sell" ? d : null;
      return e.push([this.t("trade.sharesToSell"), c ? this.shares(c.shares) : s]), e.push([this.t("trade.avgPrice"), c?.averagePrice != null ? this.price(c.averagePrice) : "—"]), c?.priceImpact != null && Math.abs(c.priceImpact) >= 1e-3 && e.push([this.t("trade.priceImpact"), this.percent(c.priceImpact)]), e.push([this.t("trade.fee"), c ? this.money(c.feeSats) : "—"]), e.push([this.t("trade.youReceive"), c ? this.money(c.amountSats) : "—"]), e;
    }
    const i = this.orderShares(), r = this.orderPrice();
    if (i === null || r === null)
      return e.push([this.t("trade.estShares"), "—"]), e;
    const a = BigInt(Math.round(i * r)), l = this.feeSats(a, this.side === "buy" ? this.m?.fees?.limitBuyBps : this.m?.fees?.limitSellBps);
    return e.push([this.t("trade.estShares"), this.shares(i)]), e.push([this.t("trade.fee"), this.money(l)]), this.side === "buy" ? (e.push([this.t("trade.total"), this.money(a + l)]), e.push(...this.winRows(i, a + l))) : e.push([this.t("trade.youReceive"), this.money(a > l ? a - l : 0n)]), e;
  }
  /** What the shares pay if the outcome wins (after the win fee) and the return on what it cost. */
  winRows(t, e) {
    if (e <= 0n || t <= 0) return [[this.t("trade.toWin"), "—"]];
    const s = this.winPayout(t);
    return [
      [this.t("trade.toWin"), this.money(s)],
      [this.t("trade.roi"), `${s >= e ? "+" : "−"}${Math.abs(Number(s - e) / Number(e) * 100).toLocaleString(this.loc, { maximumFractionDigits: 1 })}%`]
    ];
  }
  percent(t) {
    return `${t >= 0 ? "+" : "−"}${Math.abs(t * 100).toLocaleString(this.loc, { maximumFractionDigits: 2 })}%`;
  }
  // ------------------------------------------------------------------ submit
  async submit(t) {
    t.preventDefault();
    const e = this.m, s = this.selection();
    if (!e || !s || !this.outcomeId || this.submitting) return;
    this.touched = /* @__PURE__ */ new Set(["amount", "limit", "stop", "expires"]);
    const i = this.errors();
    if (Object.keys(i).length) {
      this.result = null, await this.updateComplete, this.renderRoot.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    this.submitting = !0, this.result = null;
    const r = { marketId: e.marketId, outcomeId: this.outcomeId, side: this.side };
    let a;
    try {
      if (this.kind === "market") {
        const m = Math.round(Math.min(5, Math.max(0, Number(this.slippageIn.replace(",", ".")) || 0)) * 100);
        a = this.side === "buy" ? { ...r, side: "buy", amountSats: await this.kit.unit.toSats(this.amount.replace(",", ".")), maxSlippageBps: m } : this.sellShares ? { ...r, side: "sell", shares: this.sellShares, maxSlippageBps: m } : { ...r, side: "sell", amountSats: await this.kit.unit.toSats(this.amount.replace(",", ".")), maxSlippageBps: m };
      } else {
        const m = { ...r, type: this.kind === "limit" ? "limit" : "stop", amountSats: await this.kit.unit.toSats(this.amount.replace(",", ".")) };
        (this.kind === "limit" || this.kind === "stopLimit") && (m.price = this.tickPrice(this.limitIn)), this.kind !== "limit" && (m.stopPrice = this.tickPrice(this.stopIn), m.stopType = this.kind === "stopMarket" ? "market" : "limit"), m.timeInForce = this.tif, this.tif === "gtd" && (m.expiresAt = new Date(this.expiresIn).toISOString()), this.kind === "limit" && this.postOnly && (m.postOnly = !0), a = m;
      }
      const l = JSON.stringify(a);
      (!this.pending || this.pending.fingerprint !== l) && (this.pending = { key: at(), fingerprint: l });
      const d = this.pending.key, c = this.kind === "market" ? await this.api.trade(a, d) : await this.api.order(a, d);
      this.pending = null;
      const u = String(c.order?.status ?? "").toLowerCase();
      if (u === "rejected" || c.accepted === !1) {
        const m = c.order?.rejection?.message ?? c.order?.rejection?.code ?? u;
        this.result = { ok: !1, text: this.t("trade.rejected", { reason: m }) }, this.emit("order-error", { error: c, code: c.order?.rejection?.code ?? "rejected" });
      } else
        this.result = this.receipt(c, u, a), this.amount = "", this.sharesIn = "", this.sellShares = null, this.touched = /* @__PURE__ */ new Set(), this.emit("order-placed", { marketId: e.marketId, outcomeId: this.outcomeId, kind: this.kind, side: this.side, request: a, result: c });
      this.scheduleAccountRefresh(800);
    } catch (l) {
      l instanceof $ && !l.isRetryable && (this.pending = null), l instanceof $ && l.isAuth && (this.me = { state: "ready", data: null }, this.emit("auth-required", {}));
      const d = l instanceof $ && l.status === 404 && l.code === "not_found" ? this.t("error.tradingOff") : this.errorText(l);
      this.result = { ok: !1, text: d }, this.emit("order-error", { error: l, code: l instanceof $ ? l.code : "error" });
    } finally {
      this.submitting = !1;
    }
  }
  /** What the visitor sees after an accepted order: a receipt when it filled. */
  receipt(t, e, s) {
    const i = t.order ?? {}, r = this.selection()?.title ?? "";
    if (e === "filled" && i.filledShares) {
      const a = [`${this.t("trade.receipt.shares")}: ${this.shares(i.filledShares)} @ ${this.price(i.averagePrice ?? null)}`];
      if (this.side === "buy") {
        const l = "amountSats" in s && s.amountSats ? s.amountSats : i.amountSats;
        l && a.push(`${this.t("trade.receipt.spent")}: ${this.money(l)}`), a.push(this.t("trade.receipt.payout", { amount: this.money(this.winPayout(i.filledShares)), outcome: r }));
      } else i.proceedsSats && a.push(`${this.t("trade.receipt.received")}: ${this.money(i.proceedsSats)}`);
      return { ok: !0, title: this.t("trade.receipt.title"), text: this.t("trade.accepted"), lines: a };
    }
    return e === "open" || e === "pending" ? { ok: !0, title: this.t("trade.receipt.placed"), text: this.t("trade.accepted") } : { ok: !0, text: this.t("trade.acceptedPending") };
  }
  // ------------------------------------------------------------------ render
  render() {
    const t = this.m;
    if (!t)
      return this.loaded.state === "error" ? n`<div class="card">${this.renderError(this.loaded.error, () => {
        this.loadMarket();
      })}</div>` : this.marketId ? n`<div class="card" aria-busy="true"><div class="skeleton" style="height:320px"></div><span class="sr-only" role="status">${this.t("common.loading")}</span></div>` : n`<div class="card state">${this.t("market.select")}</div>`;
    const e = this.selection(), s = this.me.state === "ready" && this.me.data === null, i = this.me.state === "ready" && this.me.data?.status === "FROZEN", r = U(t) !== "open", a = r || !!e?.frozen || s || i, l = this.errors(), d = (f) => this.touched.has(f) ? l[f] : void 0, c = this.available(), u = this.heldShares(), m = this.side === "buy" ? "trade.submit.buy" : "trade.submit.sell";
    return n`<section class="card" part="root" aria-labelledby="tt">
      <form @submit=${(f) => {
      this.submit(f);
    }} novalidate>
        <div class="row between">
          <h3 id="tt">${this.t("trade.title")}</h3>
          ${c !== null ? n`<span class="small muted">${this.t("trade.available")}: <span class="num">${this.money(c)}</span></span>` : h}
        </div>

        ${this.renderOutcomePicker(t, e)}

        <div class="tabs side-tabs" role="group" aria-label="${this.t("trade.buy")} / ${this.t("trade.sell")}">
          ${["buy", "sell"].map(
      (f) => n`<button type="button" class=${f} aria-pressed=${this.side === f ? "true" : "false"} @click=${() => this.set({ side: f })}>${this.t(f === "buy" ? "trade.buy" : "trade.sell")}</button>`
    )}
        </div>

        ${this.kinds.length > 1 ? n`<div class="field">
              <label for="kind">${this.t("trade.orderType")}</label>
              <select id="kind" class="input" .value=${this.kind} @change=${(f) => this.set({ kind: f.target.value })}>
                ${this.kinds.map((f) => n`<option value=${f} ?selected=${this.kind === f}>${this.t(`trade.type.${f}`)}</option>`)}
              </select>
            </div>` : h}

        ${this.renderAmount(d("amount"), c, u)}
        ${this.renderQuick(u)}

        ${this.kind === "stopLimit" || this.kind === "stopMarket" || this.kind === "limit" ? n`<div class=${this.kind === "stopLimit" ? "two" : ""}>
              ${this.kind !== "limit" ? this.numberField("stop", this.t("trade.stopPrice"), this.stopIn, (f) => this.set({ stopIn: f }), d("stop"), null, "decimal", this.t(this.side === "buy" ? "trade.stopHint.buy" : "trade.stopHint.sell")) : h}
              ${this.kind !== "stopMarket" ? this.numberField("limit", this.t("trade.limitPrice"), this.limitIn, (f) => this.set({ limitIn: f }), d("limit"), null, "decimal") : h}
            </div>` : h}

        ${this.renderAdvanced(d("expires"))}

        <dl aria-live="polite">${this.estimates().map(([f, p]) => n`<dt>${f}</dt><dd>${p}</dd>`)}</dl>

        ${s ? n`<p class="notice" role="note">${this.t("trade.signIn")}</p>` : h}
        ${r ? n`<p class="notice">${this.t("trade.closed")}</p>` : h}
        ${!r && e?.frozen ? n`<p class="notice">${this.t("trade.frozenOutcome")}</p>` : h}
        ${i ? n`<p class="notice error">${this.t("trade.frozenUser")}</p>` : h}

        <button class="btn primary block sub ${this.side}" part="submit" type="submit" ?disabled=${a || this.submitting} aria-describedby="res">
          ${this.submitting ? this.t("trade.submitting") : this.t(m, { outcome: e?.title ?? "" })}
        </button>
        <div id="res" role="status" aria-live="polite">${this.result ? this.result.title ? n`<div class="notice receipt ${this.result.ok ? "ok" : "error"}" part="receipt"><b>${this.result.title}</b>${this.result.lines?.length ? n`<ul>${this.result.lines.map((f) => n`<li>${f}</li>`)}</ul>` : this.result.text}</div>` : n`<p class="notice ${this.result.ok ? "ok" : "error"}">${this.result.text}</p>` : h}</div>
      </form>
    </section>`;
  }
  /**
   * The one input of the panel: an amount in the site's unit. Buy: what to spend; sell: what to
   * receive; limit / stop: the order's value at its price. Never a number of shares.
   */
  renderAmount(t, e, s) {
    const i = this.kit.unit.isSats ? this.t("common.sats") : this.kit.unit.symbol ?? this.kit.unit.code, r = this.kind !== "market" ? this.t("trade.amountOrder", { unit: i }) : this.side === "sell" ? this.t("trade.amountSell", { unit: i }) : this.t("trade.amount", { unit: i }), a = this.sellAllQuote?.data, l = this.side === "buy" ? e !== null && e > 0n ? () => this.set({ amount: this.kit.unit.fromSats(e) }, "amount") : null : this.kind === "market" && s >= 1 ? () => this.sellPart(1) : null, d = this.side === "sell" && this.kind === "market" && a ? this.t("trade.canReceive", { amount: this.money(a.amountSats) }) : void 0;
    return this.numberField(
      "amount",
      r,
      this.amount,
      (c) => {
        this.sellShares = null, this.set({ amount: c });
      },
      t,
      l,
      this.kit.unit.decimals > 0 ? "decimal" : "numeric",
      d
    );
  }
  /** Sells a part of the holding: exact whole shares, shown as what they pay (server quote). */
  sellPart(t) {
    const e = Math.floor(this.heldShares()), s = t >= 1 ? e : Math.floor(e * t);
    if (s < 1) return;
    this.set({ amount: "" }, "amount"), this.sellShares = s;
    const i = this.quoteKey();
    this.updateComplete.then(async () => {
      for (let a = 0; a < 40 && this.quote?.key === i && this.quote.state === "loading"; a++) await new Promise((l) => setTimeout(l, 50));
      const r = this.readyQuote();
      r?.side === "sell" && this.sellShares === s && (this.amount = this.kit.unit.fromSats(BigInt(r.amountSats)));
    });
  }
  /** Quick amounts: +100 / +1,000 / +10,000 for a buy; 25 % / 50 % / all of the holding for a market sell. */
  renderQuick(t) {
    if (this.side === "buy")
      return n`<div class="quick" part="quick">${[100n, 1000n, 10000n].map((e) => n`<button type="button" class="btn sm" @click=${() => this.quickAdd(e)}>+${this.money(e, { compact: !0 })}</button>`)}</div>`;
    if (this.kind === "market" && t >= 1) {
      const e = (i) => this.sellShares === i, s = Math.floor(t);
      return n`<div class="quick" part="quick">
        <button type="button" class="btn sm" aria-pressed=${e(Math.floor(s * 0.25)) ? "true" : "false"} @click=${() => this.sellPart(0.25)}>25%</button>
        <button type="button" class="btn sm" aria-pressed=${e(Math.floor(s * 0.5)) ? "true" : "false"} @click=${() => this.sellPart(0.5)}>50%</button>
        <button type="button" class="btn sm" aria-pressed=${e(s) ? "true" : "false"} @click=${() => this.sellPart(1)}>${this.t("trade.all")}</button>
      </div>`;
    }
    return h;
  }
  renderOutcomePicker(t, e) {
    const s = (l) => {
      this.set({ outcomeId: l }), this.emit("outcome-change", { outcomeId: l });
    }, i = e?.candidateId, r = t.outcomes.length <= 3 ? n`<div class="tabs oc-tabs" role="group" aria-label=${this.t("trade.outcome")}>
            ${t.outcomes.map((l) => n`<button type="button" aria-pressed=${i === l.outcomeId ? "true" : "false"} @click=${() => s(l.outcomeId)}>${l.title}</button>`)}
          </div>` : n`<div class="field">
            <label for="oc">${this.t("trade.outcome")}</label>
            <select id="oc" class="input" @change=${(l) => s(l.target.value)}>
              ${t.outcomes.map((l) => n`<option value=${l.outcomeId} ?selected=${i === l.outcomeId}>${l.title}</option>`)}
            </select>
          </div>`, a = t.outcomes.find((l) => l.outcomeId === i);
    return n`${r}
      ${e?.hasNo && a?.noOutcomeId ? n`<div class="tabs" role="group" aria-label=${a.title}>
            <button type="button" aria-pressed=${e.isNo ? "false" : "true"} @click=${() => s(a.outcomeId)}>${this.t("common.yes")}</button>
            <button type="button" aria-pressed=${e.isNo ? "true" : "false"} @click=${() => s(a.noOutcomeId)}>${this.t("common.no")}</button>
          </div>` : h}`;
  }
  renderAdvanced(t) {
    const e = this.kind === "market";
    return n`<details ?open=${!!t}>
      <summary>${this.t("trade.advanced")}</summary>
      <div class="adv">
        ${e ? this.numberField("slippage", this.t("trade.slippage"), this.slippageIn, (s) => this.slippageIn = s, void 0, null, "decimal") : n`<div class="field">
                <label for="tif">${this.t("trade.tif")}</label>
                <select id="tif" class="input" @change=${(s) => this.set({ tif: s.target.value })}>
                  ${["gtc", "ioc", "fok", "gtd"].map((s) => n`<option value=${s} ?selected=${this.tif === s}>${this.t(`trade.tif.${s}`)}</option>`)}
                </select>
              </div>
              ${this.tif === "gtd" ? n`<div class="field">
                    <label for="exp">${this.t("trade.expiresAt")}</label>
                    <input id="exp" class="input" type="datetime-local" .value=${this.expiresIn} aria-invalid=${t ? "true" : "false"} aria-describedby="exp-e"
                      @change=${(s) => this.set({ expiresIn: s.target.value }, "expires")} />
                    ${t ? n`<span id="exp-e" class="err">${t}</span>` : h}
                  </div>` : h}
              ${this.kind === "limit" ? n`<label class="check"><input type="checkbox" .checked=${this.postOnly} @change=${(s) => this.postOnly = s.target.checked} />${this.t("trade.postOnly")}</label>` : h}`}
      </div>
    </details>`;
  }
  numberField(t, e, s, i, r, a, l, d) {
    const c = [r ? `${t}-e` : "", d ? `${t}-h` : ""].filter(Boolean).join(" ");
    return n`<div class="field">
      <label for=${t}>${e}</label>
      <div class=${a ? "input-wrap" : ""}>
        <input
          id=${t}
          class="input num"
          type="text"
          inputmode=${l}
          autocomplete="off"
          .value=${s}
          aria-invalid=${r ? "true" : "false"}
          aria-describedby=${c || h}
          @input=${(u) => i(u.target.value)}
          @blur=${() => {
      s && (this.touched = new Set(this.touched).add(t));
    }}
        />
        ${a ? n`<button type="button" class="btn sm" @click=${a}>${this.t("trade.max")}</button>` : h}
      </div>
      ${d ? n`<span id="${t}-h" class="hint">${d}</span>` : h}
      ${r ? n`<span id="${t}-e" class="err">${r}</span>` : h}
    </div>`;
  }
  /** Sets form state; clears the last result so it never describes a different order. */
  set(t, e) {
    Object.assign(this, t), e && (this.touched = new Set(this.touched).add(e)), ("side" in t || "kind" in t || "outcomeId" in t) && (this.touched = /* @__PURE__ */ new Set()), this.result = null;
  }
}
S("predyx-trade", ss);
const is = 36e5, rt = 24 * is;
class rs extends _ {
  constructor() {
    super(), this.unsubscribe = null, this.offWatch = null, this.subscribedTo = null, this.sparkFor = null, this.seen = null, this.clock = null, this.seq = 0, this.variant = "default", this.quickTrade = !1, this.noWatch = !1, this.noChange = !1, this.loaded = { state: "idle" }, this.livePrices = null, this.spark = null, this.watched = !1, this.tradeOutcome = null;
  }
  static {
    this.properties = {
      marketId: { type: String, attribute: "market-id" },
      variant: { type: String, reflect: !0 },
      href: { type: String },
      outcomeHref: { type: String, attribute: "outcome-href" },
      quickTrade: { type: Boolean, attribute: "quick-trade" },
      maxOutcomes: { type: Number, attribute: "max-outcomes" },
      noWatch: { type: Boolean, attribute: "no-watch" },
      noChange: { type: Boolean, attribute: "no-change" },
      market: { attribute: !1 },
      prices: { attribute: !1 },
      loaded: { state: !0 },
      livePrices: { state: !0 },
      spark: { state: !0 },
      watched: { state: !0 },
      tradeOutcome: { state: !0 }
    };
  }
  /** Runs once the card is (nearly) on screen: a long list does not read a chart per card up front. */
  whenVisible(t) {
    if (this.seen?.disconnect(), typeof IntersectionObserver > "u") return t();
    this.seen = new IntersectionObserver((e) => {
      e.some((s) => s.isIntersecting) && (this.seen?.disconnect(), this.seen = null, t());
    }, { rootMargin: "200px" }), this.seen.observe(this);
  }
  static {
    this.styles = [
      T,
      E,
      x`
      :host {
        height: 100%;
      }
      .c {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: calc(var(--p-space) * 1.5);
        height: 100%;
        transition: border-color 0.15s;
      }
      .c:hover {
        border-color: color-mix(in srgb, var(--p-muted) 45%, var(--p-border));
      }
      .meta {
        display: flex;
        align-items: center;
        gap: 8px;
        font-family: var(--p-font-mono);
        font-size: 0.78em;
        color: var(--p-muted);
        min-height: 22px;
      }
      .meta .sp {
        flex: 1;
      }
      .meta > * {
        white-space: nowrap;
      }
      .tag {
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
      }
      .chip {
        font-family: var(--p-font);
        font-size: 0.92em;
        font-weight: 600;
        padding: 1px 7px;
        border-radius: 999px;
        background: var(--p-surface-alt);
        color: var(--p-muted);
        white-space: nowrap;
      }
      .chip.new {
        color: var(--p-primary);
      }
      .chip.urgent {
        color: var(--p-negative);
        background: color-mix(in srgb, var(--p-negative) 14%, transparent);
      }
      .chip.soon {
        color: var(--p-warning);
      }
      .watch {
        all: unset;
        cursor: pointer;
        display: inline-flex;
        padding: 2px;
        border-radius: 4px;
        color: var(--p-muted);
      }
      .watch:hover,
      .watch[aria-pressed='true'] {
        color: var(--p-warning);
      }
      .watch:focus-visible {
        outline: 2px solid var(--p-focus);
      }
      .title {
        all: unset;
        cursor: pointer;
        font-weight: 650;
        line-height: 1.35;
        overflow-wrap: anywhere;
        color: var(--p-text);
      }
      .title:focus-visible {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
        border-radius: 2px;
      }
      :host([variant='quick']) .title {
        min-height: 2.7em;
      }
      .chance {
        display: flex;
        align-items: baseline;
        gap: 8px;
        flex-wrap: wrap;
      }
      .chance .big {
        font-family: var(--p-font-mono);
        font-size: 1.6em;
        font-weight: 600;
        line-height: 1;
      }
      .chance .lbl {
        font-size: 0.85em;
        color: var(--p-muted);
      }
      .delta {
        font-family: var(--p-font-mono);
        font-size: 0.82em;
        font-weight: 600;
      }
      .bars {
        display: grid;
        gap: 9px;
      }
      .bar-row {
        display: grid;
        grid-template-columns: minmax(64px, 34%) 1fr auto;
        align-items: center;
        gap: 10px;
        font-size: 0.9em;
      }
      .bar-row .n {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .track {
        height: 5px;
        border-radius: 2px;
        background: var(--p-surface-alt);
        overflow: hidden;
      }
      .track span {
        display: block;
        height: 100%;
        transition: width 0.4s;
      }
      .bar-row .p {
        font-family: var(--p-font-mono);
        font-weight: 600;
        min-width: 3.2em;
        text-align: right;
      }
      .bar-row.other .n,
      .bar-row.other .p {
        color: var(--p-muted);
      }
      .win {
        color: var(--p-positive);
        font-weight: 700;
      }
      .yn {
        display: flex;
        gap: 6px;
        margin-top: auto;
      }
      .yn a,
      .yn button,
      .yn span {
        all: unset;
        box-sizing: border-box;
        flex: 1;
        min-width: 0;
        text-align: center;
        cursor: pointer;
        padding: 8px 4px;
        border-radius: calc(var(--p-radius) * 0.6);
        font-family: var(--p-font-mono);
        font-weight: 600;
        font-size: 0.92em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .yn .y {
        color: var(--p-positive);
        background: color-mix(in srgb, var(--p-positive) 12%, transparent);
      }
      .yn .y:hover {
        background: color-mix(in srgb, var(--p-positive) 22%, transparent);
      }
      .yn .n {
        color: var(--p-negative);
        background: color-mix(in srgb, var(--p-negative) 12%, transparent);
      }
      .yn .n:hover {
        background: color-mix(in srgb, var(--p-negative) 22%, transparent);
      }
      .yn [aria-disabled='true'] {
        opacity: 0.5;
        cursor: default;
      }
      .yn :focus-visible {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
      }
      .ended {
        margin-top: auto;
        padding: 10px 12px;
        border-radius: calc(var(--p-radius) * 0.6);
        background: var(--p-surface-alt);
        font-size: 0.9em;
      }
      .ended b {
        color: var(--p-positive);
      }
      .spark {
        width: 100%;
        height: 40px;
        display: block;
      }
      .foot {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        font-size: 0.82em;
        color: var(--p-muted);
        margin-top: auto;
      }
      /* featured */
      :host([variant='featured']) .c {
        padding: calc(var(--p-space) * 3.5);
        gap: calc(var(--p-space) * 2.25);
        min-height: 320px;
      }
      .flag {
        background: var(--p-negative);
        color: #fff;
        font-family: var(--p-font);
        font-size: 0.75em;
        font-weight: 700;
        letter-spacing: 0.08em;
        padding: 3px 8px;
        border-radius: 4px;
        text-transform: uppercase;
      }
      .hero-meta {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        font-family: var(--p-font-mono);
        font-size: 0.85em;
        color: var(--p-muted);
        text-transform: uppercase;
      }
      :host([variant='featured']) .title {
        font-size: 2.1em;
        line-height: 1.15;
        letter-spacing: -0.02em;
        font-weight: 700;
        max-width: 620px;
      }
      :host([variant='featured']) .bars {
        gap: 10px;
        max-width: 560px;
      }
      :host([variant='featured']) .bar-row {
        grid-template-columns: minmax(80px, 26%) 1fr auto;
        font-size: 0.97em;
      }
      :host([variant='featured']) .track {
        height: 6px;
      }
      .actions {
        display: flex;
        gap: var(--p-space);
        margin-top: auto;
        align-items: center;
      }
      @container (max-width: 420px) {
        :host([variant='featured']) .c {
          padding: calc(var(--p-space) * 2.5);
        }
        :host([variant='featured']) .title {
          font-size: 1.6em;
        }
      }
      .sk {
        height: 100%;
        min-height: 150px;
      }
      dialog {
        padding: 0;
        border: 1px solid var(--p-border);
        border-radius: var(--p-radius);
        background: var(--p-bg);
        color: var(--p-text);
        width: min(420px, 94vw);
        max-height: 92vh;
      }
      dialog::backdrop {
        background: rgb(0 0 0 / 0.55);
      }
      .dlg-head {
        display: flex;
        align-items: start;
        gap: var(--p-space);
        padding: calc(var(--p-space) * 1.5) calc(var(--p-space) * 2) 0;
      }
      .dlg-head h3 {
        flex: 1;
        font-size: 1em;
      }
      .dlg-body {
        padding: calc(var(--p-space) * 1.5);
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.watched = !1, this.offWatch = j.on(() => this.syncWatched()), this.clock = setInterval(() => this.requestUpdate(), 6e4), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.seen?.disconnect(), this.seen = null, this.stopLive(), this.offWatch?.(), this.clock && clearInterval(this.clock);
  }
  onKitChanged() {
    super.onKitChanged(), this.stopLive(), this.load();
  }
  willUpdate(t) {
    super.willUpdate(t), (t.has("marketId") && t.get("marketId") !== void 0 || t.has("market") && t.get("market") !== void 0) && this.load(), t.has("prices") && this.prices && (this.livePrices = this.prices);
  }
  /** The market shown: the `market` property, else the one loaded for `market-id`. */
  get m() {
    return this.market ?? (this.loaded.state === "ready" ? this.loaded.data : null);
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    !this.market && this.marketId && P(t) === this.marketId && this.load();
  }
  syncWatched() {
    const t = this.m;
    this.watched = !!t && j.has(t.marketId);
  }
  async load() {
    const t = ++this.seq;
    if (!this.market && this.marketId) {
      this.loaded = { state: "loading" };
      try {
        const i = await this.api.market(this.marketId);
        if (t !== this.seq) return;
        this.loaded = { state: "ready", data: i };
      } catch (i) {
        t === this.seq && (this.loaded = { state: "error", error: i });
        return;
      }
    }
    const e = this.m;
    if (!e) return;
    if (this.syncWatched(), this.prices) this.livePrices = this.prices;
    else if (e.status !== "resolved")
      try {
        const i = await this.kit.feed.get(e.marketId);
        t === this.seq && (this.livePrices = i);
      } catch {
      }
    this.goLive(e), e.type === "binary" && e.status !== "resolved" && this.variant === "spark" && this.sparkFor !== e.marketId && this.whenVisible(() => {
      this.loadSpark(e, t);
    });
  }
  goLive(t) {
    t.status !== "open" || this.subscribedTo === t.marketId || (this.stopLive(), this.subscribedTo = t.marketId, this.unsubscribe = this.kit.feed.subscribe(t.marketId, (e) => this.livePrices = e));
  }
  stopLive() {
    this.unsubscribe?.(), this.unsubscribe = null, this.subscribedTo = null;
  }
  /** The last day of the first outcome's price: the spark line and the change figure. */
  async loadSpark(t, e) {
    this.sparkFor = t.marketId;
    try {
      const s = await this.api.chart(t.marketId, "1d"), i = t.outcomes[0]?.outcomeId, r = s.points.filter((a) => a.outcomeId === i).sort((a, l) => a.time - l.time).map((a) => a.close ?? a.price);
      e === this.seq && (this.spark = r);
    } catch {
      e === this.seq && (this.spark = []);
    }
  }
  priceOf(t) {
    const e = this.m;
    return e?.status === "resolved" ? e.winningOutcomeId === t ? 1 : 0 : this.livePrices?.outcomes?.find((i) => i.outcomeId === t)?.price ?? null;
  }
  marketUrl(t) {
    return this.href ? this.href.replace("{id}", encodeURIComponent(t.marketId)) : null;
  }
  outcomeUrl(t, e) {
    if (this.outcomeHref) return this.outcomeHref.replace("{id}", encodeURIComponent(t.marketId)).replace("{outcome}", encodeURIComponent(e));
    const s = this.marketUrl(t);
    return s ? `${s}${s.includes("?") ? "&" : "?"}outcome=${encodeURIComponent(e)}` : null;
  }
  selectMarket(t, e) {
    this.emit("market-select", { marketId: e.marketId, market: e }, !0) || t.preventDefault();
  }
  selectOutcome(t, e, s) {
    if (!this.emit("outcome-select", { marketId: e.marketId, outcomeId: s }, !0)) {
      t.preventDefault();
      return;
    }
    this.quickTrade && (t.preventDefault(), this.tradeOutcome = s, this.updateComplete.then(() => this.renderRoot.querySelector("dialog")?.showModal()));
  }
  closeTrade() {
    this.renderRoot.querySelector("dialog")?.close(), this.tradeOutcome = null;
  }
  toggleWatch(t, e) {
    t.preventDefault(), t.stopPropagation(), this.watched = j.toggle(e.marketId);
  }
  // ------------------------------------------------------------------ pieces
  /** At most one badge: resolved, closed/paused, last 24 hours, last week, first week. */
  badge(t) {
    if (U(t) !== "open") return this.renderStatus(U(t));
    const e = Date.now(), s = t.endTime ? new Date(t.endTime).getTime() : null;
    if (s !== null && s > e && s - e <= rt) {
      const i = Math.max(1, Math.floor((s - e) / 6e4)), r = i >= 60 ? this.t("card.badge.hoursLeft", { h: Math.floor(i / 60), m: i % 60 }) : this.t("card.badge.minutesLeft", { m: i });
      return n`<span class="chip urgent" part="badge">${r}</span>`;
    }
    return s !== null && s > e && s - e <= 7 * rt ? n`<span class="chip soon" part="badge">${this.t("card.badge.daysLeft", { n: Math.ceil((s - e) / rt) })}</span>` : e - new Date(t.createdAt).getTime() <= 7 * rt ? n`<span class="chip new" part="badge">${this.t("card.badge.new")}</span>` : h;
  }
  watchButton(t) {
    if (this.noWatch) return h;
    const e = this.t(this.watched ? "card.unwatch" : "card.watch");
    return n`<button type="button" class="watch" part="watch" aria-pressed=${this.watched ? "true" : "false"} aria-label=${e} title=${e} @click=${(s) => this.toggleWatch(s, t)}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill=${this.watched ? "currentColor" : "none"} stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"></path></svg>
    </button>`;
  }
  renderMeta(t) {
    const e = this.badge(t), s = this.variant === "quick" && e !== h ? h : n`<span>${this.t("card.volume", { amount: this.money(ct(t, this.livePrices).volumeSats, { compact: !0 }) })}</span>`;
    return n`<div class="meta">
      <span class="tag">${t.categories[0] ? z(t.categories[0]) : this.t(t.type === "binary" ? "markets.filter.binary" : "markets.filter.multiple")}</span>
      ${e}
      <span class="sp"></span>
      ${s}
      ${this.watchButton(t)}
    </div>`;
  }
  renderTitle(t) {
    const e = this.marketUrl(t);
    return e ? n`<a class="title" part="title" href=${e} @click=${(s) => this.selectMarket(s, t)}>${t.title}</a>` : n`<button type="button" class="title" part="title" @click=${(s) => this.selectMarket(s, t)}>${t.title}</button>`;
  }
  /** Change of the first outcome over the last day, from the chart and the live price. */
  dayChange(t) {
    const e = t.outcomes[0]?.outcomeId ?? "", s = this.livePrices?.outcomes?.find((r) => r.outcomeId === e)?.change1d;
    return typeof s == "number" && Number.isFinite(s) ? s : !this.spark || this.spark.length < 1 ? null : (this.priceOf(t.outcomes[0]?.outcomeId ?? "") ?? this.spark.at(-1)) - this.spark[0];
  }
  renderDelta(t) {
    if (this.noChange) return h;
    const e = this.dayChange(t);
    return e === null || Math.abs(e) < 5e-4 ? h : n`<span class="delta ${e > 0 ? "pos" : "neg"}" title=${this.t("card.changeDay")}>${e > 0 ? "▲" : "▼"} ${this.price(Math.abs(e))}</span>`;
  }
  renderChance(t) {
    const e = t.outcomes[0];
    return t.type !== "binary" || !e || t.status === "resolved" ? h : n`<div class="chance" part="chance"><span class="big num">${this.price(this.priceOf(e.outcomeId))}</span><span class="lbl">${this.t("card.chance", { outcome: e.title })}</span>${this.renderDelta(t)}</div>`;
  }
  /** Outcomes ranked for display: binary in order, multiple by price. */
  ranked(t) {
    const e = t.outcomes.map((s, i) => ({ o: s, i, price: this.priceOf(s.outcomeId) }));
    return t.type === "multiple" ? [...e].sort((s, i) => (i.price ?? -1) - (s.price ?? -1)) : e;
  }
  renderBars(t, e) {
    const s = this.ranked(t), i = s.slice(0, e);
    return n`<div class="bars" part="outcomes">
      ${i.map(({ o: r, i: a, price: l }) => {
      const d = /^other$/i.test(r.title), c = d ? "var(--p-muted)" : t.type === "binary" ? ht(a) : ht(0), u = t.status === "resolved" && t.winningOutcomeId === r.outcomeId;
      return n`<div class="bar-row ${d ? "other" : ""}">
          <span class="n ${u ? "win" : ""}" title=${r.title}>${u ? "✓ " : ""}${r.title}</span>
          <span class="track" aria-hidden="true"><span style="width:${Math.round((l ?? 0) * 100)}%;background:${c}"></span></span>
          <span class="p num">${this.price(l)}</span>
        </div>`;
    })}
      ${s.length > i.length ? n`<span class="muted small">${this.t("markets.more", { n: s.length - i.length })}</span>` : h}
    </div>`;
  }
  /** Ended markets: the winner, voided, or waiting for resolution. */
  renderEnded(t) {
    if (t.status === "resolved") {
      const e = t.outcomes.find((s) => s.outcomeId === t.winningOutcomeId);
      return n`<div class="ended" part="ended">${e ? n`${this.t("card.resolvedTo", { outcome: "" })}<b>${e.title}</b>` : this.t("card.voided")}</div>`;
    }
    return t.status === "closed" ? n`<div class="ended muted" part="ended">${t.voided ? this.t("card.voided") : this.t("card.awaiting")}</div>` : null;
  }
  renderDefault(t) {
    const e = t.endTime && new Date(t.endTime).getTime() < Date.now();
    return n`<article class="card c" part="card">
      ${this.renderMeta(t)} ${this.renderTitle(t)} ${this.renderChance(t)} ${this.renderBars(t, this.maxOutcomes ?? 3)}
      ${this.renderEnded(t) ?? h}
      <div class="foot">
        <span>${this.t("markets.traders", { n: ct(t, this.livePrices).traderCount })}</span>
        ${t.endTime ? n`<span>${this.t(e ? "markets.ended" : "markets.ends", { when: this.relative(t.endTime) })}</span>` : h}
      </div>
    </article>`;
  }
  renderQuick(t, e) {
    const [s, i] = t.outcomes, r = t.status === "open", a = (c, u) => {
      const m = n`${c.title} <span class="num">${this.price(this.priceOf(c.outcomeId))}</span>`, f = this.outcomeUrl(t, c.outcomeId);
      return r ? f && !this.quickTrade ? n`<a class=${u} part="outcome" href=${f} @click=${(p) => this.selectOutcome(p, t, c.outcomeId)}>${m}</a>` : n`<button type="button" class=${u} part="outcome" @click=${(p) => this.selectOutcome(p, t, c.outcomeId)}>${m}</button>` : n`<span class=${u} aria-disabled="true">${m}</span>`;
    }, l = this.renderEnded(t), d = l ?? (t.type === "binary" && s && i ? n`<div class="yn">${a(s, "y")}${a(i, "n")}</div>` : this.renderBars(t, this.maxOutcomes ?? 3));
    return n`<article class="card c" part="card">
      ${this.renderMeta(t)} ${this.renderTitle(t)} ${e ? this.renderChance(t) : h} ${e && t.type === "binary" && !l ? this.renderSpark() : h} ${d}
    </article>`;
  }
  renderSpark() {
    const t = this.spark;
    if (!t || t.length < 2) return n`<svg class="spark" viewBox="0 0 100 30" aria-hidden="true"></svg>`;
    const e = Math.min(...t), i = Math.max(...t) - e || 0.01, r = t.map((l, d) => `${(d / (t.length - 1) * 100).toFixed(1)},${(28 - (l - e) / i * 26).toFixed(1)}`).join(" "), a = t.at(-1) >= t[0];
    return n`<svg class="spark" part="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      ${H`<polyline points=${r} fill="none" stroke=${a ? "var(--p-positive)" : "var(--p-negative)"} stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline>`}
    </svg>`;
  }
  renderFeatured(t) {
    const e = this.marketUrl(t), s = [t.categories[0] ? z(t.categories[0]) : null, this.t("card.volume", { amount: this.money(t.volumeSats, { compact: !0 }) }), t.endTime ? this.t("markets.ends", { when: this.date(t.endTime) }) : null].filter(Boolean).join(" · ");
    return n`<article class="card c" part="card">
      <div class="hero-meta"><span class="flag">${this.t("card.featured")}</span><span>${s}</span>${this.badge(t)}<span style="flex:1"></span>${this.watchButton(t)}</div>
      ${this.renderTitle(t)} ${t.type === "binary" ? this.renderChance(t) : h} ${this.renderBars(t, this.maxOutcomes ?? 4)} ${this.renderEnded(t) ?? h}
      <div class="actions">
        ${e ? n`<a class="btn primary" part="trade" href=${e} @click=${(i) => this.selectMarket(i, t)}>${this.t("card.trade")}</a>` : n`<button type="button" class="btn primary" part="trade" @click=${(i) => this.selectMarket(i, t)}>${this.t("card.trade")}</button>`}
        <slot name="actions"></slot>
      </div>
    </article>`;
  }
  /** The trade panel in a dialog (`quick-trade`). */
  renderDialog(t) {
    return this.quickTrade ? n`<dialog part="dialog" aria-label=${this.t("card.quickTrade", { market: t.title })} @close=${() => this.tradeOutcome = null} @click=${(e) => e.target === e.currentTarget && this.closeTrade()}>
      <div class="dlg-head"><h3>${t.title}</h3><button type="button" class="btn sm" @click=${() => this.closeTrade()}>${this.t("common.close")}</button></div>
      <div class="dlg-body">
        ${this.tradeOutcome ? n`<predyx-trade .market=${t} .marketId=${t.marketId} .outcomeId=${this.tradeOutcome} .livePrices=${this.livePrices} .baseUrl=${this.baseUrl} .locale=${this.locale} .theme=${this.theme}></predyx-trade>` : h}
      </div>
    </dialog>` : h;
  }
  render() {
    if (!this.market) {
      if (this.loaded.state === "idle" || this.loaded.state === "loading")
        return n`<div class="skeleton sk" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
      if (this.loaded.state === "error") return n`<div class="card c" part="card">${this.renderError(this.loaded.error, () => {
        this.load();
      })}</div>`;
    }
    const t = this.m;
    if (!t) return n`<div class="card c state" part="card"><p>${this.t("market.select")}</p></div>`;
    const e = this.variant === "quick" ? this.renderQuick(t, !1) : this.variant === "spark" ? this.renderQuick(t, !0) : this.variant === "featured" ? this.renderFeatured(t) : this.renderDefault(t);
    return n`${e}${this.renderDialog(t)}`;
  }
}
S("predyx-market-card", rs);
const as = ["trending", "newest", "ending", "volume"], os = { trending: "markets.sort.trending", newest: "markets.sort.newest", ending: "markets.sort.ending", volume: "markets.sort.highStakes" }, ns = [7, 30, 90], ls = [1e4, 5e4, 1e5, 1e6], ds = 864e5;
class cs extends _ {
  constructor() {
    super(), this.seq = 0, this.soon = null, this.searchTimer = null, this.observer = null, this.timer = null, this.paused = !1, this.offWatch = null, this.allCategories = null, this.shownCount = 0, this.status = "open", this.sort = "trending", this.limit = 50, this.noSearch = !1, this.noFilters = !1, this.noHeader = !1, this.layout = "grid", this.card = "default", this.query = "", this.category = null, this.watchlist = !1, this.infinite = !1, this.autoplay = 7e3, this.quickTrade = !1, this.hideEmpty = !1, this.list = { state: "idle" }, this.prices = /* @__PURE__ */ new Map(), this.moreLoading = !1, this.slide = 0, this.watchedIds = [];
  }
  static {
    this.properties = {
      status: { type: String, reflect: !0 },
      sort: { type: String },
      limit: { type: Number },
      href: { type: String },
      heading: { type: String },
      noSearch: { type: Boolean, attribute: "no-search" },
      noFilters: { type: Boolean, attribute: "no-filters" },
      noHeader: { type: Boolean, attribute: "no-header" },
      layout: { type: String, reflect: !0 },
      card: { type: String },
      type: { type: String },
      max: { type: Number },
      moreHref: { type: String, attribute: "more-href" },
      query: { type: String, attribute: "q" },
      category: { type: String },
      endsWithin: { type: Number, attribute: "ends-within" },
      minVolume: { type: Number, attribute: "min-volume" },
      watchlist: { type: Boolean },
      exclude: { type: String },
      infinite: { type: Boolean },
      autoplay: { type: Number },
      quickTrade: { type: Boolean, attribute: "quick-trade" },
      hideEmpty: { type: Boolean, attribute: "hide-empty" },
      list: { state: !0 },
      prices: { state: !0 },
      moreLoading: { state: !0 },
      slide: { state: !0 },
      watchedIds: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      header {
        display: grid;
        gap: calc(var(--p-space) * 1.5);
        margin-bottom: calc(var(--p-space) * 2);
      }
      .title {
        display: flex;
        align-items: center;
        gap: var(--p-space);
      }
      .title h2 {
        flex: 1;
      }
      ::slotted([slot='logo']) {
        max-height: 32px;
        width: auto;
      }
      .controls {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: var(--p-space);
      }
      .search {
        position: relative;
      }
      .search svg {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--p-muted);
        pointer-events: none;
      }
      .search .input {
        padding-left: 34px;
      }
      .filters,
      .more-filters {
        display: flex;
        flex-wrap: wrap;
        gap: var(--p-space);
        align-items: center;
        justify-content: space-between;
      }
      .more-filters {
        justify-content: flex-start;
      }
      .more-filters select {
        min-height: 34px;
        width: auto;
        font-size: 0.9em;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .chip {
        min-height: 32px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--p-border);
        background: var(--p-surface);
        cursor: pointer;
        font-size: 0.88em;
        font-weight: 600;
        color: var(--p-muted);
      }
      .chip[aria-pressed='true'] {
        background: var(--p-primary);
        border-color: var(--p-primary);
        color: var(--p-on-primary);
      }
      .tabs {
        min-width: 220px;
      }
      .tabs.sm {
        min-width: 0;
      }
      .see-all {
        font-size: 0.88em;
        color: var(--p-muted);
        text-decoration: none;
        white-space: nowrap;
      }
      .see-all:hover {
        color: var(--p-text);
      }
      .reset {
        all: unset;
        cursor: pointer;
        font-size: 0.88em;
        color: var(--p-muted);
        text-decoration: underline;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: calc(var(--p-space) * 1.5);
        grid-template-columns: 1fr;
      }
      li {
        min-width: 0;
      }
      @container (min-width: 560px) {
        ul {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @container (min-width: 900px) {
        ul {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }
      @container (max-width: 420px) {
        .controls {
          grid-template-columns: 1fr;
        }
      }
      :host([layout='strip']) ul {
        display: flex;
        overflow-x: auto;
        padding-bottom: 6px;
        scroll-snap-type: x proximity;
        scrollbar-width: thin;
        scrollbar-color: var(--p-border) transparent;
      }
      :host([layout='strip']) li {
        flex: 0 0 240px;
        scroll-snap-align: start;
      }
      ul.single,
      :host([layout='carousel']) ul {
        grid-template-columns: 1fr !important;
      }
      .carousel {
        position: relative;
      }
      .dots {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 6px;
        margin-top: var(--p-space);
      }
      .dots button.dot {
        all: unset;
        cursor: pointer;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--p-border);
      }
      .dots button.dot[aria-current='true'] {
        background: var(--p-primary);
        width: 18px;
        border-radius: 4px;
      }
      .dots .btn {
        min-height: 28px;
      }
      .table-wrap {
        overflow-x: auto;
      }
      td.t a,
      td.t button {
        all: unset;
        cursor: pointer;
        font-weight: 600;
        color: var(--p-text);
      }
      td.t a:hover,
      td.t button:hover {
        text-decoration: underline;
      }
      td.t .tag {
        display: block;
        font-size: 0.78em;
        color: var(--p-muted);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .sk {
        height: 150px;
      }
      .more {
        display: flex;
        justify-content: center;
        margin-top: calc(var(--p-space) * 2);
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.watchedIds = j.ids(), this.offWatch = j.on(() => this.watchedIds = j.ids()), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.observer?.disconnect(), this.offWatch?.(), this.timer && clearInterval(this.timer), this.timer = null;
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  // willUpdate, not updated: state set here is part of this render, not a second update.
  willUpdate(t) {
    super.willUpdate(t), t.has("status") && t.get("status") !== void 0 && this.load();
    for (const e of ["sort", "category", "type"]) t.has(e) && t.get(e) !== void 0 && this.load(!0);
    t.has("query") && t.get("query") !== void 0 && (this.searchTimer && clearTimeout(this.searchTimer), this.searchTimer = setTimeout(() => {
      this.load(!0);
    }, 300));
  }
  updated(t) {
    super.updated(t), this.watchEnd(), this.runCarousel();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    P(t) && (this.soon && clearTimeout(this.soon), this.soon = setTimeout(() => {
      this.load(!0);
    }, 500));
  }
  async loadCategories() {
    if (!(this.noFilters || this.allCategories))
      try {
        const { categories: t } = await this.api.categories();
        this.allCategories = (t ?? []).filter((e) => e.openMarketCount > 0 || this.status !== "open").map((e) => e.slug).sort(), this.requestUpdate();
      } catch {
      }
  }
  async load(t = !1) {
    this.loadCategories();
    const e = ++this.seq;
    (!t || this.list.state !== "ready") && (this.list = { state: "loading" });
    try {
      const s = await this.api.markets(this.serverQuery());
      if (e !== this.seq) return;
      this.list = { state: "ready", data: { markets: s.markets ?? [], nextCursor: s.nextCursor ?? null } }, this.loadPrices(s.markets ?? [], e);
    } catch (s) {
      e === this.seq && (!t || this.list.state !== "ready") && (this.list = { state: "error", error: s });
    }
  }
  async loadMore() {
    if (this.list.state !== "ready" || !this.list.data.nextCursor || this.moreLoading) return;
    const t = this.seq;
    this.moreLoading = !0;
    try {
      const e = await this.api.markets({ ...this.serverQuery(), cursor: this.list.data.nextCursor });
      if (t !== this.seq || this.list.state !== "ready") return;
      this.list = { state: "ready", data: { markets: [...this.list.data.markets, ...e.markets ?? []], nextCursor: e.nextCursor ?? null } }, this.loadPrices(e.markets ?? [], t);
    } catch (e) {
      this.emit("error", { source: "markets", error: e });
    } finally {
      this.moreLoading = !1;
    }
  }
  /**
   * Filtering, search and sort run on the server, so a filtered or sorted view covers the whole
   * catalogue and pages on. With `max` only that many (plus the one left out) are asked for.
   */
  serverQuery() {
    const t = this.max ? Math.min(100, this.max + (this.exclude ? 1 : 0) + (this.status === "open" ? 4 : 0)) : this.limit;
    return {
      status: this.status,
      sort: this.sort,
      category: this.category ?? void 0,
      type: this.type,
      q: this.query.trim() || void 0,
      limit: t
    };
  }
  /**
   * Prices of the markets this list shows, from the shared feed: every list and card on the page
   * that needs prices gets them in one bulk request (50 markets per call), then live.
   */
  async loadPrices(t, e) {
    const i = (this.max ? t.slice(0, this.max + 1) : t).filter((l) => l.status !== "resolved"), r = await Promise.allSettled(i.map((l) => this.kit.feed.get(l.marketId)));
    if (e !== this.seq) return;
    const a = new Map(this.prices);
    for (const l of r) l.status === "fulfilled" && a.set(l.value.marketId, l.value);
    this.prices = a;
  }
  /** `infinite`: the next page loads when the end of the list scrolls into view. */
  watchEnd() {
    const t = this.renderRoot.querySelector(".end");
    !this.infinite || !t || typeof IntersectionObserver > "u" || (this.observer?.disconnect(), this.observer = new IntersectionObserver((e) => e.some((s) => s.isIntersecting) && void this.loadMore(), { rootMargin: "300px" }), this.observer.observe(t));
  }
  runCarousel() {
    const t = this.layout === "carousel" && this.autoplay > 0;
    t && !this.timer && (this.timer = setInterval(() => !this.paused && !document.hidden && this.go(1), this.autoplay)), !t && this.timer && (clearInterval(this.timer), this.timer = null);
  }
  go(t) {
    const e = this.shownCount;
    e > 0 && (this.slide = (this.slide + t + e) % e);
  }
  visible(t) {
    const e = Date.now(), s = (a) => a.endTime ? new Date(a.endTime).getTime() : 1 / 0, i = (a) => BigInt(a.volumeSats || "0"), r = t.filter(
      (a) => (
        // The status filter is also applied here, in case a backend ignores it.
        (this.status === "all" || this.status === "resolved" == (a.status === "resolved")) && // an 'open' list shows only markets that can be traded now (not past their end time, not paused)
        (this.status !== "open" || U(a) === "open") && (!this.category || a.categories.includes(this.category)) && (!this.type || a.type === this.type) && (!this.exclude || a.marketId !== this.exclude) && (!this.watchlist || this.watchedIds.includes(a.marketId)) && (!this.endsWithin || s(a) >= e && s(a) <= e + this.endsWithin * ds) && // search runs on the server (q=…)
        (!this.minVolume || i(a) >= BigInt(Math.floor(this.minVolume)))
      )
    );
    return this.max ? r.slice(0, this.max) : r;
  }
  get filtered() {
    return !!(this.query || this.category || this.type || this.endsWithin || this.minVolume || this.watchlist);
  }
  /** Filters only the browser applies (the API has no such parameter): paging stops under them. */
  get filteredHere() {
    return !!(this.endsWithin || this.minVolume || this.watchlist);
  }
  resetFilters() {
    this.query = "", this.category = null, this.type = void 0, this.endsWithin = void 0, this.minVolume = void 0, this.watchlist = !1;
  }
  render() {
    const t = this.list.state === "ready" ? this.list.data : null, e = this.allCategories ?? (t ? [...new Set(t.markets.flatMap((i) => i.categories))].sort() : []), s = t ? this.visible(t.markets) : [];
    return this.shownCount = s.length, this.slide >= s.length && (this.slide = 0), this.hideEmpty && this.list.state !== "loading" && this.list.state !== "idle" && s.length === 0 ? h : n`
      <section part="root" aria-labelledby="h" aria-busy=${this.list.state === "loading" ? "true" : "false"}>
        ${this.noHeader ? h : this.renderHeader(t, e, s)}
        ${this.renderBody(t, s)}
      </section>
    `;
  }
  renderHeader(t, e, s) {
    const i = (r, a, l, d) => n`<label class="sr-only">${r}</label><select class="input" aria-label=${r} .value=${a} @change=${(c) => d(c.target.value)}>
        ${l.map(([c, u]) => n`<option value=${c} ?selected=${c === a}>${u}</option>`)}
      </select>`;
    return n`<header>
      <div class="title">
        <slot name="logo"></slot>
        <h2 id="h">${this.heading ?? this.t("markets.title")}</h2>
        ${t && !this.moreHref ? n`<span class="muted small" aria-live="polite">${this.t("markets.count", { n: s.length })}</span>` : h}
        <slot name="actions"></slot>
        ${this.moreHref ? n`<a class="see-all" part="see-all" href=${this.moreHref}>${this.t("markets.seeAll")} →</a>` : h}
      </div>
      ${this.noSearch && this.noFilters ? h : n`<div class="controls">
            ${this.noSearch ? n`<span></span>` : n`<div class="search">
                  <label class="sr-only" for="q">${this.t("markets.search")}</label>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
                  <input id="q" class="input" type="search" part="search" placeholder=${this.t("markets.searchPlaceholder")} .value=${this.query} @input=${(r) => this.query = r.target.value} />
                </div>`}
            ${this.noFilters ? h : n`<div class="field">${i(this.t("markets.sort"), this.sort, as.map((r) => [r, this.t(os[r])]), (r) => this.sort = r)}</div>`}
          </div>`}
      ${this.noFilters ? h : n`<div class="filters">
              <div class="tabs" role="group" aria-label=${this.t("markets.status")}>
                ${["open", "resolved", "all"].map(
      (r) => n`<button type="button" aria-pressed=${this.status === r ? "true" : "false"} @click=${() => this.status = r}>${this.t(`markets.filter.${r}`)}</button>`
    )}
              </div>
              ${e.length > 1 ? n`<div class="chips" role="group" aria-label=${this.t("markets.categories")}>
                    <button type="button" class="chip" aria-pressed=${this.category ? "false" : "true"} @click=${() => this.category = null}>${this.t("markets.allCategories")}</button>
                    ${e.map((r) => n`<button type="button" class="chip" aria-pressed=${this.category === r ? "true" : "false"} @click=${() => this.category = this.category === r ? null : r}>${z(r)}</button>`)}
                  </div>` : h}
            </div>
            <div class="more-filters" part="filters">
              ${i(this.t("markets.filter.endsWithin"), String(this.endsWithin ?? ""), [["", this.t("markets.filter.anyTime")], ...ns.map((r) => [String(r), this.t("markets.filter.days", { n: r })])], (r) => this.endsWithin = r ? Number(r) : void 0)}
              ${i(this.t("markets.filter.type"), this.type ?? "", [["", this.t("markets.filter.anyType")], ["binary", this.t("markets.filter.binary")], ["multiple", this.t("markets.filter.multiple")]], (r) => this.type = r || void 0)}
              ${i(this.t("markets.filter.minVolume"), String(this.minVolume ?? ""), [["", this.t("markets.filter.anyVolume")], ...ls.map((r) => [String(r), `≥ ${this.money(r, { compact: !0 })}`])], (r) => this.minVolume = r ? Number(r) : void 0)}
              <button type="button" class="chip" aria-pressed=${this.watchlist ? "true" : "false"} @click=${() => this.watchlist = !this.watchlist}>★ ${this.t("markets.filter.watchlist")}</button>
              <div class="tabs sm" role="group" aria-label=${this.t("markets.layout")}>
                ${["grid", "table"].map((r) => n`<button type="button" aria-pressed=${this.layout === r ? "true" : "false"} @click=${() => this.layout = r}>${this.t(`markets.layout.${r}`)}</button>`)}
              </div>
              ${this.filtered ? n`<button type="button" class="reset" @click=${() => this.resetFilters()}>${this.t("markets.filter.reset")}</button>` : h}
            </div>`}
    </header>`;
  }
  renderBody(t, e) {
    const s = this.card === "featured" || this.max === 1 || this.layout === "carousel";
    if (this.list.state === "loading" || this.list.state === "idle") {
      const r = s ? 1 : Math.min(this.max ?? 6, 6);
      return n`<ul aria-hidden="true" class=${s ? "single" : ""}>${Array.from({ length: r }, () => n`<li><div class="skeleton sk" style=${this.card === "featured" ? "height:280px" : ""}></div></li>`)}</ul><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    }
    if (this.list.state === "error") return this.renderError(this.list.error, () => {
      this.load();
    });
    if (this.watchlist && !this.watchedIds.length) return n`<div class="state" part="empty"><p>${this.t("markets.watchEmpty")}</p></div>`;
    if (!t || t.markets.length === 0) return n`<div class="state" part="empty"><p>${this.t("markets.empty")}</p></div>`;
    if (e.length === 0)
      return n`<div class="state" part="empty"><p>${this.t("markets.noMatch")}</p>${this.filtered && !this.noFilters ? n`<button type="button" class="btn sm" @click=${() => this.resetFilters()}>${this.t("markets.filter.reset")}</button>` : h}</div>`;
    const i = t.nextCursor && !this.max && !this.filteredHere;
    return n`
      ${this.layout === "table" ? this.renderTable(e) : this.layout === "carousel" ? this.renderCarousel(e) : n`<ul part="list" class=${s ? "single" : ""}>${e.map((r) => n`<li>${this.card_(r)}</li>`)}</ul>`}
      ${i ? this.infinite ? n`<div class="end more" aria-hidden=${this.moreLoading ? "false" : "true"}>${this.moreLoading ? n`<span class="muted small">${this.t("common.loading")}</span>` : h}</div>` : n`<div class="more"><button class="btn" ?disabled=${this.moreLoading} @click=${() => {
      this.loadMore();
    }}>${this.moreLoading ? this.t("common.loading") : this.t("common.loadMore")}</button></div>` : h}
    `;
  }
  card_(t, e = this.card) {
    return n`<predyx-market-card
      part="market"
      exportparts="card: market-card, title: market-title"
      .market=${t}
      .prices=${this.prices.get(t.marketId)}
      .variant=${e}
      .href=${this.href}
      .quickTrade=${this.quickTrade}
      .baseUrl=${this.baseUrl}
      .locale=${this.locale}
      .theme=${this.theme}
    ></predyx-market-card>`;
  }
  renderCarousel(t) {
    const e = Math.min(this.slide, t.length - 1);
    return n`<div
      class="carousel"
      part="carousel"
      aria-roledescription="carousel"
      @mouseenter=${() => this.paused = !0}
      @mouseleave=${() => this.paused = !1}
      @focusin=${() => this.paused = !0}
      @focusout=${() => this.paused = !1}
    >
      <div role="group" aria-roledescription="slide" aria-label=${this.t("markets.slide", { n: e + 1, total: t.length })}>${this.card_(t[e], this.card === "default" ? "featured" : this.card)}</div>
      ${t.length > 1 ? n`<div class="dots">
            <button type="button" class="btn sm" aria-label=${this.t("markets.prev")} @click=${() => this.go(-1)}>‹</button>
            ${t.map((s, i) => n`<button type="button" class="dot" aria-label=${this.t("markets.slide", { n: i + 1, total: t.length })} aria-current=${i === e ? "true" : "false"} @click=${() => this.slide = i}></button>`)}
            <button type="button" class="btn sm" aria-label=${this.t("markets.next")} @click=${() => this.go(1)}>›</button>
          </div>` : h}
    </div>`;
  }
  renderTable(t) {
    const e = (i) => {
      const r = this.prices.get(i.marketId);
      if (i.status === "resolved") return i.outcomes.find((d) => d.outcomeId === i.winningOutcomeId)?.title ?? "—";
      const a = i.outcomes.map((d) => ({ o: d, p: r?.outcomes?.find((c) => c.outcomeId === d.outcomeId)?.price ?? null })), l = i.type === "binary" ? a[0] : [...a].sort((d, c) => (c.p ?? -1) - (d.p ?? -1))[0];
      return l ? `${l.o.title} ${this.price(l.p)}` : "—";
    }, s = (i) => {
      const r = (a) => {
        this.emit("market-select", { marketId: i.marketId, market: i }, !0) || a.preventDefault();
      };
      return this.href ? n`<a href=${this.href.replace("{id}", encodeURIComponent(i.marketId))} @click=${r}>${i.title}</a>` : n`<button type="button" @click=${r}>${i.title}</button>`;
    };
    return n`<div class="table-wrap card" style="padding:0"><table part="table">
      <thead><tr><th>${this.t("markets.col.market")}</th><th>${this.t("markets.col.chance")}</th><th class="r">${this.t("markets.col.volume")}</th><th class="r">${this.t("markets.col.traders")}</th><th>${this.t("markets.col.ends")}</th></tr></thead>
      <tbody>
        ${t.map(
      (i) => n`<tr>
            <td class="t">${i.categories[0] ? n`<span class="tag">${z(i.categories[0])}</span>` : h}${s(i)} ${i.status !== "open" ? this.renderStatus(i.status) : h}</td>
            <td class="num">${e(i)}</td>
            <td class="r num">${this.money(i.volumeSats, { compact: !0 })}</td>
            <td class="r num">${i.traderCount}</td>
            <td class="muted">${i.endTime ? this.relative(i.endTime) : "—"}</td>
          </tr>`
    )}
      </tbody>
    </table></div>`;
  }
}
S("predyx-markets", cs);
const Q = 220, I = { top: 12, right: 44, bottom: 24, left: 8 };
class hs extends F {
  constructor() {
    super(), this.ro = null, this.series = [], this.locale = "en", this.label = "", this.emptyText = "", this.priceFormat = "percent", this.width = 600, this.cursor = null;
  }
  static {
    this.properties = {
      series: { attribute: !1 },
      locale: { type: String },
      label: { type: String },
      emptyText: { type: String, attribute: "empty-text" },
      priceFormat: { type: String, attribute: "price-format" },
      width: { state: !0 },
      cursor: { state: !0 }
    };
  }
  static {
    this.styles = x`
    :host {
      display: block;
      position: relative;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      touch-action: pan-y;
    }
    svg:focus-visible {
      outline: 2px solid var(--p-focus, #2952e3);
      outline-offset: 2px;
      border-radius: 4px;
    }
    .grid {
      stroke: var(--p-border, #dfe3ea);
      stroke-width: 1;
    }
    .axis {
      fill: var(--p-muted, #5b6475);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .cross {
      stroke: var(--p-muted, #5b6475);
      stroke-dasharray: 3 3;
    }
    .tip {
      position: absolute;
      top: 4px;
      pointer-events: none;
      background: var(--p-surface, #fff);
      border: 1px solid var(--p-border, #dfe3ea);
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      box-shadow: 0 2px 8px rgb(0 0 0 / 0.12);
      white-space: nowrap;
      transform: translateX(-50%);
    }
    .tip b {
      font-variant-numeric: tabular-nums;
    }
    .sw {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 4px;
    }
    .empty {
      display: grid;
      place-items: center;
      height: ${Q}px;
      color: var(--p-muted, #5b6475);
      font-size: 0.9em;
      border: 1px dashed var(--p-border, #dfe3ea);
      border-radius: 8px;
    }
  `;
  }
  connectedCallback() {
    super.connectedCallback(), this.ro = new ResizeObserver((t) => {
      const e = Math.round(t[0]?.contentRect.width ?? 0);
      e > 0 && Math.abs(e - this.width) > 2 && (this.width = e);
    }), this.ro.observe(this);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.ro?.disconnect();
  }
  /** All distinct timestamps, sorted: the cursor moves over these. */
  times() {
    const t = /* @__PURE__ */ new Set();
    for (const e of this.series) for (const s of e.points) t.add(s.t);
    return [...t].sort((e, s) => e - s);
  }
  valueAt(t, e) {
    let s = null;
    for (const i of t.points) {
      if (i.t > e) break;
      s = i.p;
    }
    return s;
  }
  render() {
    const t = this.series.filter((b) => b.points.length > 0);
    if (!t.length) return n`<div class="empty" role="img" aria-label=${this.emptyText}>${this.emptyText}</div>`;
    const e = Math.max(240, this.width), s = this.times(), i = s[0], r = s.at(-1);
    let a = 1, l = 0;
    for (const b of t) for (const w of b.points)
      a = Math.min(a, w.p), l = Math.max(l, w.p);
    a = Math.max(0, Math.floor((a - 0.05) * 20) / 20), l = Math.min(1, Math.ceil((l + 0.05) * 20) / 20), l - a < 0.1 && (l = Math.min(1, a + 0.1), a = Math.max(0, l - 0.1));
    const d = e - I.left - I.right, c = Q - I.top - I.bottom, u = (b) => I.left + (r === i ? d : (b - i) / (r - i) * d), m = (b) => I.top + (1 - (b - a) / (l - a)) * c, f = [0, 0.25, 0.5, 0.75, 1].map((b) => a + (l - a) * b), p = r - i, v = new Intl.DateTimeFormat(this.locale, p < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : p < 400 * 86400 ? { month: "short", day: "numeric" } : { year: "numeric", month: "short" }), g = p > 0 ? [0, 1 / 3, 2 / 3, 1].map((b) => i + p * b) : [i], y = this.cursor, k = y !== null ? s[Math.max(0, Math.min(s.length - 1, y))] : void 0, O = (b) => {
      let w = "";
      return b.points.forEach((_t, ne) => {
        const At = u(_t.t).toFixed(1), Mt = m(_t.p).toFixed(1);
        ne === 0 ? w += `M${At},${Mt}` : w += `H${At}V${Mt}`;
      }), b.points.at(-1).t < r && (w += `H${u(r).toFixed(1)}`), w;
    };
    return n`
      <svg
        viewBox="0 0 ${e} ${Q}"
        role="img"
        tabindex="0"
        aria-label=${this.label}
        @pointermove=${(b) => this.onPointer(b, e, s, u)}
        @pointerleave=${() => this.cursor = null}
        @keydown=${(b) => this.onKey(b, s.length)}
        @blur=${() => this.cursor = null}
      >
        ${f.map(
      (b) => H`<line class="grid" x1=${I.left} x2=${e - I.right} y1=${m(b)} y2=${m(b)}></line>
            <text class="axis" x=${e - I.right + 6} y=${m(b) + 4}>${yt(b, this.locale, this.priceFormat)}</text>`
    )}
        ${g.map((b, w) => H`<text class="axis" x=${u(b)} y=${Q - 6} text-anchor=${w === 0 ? "start" : w === g.length - 1 ? "end" : "middle"}>${v.format(new Date(b * 1e3))}</text>`)}
        ${t.map((b) => H`<path d=${O(b)} fill="none" stroke=${b.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></path>`)}
        ${k !== void 0 ? H`<line class="cross" x1=${u(k)} x2=${u(k)} y1=${I.top} y2=${Q - I.bottom}></line>
            ${t.map((b) => {
      const w = this.valueAt(b, k);
      return w === null ? h : H`<circle cx=${u(k)} cy=${m(w)} r="4" fill=${b.color} stroke="var(--p-surface, #fff)" stroke-width="2"></circle>`;
    })}` : h}
      </svg>
      ${k !== void 0 ? n`<div class="tip" style="left:${Math.min(Math.max(u(k) / e, 0.15), 0.85) * 100}%" aria-live="polite">
            <div>${new Intl.DateTimeFormat(this.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(k * 1e3))}</div>
            ${t.map((b) => n`<div><span class="sw" style="background:${b.color}"></span>${b.label} <b>${yt(this.valueAt(b, k), this.locale, this.priceFormat)}</b></div>`)}
          </div>` : h}
    `;
  }
  onPointer(t, e, s, i) {
    const a = t.currentTarget.getBoundingClientRect(), l = (t.clientX - a.left) / a.width * e;
    let d = 0, c = 1 / 0;
    s.forEach((u, m) => {
      const f = Math.abs(i(u) - l);
      f < c && (c = f, d = m);
    }), this.cursor = d;
  }
  onKey(t, e) {
    if (!e) return;
    const s = this.cursor ?? e - 1, i = t.shiftKey ? Math.max(1, Math.round(e / 10)) : 1;
    let r = null;
    if (t.key === "ArrowLeft") r = Math.max(0, s - i);
    else if (t.key === "ArrowRight") r = Math.min(e - 1, s + i);
    else if (t.key === "Home") r = 0;
    else if (t.key === "End") r = e - 1;
    else if (t.key === "Escape") {
      this.cursor = null;
      return;
    }
    r !== null && (t.preventDefault(), this.cursor = r);
  }
}
S("predyx-chart", hs);
const us = ["15m", "1d", "1w", "1m", "1y", "all"];
class ps extends _ {
  constructor() {
    super(), this.seq = 0, this.unsubscribe = null, this.offMode = null, this.bookTimer = null, this.resizer = null, this.period = "1d", this.noTrade = !1, this.noBook = !1, this.market = { state: "idle" }, this.prices = null, this.chart = { state: "idle" }, this.book = { state: "idle" }, this.feedMode = "off", this.trades = [], this.narrow = !1, this.sheetOpen = !1;
  }
  static {
    this.properties = {
      marketId: { type: String, attribute: "market-id", reflect: !0 },
      outcomeId: { type: String, attribute: "outcome-id" },
      period: { type: String },
      noTrade: { type: Boolean, attribute: "no-trade" },
      noBook: { type: Boolean, attribute: "no-book" },
      market: { state: !0 },
      prices: { state: !0 },
      chart: { state: !0 },
      book: { state: !0 },
      feedMode: { state: !0 },
      trades: { state: !0 },
      narrow: { state: !0 },
      sheetOpen: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      .layout {
        display: grid;
        gap: calc(var(--p-space) * 2);
        grid-template-columns: minmax(0, 1fr);
      }
      @container (min-width: 860px) {
        .layout.with-trade {
          grid-template-columns: minmax(0, 1fr) 340px;
          align-items: start;
        }
        .side {
          position: sticky;
          top: calc(var(--p-space) * 2);
        }
      }
      .dock {
        position: sticky;
        bottom: 0;
        z-index: 5;
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: 1fr;
        gap: var(--p-space);
        padding: var(--p-space) 0 calc(var(--p-space) + env(safe-area-inset-bottom, 0px));
        background: linear-gradient(to top, var(--p-bg, #fff) 75%, transparent);
      }
      .dock .btn {
        min-height: 48px;
        display: flex;
        justify-content: space-between;
        gap: var(--p-space);
        font-weight: 600;
      }
      .dock .btn.buy {
        background: var(--p-positive);
        border-color: var(--p-positive);
        color: var(--p-on-positive, #fff);
      }
      .dock .btn.sell {
        background: var(--p-negative);
        border-color: var(--p-negative);
        color: var(--p-on-negative, #fff);
      }
      dialog.sheet {
        margin: auto 0 0 0;
        width: 100%;
        max-width: 100%;
        max-height: 88vh;
        overflow: auto;
        border: 0;
        border-radius: 16px 16px 0 0;
        padding: calc(var(--p-space) * 1.5) var(--p-space) calc(var(--p-space) * 2 + env(safe-area-inset-bottom, 0px));
        background: var(--p-bg, #fff);
        color: inherit;
      }
      dialog.sheet::backdrop {
        background: rgb(0 0 0 / 0.45);
      }
      dialog.sheet {
        box-sizing: border-box;
      }
      dialog.sheet .sheet-head {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        margin-bottom: var(--p-space);
      }
      dialog.sheet .grab {
        grid-column: 2;
        width: 40px;
        height: 4px;
        border-radius: 2px;
        background: var(--p-border, #ccc);
      }
      dialog.sheet .sheet-head .btn {
        grid-column: 3;
        justify-self: end;
      }
      dialog.sheet predyx-trade {
        display: block;
        width: 100%;
      }
      .main {
        display: grid;
        gap: calc(var(--p-space) * 2);
        min-width: 0;
      }
      .side {
        display: grid;
        gap: calc(var(--p-space) * 2);
      }
      .head {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: calc(var(--p-space) * 1.5);
        align-items: center;
      }
      .head img {
        width: 64px;
        height: 64px;
        border-radius: var(--p-radius-sm);
        object-fit: cover;
      }
      .head h2 {
        overflow-wrap: anywhere;
      }
      .facts {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        font-size: 0.86em;
        color: var(--p-muted);
        margin-top: 4px;
      }
      ::slotted([slot='logo']) {
        max-height: 28px;
        width: auto;
      }
      .outcomes {
        display: grid;
        gap: 6px;
        border: 0;
        margin: 0;
        padding: 0;
      }
      .outcomes legend {
        padding: 0;
        margin-bottom: 6px;
      }
      .oc {
        display: grid;
        grid-template-columns: auto 1fr auto;
        gap: calc(var(--p-space) * 1.25);
        align-items: center;
        padding: calc(var(--p-space) * 1.25) calc(var(--p-space) * 1.5);
        border: 1px solid var(--p-border);
        border-radius: var(--p-radius-sm);
        cursor: pointer;
        background: var(--p-surface);
      }
      .oc:has(input:checked) {
        border-color: var(--p-primary);
        box-shadow: inset 0 0 0 1px var(--p-primary);
      }
      .oc:has(input:focus-visible) {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
      }
      .oc input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .sw {
        width: 10px;
        height: 10px;
        border-radius: 50%;
      }
      .oc-title {
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .oc-price {
        font-size: 1.15em;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .chart-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: var(--p-space);
        margin-bottom: var(--p-space);
      }
      .chart-head .tabs {
        min-width: 240px;
      }
      .live {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8em;
        color: var(--p-muted);
      }
      .live .dot {
        background: var(--p-positive);
      }
      .live.polling .dot {
        background: var(--p-warning);
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        font-size: 0.85em;
        margin-top: var(--p-space);
      }
      .legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .book {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: calc(var(--p-space) * 2);
      }
      .ladder td,
      .ladder th {
        padding: 4px 8px;
        font-size: 0.9em;
        border-bottom: 0;
      }
      .ladder tr.lv {
        cursor: pointer;
        background-repeat: no-repeat;
        background-position: right;
        background-size: var(--w) 100%;
      }
      .ladder tr.ask {
        background-image: linear-gradient(color-mix(in srgb, var(--p-negative) 14%, transparent), color-mix(in srgb, var(--p-negative) 14%, transparent));
      }
      .ladder tr.bid {
        background-image: linear-gradient(color-mix(in srgb, var(--p-positive) 14%, transparent), color-mix(in srgb, var(--p-positive) 14%, transparent));
      }
      .ladder tr.lv:hover,
      .ladder tr.lv:focus-visible {
        outline: 1px solid var(--p-border);
      }
      .ladder tr.mid td {
        border-top: 1px solid var(--p-border);
        border-bottom: 1px solid var(--p-border);
        padding: 6px 8px;
      }
      .ladder tr.mid td {
        font-size: 0.85em;
        color: var(--p-muted);
      }
      .ladder tr.mid span + span {
        margin-left: 16px;
      }
      .headline {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
        margin-left: var(--p-space);
      }
      .headline b {
        font-size: 1.15em;
      }
      .book table td,
      .book table th {
        padding: 4px 6px;
        font-size: 0.9em;
      }
      .bid {
        color: var(--p-positive);
      }
      .ask {
        color: var(--p-negative);
      }
      .desc {
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
      .tr-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 4px;
        font-size: 0.88em;
      }
      .skh {
        height: 64px;
      }
      .skc {
        height: 260px;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.offMode = this.kit.feed.onMode((t) => this.feedMode = t), this.marketId && this.market.state === "idle" && this.load(), this.watchWidth();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.unsubscribe?.(), this.unsubscribe = null, this.offMode?.(), this.bookTimer && clearTimeout(this.bookTimer), this.resizer?.disconnect(), this.resizer = null;
  }
  onKitChanged() {
    super.onKitChanged(), this.offMode?.(), this.offMode = this.kit.feed.onMode((t) => this.feedMode = t), this.load();
  }
  // willUpdate, not updated: state set here is part of this render, not a second update.
  willUpdate(t) {
    super.willUpdate(t);
    const e = t.get("marketId") !== void 0 || this.market.state === "idle";
    t.has("marketId") && this.isConnected && t.get("marketId") !== this.marketId && e ? this.load() : t.has("period") && t.get("period") !== void 0 && this.loadChart(), t.has("outcomeId") && t.get("outcomeId") !== void 0 && this.loadBook();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    this.marketId && P(t) === this.marketId && this.refreshMarket();
  }
  /** The market itself again (status, end date, winner), keeping chart and book. */
  async refreshMarket() {
    const t = this.marketId;
    if (t)
      try {
        const e = await this.api.market(t);
        t === this.marketId && (this.market = { state: "ready", data: e }, e.status === "resolved" && (this.prices = await this.api.prices(t).catch(() => this.prices)));
      } catch {
      }
  }
  /** Reloads everything for the current market. */
  async load() {
    const t = this.marketId, e = ++this.seq;
    if (this.unsubscribe?.(), this.unsubscribe = null, this.trades = [], this.prices = null, !t) {
      this.market = { state: "idle" };
      return;
    }
    this.market = { state: "loading" }, this.chart = { state: "loading" };
    try {
      const [s, i] = await Promise.all([this.api.market(t), this.kit.feed.get(t).catch(() => null)]);
      if (e !== this.seq) return;
      this.market = { state: "ready", data: s }, this.prices = i, (!this.outcomeId || !s.outcomes.some((r) => r.outcomeId === this.outcomeId || r.noOutcomeId === this.outcomeId)) && (this.outcomeId = s.outcomes[0]?.outcomeId), this.emit("market-loaded", { market: s }), this.feedMode = this.kit.feed.mode, this.unsubscribe = this.kit.feed.subscribe(t, (r) => this.onPrices(r), {
        onTrade: (r) => this.trades = [r, ...this.trades].slice(0, 20),
        onBook: (r) => {
          r.outcomeId === this.outcomeId && this.scheduleBook();
        }
      }), this.loadChart(), this.loadBook(), this.loadTrades(t, e);
    } catch (s) {
      e === this.seq && (this.market = { state: "error", error: s });
    }
  }
  /** Recent trades from the backend, merged with any that arrived live meanwhile. */
  async loadTrades(t, e) {
    try {
      const s = await this.api.trades(t, 20);
      if (e !== this.seq) return;
      const i = new Set(this.trades.map((a) => a.tradeId)), r = [...this.trades, ...(s.trades ?? []).filter((a) => !i.has(a.tradeId)).map((a) => ({ ...a, marketId: t }))];
      r.sort((a, l) => new Date(l.at).getTime() - new Date(a.at).getTime()), this.trades = r.slice(0, 20);
    } catch {
    }
  }
  async loadChart() {
    const t = this.marketId;
    if (!t) return;
    const e = this.seq;
    this.chart = { state: "loading" };
    try {
      const s = await this.api.chart(t, this.period);
      e === this.seq && (this.chart = { state: "ready", data: s });
    } catch (s) {
      if (e !== this.seq) return;
      s instanceof $ && s.status === 404 ? this.chart = { state: "ready", data: { marketId: t, period: this.period, points: [] } } : this.chart = { state: "error", error: s };
    }
  }
  scheduleBook() {
    this.bookTimer || (this.bookTimer = setTimeout(() => {
      this.bookTimer = null, this.loadBook(!0);
    }, 500));
  }
  /** Order book only where there is one: clob and hybrid markets. */
  get hasBook() {
    return this.market.state !== "ready" || this.market.data.pricing !== "lmsr";
  }
  async loadBook(t = !1) {
    const e = this.marketId, s = this.outcomeId;
    if (!e || !s || this.noBook || !this.hasBook) return;
    const i = this.seq;
    t || (this.book = { state: "loading" });
    try {
      const r = await this.api.orderbook(e, s);
      i === this.seq && s === this.outcomeId && (this.book = { state: "ready", data: r });
    } catch (r) {
      if (i !== this.seq) return;
      r instanceof $ && r.status === 404 ? this.book = { state: "ready", data: null } : t || (this.book = { state: "error", error: r });
    }
  }
  onPrices(t) {
    if (this.prices = t, this.chart.state !== "ready") return;
    const e = Math.floor((t.updatedAt ? new Date(t.updatedAt).getTime() : Date.now()) / 1e3), s = [...this.chart.data.points];
    for (const i of t.outcomes) {
      if (i.price === null) continue;
      const r = [...s].reverse().find((a) => a.outcomeId === i.outcomeId);
      r && (r.time >= e || r.price === i.price) || s.push({ outcomeId: i.outcomeId, time: e, price: i.price });
    }
    s.length > this.chart.data.points.length && (this.chart = { state: "ready", data: { ...this.chart.data, points: s.slice(-500 * Math.max(1, t.outcomes.length)) } });
  }
  priceOf(t) {
    return this.prices?.outcomes.find((e) => e.outcomeId === t)?.price ?? null;
  }
  selectOutcome(t) {
    t !== this.outcomeId && (this.outcomeId = t, this.marketId && this.emit("outcome-select", { marketId: this.marketId, outcomeId: t }));
  }
  render() {
    if (!this.marketId) return n`<div class="state">${this.t("market.select")}</div>`;
    if (this.market.state === "error") return this.renderError(this.market.error, () => {
      this.load();
    });
    if (this.market.state !== "ready")
      return n`<div class="layout" aria-busy="true">
        <div class="main">
          <div class="skeleton skh"></div>
          <div class="skeleton skc"></div>
        </div>
        <span class="sr-only" role="status">${this.t("common.loading")}</span>
      </div>`;
    const t = this.market.data, e = !this.noTrade, s = n`<predyx-trade
      part="trade"
      .market=${t}
      .livePrices=${this.prices}
      .outcomeId=${this.outcomeId}
      .locale=${this.locale}
      .baseUrl=${this.baseUrl}
      .theme=${this.theme}
      @predyx-outcome-change=${(r) => this.selectOutcome(r.detail.outcomeId)}
      @predyx-order-placed=${() => this.closeSheet()}
    ></predyx-trade>`, i = e && this.narrow;
    return n`
      <div class="layout ${e && !i ? "with-trade" : ""}" part="root">
        <div class="main">
          ${this.renderHead(t)} ${this.renderOutcomes(t)} ${this.renderChart(t)} ${this.renderBook(t)} ${this.renderTrades(t)}
          ${this.renderAbout(t)}
        </div>
        ${e && !i ? n`<div class="side">${s}<slot name="aside"></slot></div>` : h}
        ${i ? this.renderDock(t) : h}
      </div>
      ${i ? n`<dialog class="sheet" part="trade-sheet" aria-label=${this.t("trade.title")} @close=${() => this.sheetOpen = !1} @click=${(r) => r.target === r.currentTarget && this.closeSheet()}>
            <div class="sheet-head"><span class="grab" aria-hidden="true"></span><button type="button" class="btn sm" @click=${() => this.closeSheet()}>${this.t("common.close")}</button></div>
            ${s}
          </dialog>` : h}
    `;
  }
  /** The bottom bar on a phone: one button per outcome (binary: Yes / No) with its price. */
  renderDock(t) {
    const e = U(t) === "open", s = t.outcomes.find((r) => r.outcomeId === this.outcomeId) ?? t.outcomes[0], i = t.type === "binary" ? t.outcomes.slice(0, 2).map((r, a) => ({ id: r.outcomeId, label: r.title, price: this.priceOf(r.outcomeId), cls: a === 0 ? "buy" : "sell" })) : s ? [
      { id: s.outcomeId, label: `${s.title} · ${this.t("common.yes")}`, price: this.priceOf(s.outcomeId), cls: "buy" },
      ...s.noOutcomeId ? [{ id: s.noOutcomeId, label: `${this.t("common.no")}`, price: this.noPriceOf(s.outcomeId), cls: "sell" }] : []
    ] : [];
    return n`<div class="dock" part="trade-dock">
      ${i.map(
      (r) => n`<button type="button" class="btn ${r.cls}" ?disabled=${!e} @click=${() => this.openSheet(r.id)}>
          <span>${r.label}</span><b class="num">${this.price(r.price)}</b>
        </button>`
    )}
    </div>`;
  }
  noPriceOf(t) {
    const e = this.prices?.outcomes?.find((s) => s.outcomeId === t);
    return e?.noPrice ?? (e?.price != null ? 1 - e.price : null);
  }
  openSheet(t, e = "buy") {
    t && this.selectOutcome(t);
    const s = this.renderRoot.querySelector("dialog.sheet"), i = s?.querySelector("predyx-trade");
    i && i.side !== e && (i.side = e), s && !s.open && (s.showModal(), this.sheetOpen = !0);
  }
  closeSheet() {
    const t = this.renderRoot.querySelector("dialog.sheet");
    t?.open && t.close(), this.sheetOpen = !1;
  }
  /** Narrow layout below 860 px of the element's own width (same breakpoint as the two columns). */
  watchWidth() {
    this.resizer || typeof ResizeObserver > "u" || (this.resizer = new ResizeObserver((t) => {
      const e = t[0]?.contentRect.width ?? this.clientWidth, s = e > 0 && e < 860;
      s !== this.narrow && (s || this.closeSheet(), this.narrow = s);
    }), this.resizer.observe(this));
  }
  renderHead(t) {
    return n`<header class="head">
      ${t.imageUrl ? n`<img src=${t.imageUrl} alt="" />` : n`<slot name="logo"></slot>`}
      <div>
        <h2 part="title">${t.title}</h2>
        <div class="facts">
          ${this.renderStatus(U(t))}
          <span>${this.t("market.volume")}: <span class="num">${this.money(ct(t, this.prices).volumeSats)}</span></span>
          <span>${this.t("market.traders")}: <span class="num">${ct(t, this.prices).traderCount}</span></span>
          ${t.endTime ? n`<span title=${this.date(t.endTime, !0)}>${new Date(t.endTime).getTime() > Date.now() ? this.t("market.endsIn", { when: this.relative(t.endTime) }) : n`${this.t("market.endTime")}: <time datetime=${t.endTime}>${this.date(t.endTime, !0)}</time>`}</span>` : h}
          <span>${this.t("market.pricing")}: ${this.t(`market.pricing.${t.pricing}`)}</span>
          ${t.categories.length ? n`<span>${t.categories.map(z).join(" · ")}</span>` : h}
        </div>
      </div>
    </header>`;
  }
  renderOutcomes(t) {
    const e = t.outcomes.find((s) => s.outcomeId === this.outcomeId || s.noOutcomeId === this.outcomeId)?.outcomeId;
    return n`<fieldset class="outcomes" part="outcomes">
      <legend class="label">${this.t("market.outcomes")}</legend>
      ${t.outcomes.map((s, i) => {
      const r = t.winningOutcomeId === s.outcomeId;
      return n`<label class="oc">
          <input type="radio" name="outcome" .checked=${e === s.outcomeId} @change=${() => this.selectOutcome(s.outcomeId)} />
          <span class="sw" style="background:${ht(i)}" aria-hidden="true"></span>
          <span class="oc-title">${s.title} ${s.frozen ? n`<span class="badge paused">${this.t("market.frozen")}</span>` : h}
            ${r ? n`<span class="badge open">${this.t("market.winner")}</span>` : h}</span>
          <span class="oc-price" aria-label="${this.price(this.priceOf(s.outcomeId))} ${this.t("market.chance")}">${t.status === "resolved" ? this.price(r ? 1 : 0) : this.price(this.priceOf(s.outcomeId))}</span>
        </label>`;
    })}
    </fieldset>`;
  }
  renderChart(t) {
    const e = this.chart.state === "ready" ? t.outcomes.map((r, a) => ({
      id: r.outcomeId,
      label: r.title,
      color: ht(a),
      points: this.chart.data.points.filter((l) => l.outcomeId === r.outcomeId).map((l) => ({ t: l.time, p: l.close ?? l.price })).sort((l, d) => l.t - d.t)
    })) : [], s = e.filter((r) => r.points.length > 1).map((r) => this.t("market.chartSummary", { outcome: r.label, from: this.price(r.points[0].p), to: this.price(r.points.at(-1).p) })).join(". "), i = this.feedMode;
    return n`<section class="card" aria-labelledby="ch" part="chart">
      <div class="chart-head">
        <div class="row">
          <h3 id="ch">${this.t("market.chart")}</h3>
          ${this.renderHeadline(t, e)}
          ${t.status !== "resolved" && i !== "off" ? n`<span class="live ${i}" title=${i === "live" ? "" : this.t("common.delayed")}><span class="dot" aria-hidden="true"></span>${i === "live" ? this.t("common.live") : this.t("common.delayed")}</span>` : h}
        </div>
        <div class="tabs" role="group" aria-label=${this.t("market.period")}>
          ${us.map((r) => n`<button type="button" aria-pressed=${this.period === r ? "true" : "false"} @click=${() => this.period = r}>${this.t(`market.period.${r}`)}</button>`)}
        </div>
      </div>
      ${this.chart.state === "error" ? this.renderError(this.chart.error, () => {
      this.loadChart();
    }) : this.chart.state === "ready" ? n`<predyx-chart .series=${e} .locale=${this.loc} .priceFormat=${this.kit.priceFormat} .label=${s || this.t("market.chartEmpty")} .emptyText=${this.t("market.chartEmpty")}></predyx-chart>
              ${e.length > 1 && e.some((r) => r.points.length) ? n`<div class="legend" aria-hidden="true">${e.map((r) => n`<span><span class="sw" style="background:${r.color}"></span>${r.label}</span>`)}</div>` : h}` : n`<div class="skeleton skc" aria-hidden="true"></div>`}
    </section>`;
  }
  renderBook(t) {
    if (this.noBook || !this.hasBook || t.status === "resolved" || this.book.state === "ready" && this.book.data === null) return h;
    const e = t.outcomes.find((s) => s.outcomeId === this.outcomeId)?.title ?? t.outcomes.find((s) => s.noOutcomeId === this.outcomeId)?.title ?? "";
    return n`<section class="card" aria-labelledby="ob" part="orderbook">
      <h3 id="ob" style="margin-bottom:8px">${this.t("market.orderbook")} <span class="muted small">${e}</span></h3>
      ${this.book.state === "error" ? this.renderError(this.book.error, () => {
      this.loadBook();
    }) : this.book.state === "ready" && this.book.data ? this.renderLadder(t, this.book.data) : n`<div class="skeleton" style="height:120px" aria-hidden="true"></div>`}
    </section>`;
  }
  /** The selected outcome's price and its change over the chart period. */
  renderHeadline(t, e) {
    if (t.status === "resolved") return h;
    const s = t.outcomes.find((d) => d.outcomeId === this.outcomeId || d.noOutcomeId === this.outcomeId)?.outcomeId ?? t.outcomes[0]?.outcomeId, i = e.find((d) => d.id === s), r = s ? this.priceOf(s) : null;
    if (r === null) return h;
    const a = i?.points[0]?.p, l = a === void 0 ? null : r - a;
    return n`<span class="headline" part="headline"><b class="num">${this.price(r)}</b> <span class="muted small">${i?.label ?? ""}</span>
      ${l !== null && Math.abs(l) >= 5e-4 ? n`<span class="num small ${l > 0 ? "pos" : "neg"}">${this.t("market.change", { change: `${l > 0 ? "▲" : "▼"} ${this.price(Math.abs(l))}` })}</span>` : h}</span>`;
  }
  /** Asks above, bids below, spread and last price between; totals and depth bars; a click prefills a limit order. */
  renderLadder(t, e) {
    const s = [...e.asks].sort((p, v) => p.price - v.price).slice(0, 8), i = [...e.bids].sort((p, v) => v.price - p.price).slice(0, 8), r = (p) => {
      let v = 0;
      return p.map((g) => ({ ...g, total: v += g.shares * g.price }));
    }, a = r(s), l = r(i), d = Math.max(1, a.at(-1)?.total ?? 0, l.at(-1)?.total ?? 0), c = s[0] && i[0] ? s[0].price - i[0].price : null, u = this.trades.find((p) => p.outcomeId === this.outcomeId)?.price ?? (this.outcomeId ? this.priceOf(this.outcomeId) : null), m = U(t) === "open" && !this.noTrade, f = (p, v) => n`<tr
      class="lv ${v}"
      style="--w:${Math.round(p.total / d * 100)}%"
      tabindex=${m ? "0" : "-1"}
      @click=${() => m && this.pickLevel(p.price, v)}
      @keydown=${(g) => m && (g.key === "Enter" || g.key === " ") && (g.preventDefault(), this.pickLevel(p.price, v))}
    >
      <td class="num ${v === "ask" ? "neg" : "pos"}">${this.price(p.price)}</td><td class="num r">${this.shares(p.shares)}</td><td class="num r muted">${this.money(Math.round(p.total))}</td>
    </tr>`;
    return n`<div class="ladder">
      <table>
        <caption class="sr-only">${this.t("market.orderbook")}</caption>
        <thead><tr><th>${this.t("market.price")}</th><th class="r">${this.t("market.shares")}</th><th class="r">${this.t("market.total")}</th></tr></thead>
        <tbody>
          ${a.length ? [...a].reverse().map((p) => f(p, "ask")) : n`<tr><td colspan="3" class="muted small">${this.t("market.asks")}: ${this.t("market.bookEmpty")}</td></tr>`}
          <tr class="mid"><td colspan="3"><span>${this.t("market.last")} <b class="num">${this.price(u)}</b></span><span>${this.t("market.spread")} <b class="num">${c === null ? "—" : this.price(c)}</b></span></td></tr>
          ${l.length ? l.map((p) => f(p, "bid")) : n`<tr><td colspan="3" class="muted small">${this.t("market.bids")}: ${this.t("market.bookEmpty")}</td></tr>`}
        </tbody>
      </table>
      ${m && (a.length || l.length) ? n`<p class="muted small" style="margin-top:6px">${this.t("market.bookHint")}</p>` : h}
    </div>`;
  }
  /** Book level picked: a limit order at that price in the trade panel (buy at an ask, sell at a bid). */
  pickLevel(t, e) {
    const s = { marketId: this.marketId, outcomeId: this.outcomeId, price: t, side: e === "ask" ? "buy" : "sell" };
    this.emit("book-select", s, !0) && (this.narrow && this.openSheet(void 0, s.side), this.renderRoot.querySelector("predyx-trade")?.prefill({ side: s.side, price: t }));
  }
  renderAbout(t) {
    const e = t.fees, s = (i) => i === void 0 ? "—" : `${(i / 100).toLocaleString(this.loc, { maximumFractionDigits: 2 })}%`;
    return n`<section class="card" aria-labelledby="about" part="about"><h3 id="about">${this.t("market.about")}</h3>
      ${t.description ? n`<p class="desc" style="margin-top:8px">${t.description}</p>` : h}
      <p class="muted small" style="margin-top:8px">${this.t("market.fees")}: ${this.t("market.fees.text", { buy: s(e?.buyBps), sell: s(e?.sellBps), win: s(e?.winBps) })} · ${this.t("market.pricing")}: ${this.t(`market.pricing.${t.pricing}`)}</p>
    </section>`;
  }
  renderTrades(t) {
    if (t.status === "pending") return h;
    const e = (s) => t.outcomes.find((i) => i.outcomeId === s || i.noOutcomeId === s)?.title ?? "";
    return n`<section class="card" aria-labelledby="rt" part="trades">
      <h3 id="rt" style="margin-bottom:8px">${this.t("market.recentTrades")}</h3>
      ${this.trades.length ? n`<ul class="tr-list" aria-live="polite">
            ${this.trades.slice(0, 12).map(
      (s) => n`<li class="row between">
                <span><span class="${s.side === "buy" ? "pos" : "neg"}">${this.t(s.side === "buy" ? "trade.buy" : "trade.sell")}</span> ${e(s.outcomeId)} · <span class="muted">${s.trader}</span></span>
                <span class="num">${this.shares(s.shares)} @ ${this.price(s.price)} <span class="muted small">${this.relative(s.at)}</span></span>
              </li>`
    )}
          </ul>` : n`<p class="muted small">${this.t("market.noTrades")}</p>`}
    </section>`;
  }
}
S("predyx-market", ps);
class ms extends _ {
  constructor() {
    super(), this.seq = 0, this.timer = null, this.onPlaced = () => {
      this.timer && clearTimeout(this.timer), this.timer = setTimeout(() => {
        this.load(!0);
      }, 900);
    }, this.tab = "positions", this.filter = "open", this.search = "", this.maxOrderMarkets = 30, this.data = { state: "idle" }, this.confirming = null, this.cancelling = null, this.announcement = null;
  }
  static {
    this.properties = {
      tab: { type: String, reflect: !0 },
      filter: { type: String },
      search: { state: !0 },
      marketHref: { type: String, attribute: "market-href" },
      maxOrderMarkets: { type: Number, attribute: "max-order-markets" },
      data: { state: !0 },
      confirming: { state: !0 },
      cancelling: { state: !0 },
      announcement: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      header {
        display: flex;
        align-items: center;
        gap: var(--p-space);
        margin-bottom: calc(var(--p-space) * 2);
      }
      header h2 {
        flex: 1;
      }
      ::slotted([slot='logo']) {
        max-height: 32px;
        width: auto;
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: var(--p-space);
        margin-bottom: calc(var(--p-space) * 2);
      }
      @container (max-width: 520px) {
        .stats {
          grid-template-columns: 1fr;
        }
      }
      .stat {
        display: grid;
        gap: 2px;
      }
      .stat b {
        font-size: 1.2em;
        font-variant-numeric: tabular-nums;
      }
      [role='tablist'] {
        max-width: 360px;
        margin-bottom: calc(var(--p-space) * 1.5);
      }
      .count {
        margin-left: 6px;
        font-size: 0.85em;
        opacity: 0.8;
      }
      .link {
        all: unset;
        cursor: pointer;
        font-weight: 600;
        overflow-wrap: anywhere;
        color: inherit;
        text-decoration: none;
      }
      .link:hover {
        text-decoration: underline;
      }
      .link:focus-visible {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
        border-radius: 2px;
      }
      .confirm {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .pos-bar {
        display: flex;
        flex-wrap: wrap;
        gap: var(--p-space);
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--p-space);
      }
      .pos-bar .tabs {
        min-width: 0;
      }
      .pos-bar .input {
        max-width: 240px;
        min-height: 34px;
      }
      .table-wrap {
        overflow-x: auto;
      }
      @container (max-width: 640px) {
        table,
        thead,
        tbody,
        tr,
        td {
          display: block;
        }
        thead {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
        }
        tr {
          border: 1px solid var(--p-border);
          border-radius: var(--p-radius-sm);
          padding: var(--p-space);
          margin-bottom: var(--p-space);
        }
        td {
          border: 0;
          display: flex;
          justify-content: space-between;
          gap: var(--p-space);
          padding: 3px 0;
          text-align: right;
        }
        td.r {
          text-align: right;
        }
        td::before {
          content: attr(data-label);
          color: var(--p-muted);
          font-size: 0.85em;
          text-align: left;
        }
        td.first {
          text-align: left;
        }
        td.first::before {
          display: none;
        }
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-placed", this.onPlaced), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-placed", this.onPlaced), this.timer && clearTimeout(this.timer);
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    !q(t) && !P(t) || (this.timer && clearTimeout(this.timer), this.timer = setTimeout(() => {
      this.load(!0);
    }, 500));
  }
  /** Reloads balance, positions and orders. `quiet` keeps the current view while loading. */
  async load(t = !1) {
    const e = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    const s = this.api;
    try {
      const [i, r, a] = await Promise.all([
        s.me(),
        s.positions({ status: "all", limit: 100 }),
        s.markets({ status: "all", limit: 200 }).catch(() => ({ markets: [], nextCursor: null }))
      ]), l = new Map((a.markets ?? []).map((g) => [g.marketId, g])), d = (r.positions ?? []).filter((g) => Number(g.shares) > 0), c = [...new Set(d.map((g) => g.marketId))].filter((g) => !l.has(g));
      for (const g of await G(c, 4, (y) => s.market(y))) g.status === "fulfilled" && l.set(g.value.marketId, g.value);
      const u = [...new Set(d.map((g) => g.marketId))].filter((g) => l.get(g)?.status !== "resolved"), m = /* @__PURE__ */ new Map();
      for (const g of await Promise.allSettled(u.map((y) => this.kit.feed.get(y)))) g.status === "fulfilled" && m.set(g.value.marketId, g.value);
      let f = [], p = !1;
      try {
        for (let g = 1; g <= 20; g++) {
          const y = await s.openOrders({ page: g, limit: 50 });
          if (y.page === void 0 && g === 1) throw new Error("per-market backend");
          if (f.push(...(y.orders ?? []).filter(kt)), !y.hasMore) break;
          g === 20 && (p = !0);
        }
      } catch {
        f = [];
        const g = [.../* @__PURE__ */ new Set([...d.map((k) => k.marketId), ...[...l.values()].filter((k) => k.status === "open").map((k) => k.marketId)])], y = g.slice(0, Math.max(1, this.maxOrderMarkets));
        for (const k of await G(y, 4, (O) => s.orders(O))) k.status === "fulfilled" && f.push(...(k.value.orders ?? []).filter(kt));
        p = g.length > y.length;
      }
      f.sort((g, y) => new Date(y.createdAt ?? 0).getTime() - new Date(g.createdAt ?? 0).getTime());
      const v = [...new Set(f.map((g) => g.marketId))].filter((g) => !l.has(g));
      for (const g of await G(v, 4, (y) => s.market(y))) g.status === "fulfilled" && l.set(g.value.marketId, g.value);
      if (e !== this.seq) return;
      this.data = { state: "ready", data: { me: i, positions: d, orders: f, markets: l, prices: m, ordersPartial: p } };
    } catch (i) {
      if (e !== this.seq) return;
      i instanceof $ && i.isAuth ? (this.data = { state: "ready", data: null }, this.emit("auth-required", {})) : this.data = { state: "error", error: i };
    }
  }
  async cancel(t) {
    this.cancelling = t.orderId, this.announcement = null;
    try {
      const e = await this.api.cancel(t.orderId);
      this.announcement = {
        ok: !0,
        text: e.refundSats && e.refundSats !== "0" ? this.t("portfolio.cancelledRefund", { amount: this.money(e.refundSats) }) : this.t("portfolio.cancelled")
      }, this.emit("order-cancelled", { orderId: t.orderId, refundSats: e.refundSats ?? null }), await this.load(!0);
    } catch (e) {
      this.announcement = { ok: !1, text: this.errorText(e) };
    } finally {
      this.cancelling = null, this.confirming = null;
    }
  }
  outcomeTitle(t, e) {
    if (!t || !e) return "—";
    const s = t.outcomes.find((r) => r.outcomeId === e);
    if (s) return t.type === "multiple" && s.noOutcomeId ? `${s.title} · ${this.t("common.yes")}` : s.title;
    const i = t.outcomes.find((r) => r.noOutcomeId === e);
    return i ? `${i.title} · ${this.t("common.no")}` : "—";
  }
  priceFor(t, e, s) {
    const i = t.markets.get(e);
    if (i?.status === "resolved") return i.winningOutcomeId === s ? 1 : 0;
    const r = t.prices.get(e);
    if (!r || !s) return null;
    const a = r.outcomes.find((d) => d.outcomeId === s);
    if (a) return a.price;
    const l = r.outcomes.find((d) => d.noOutcomeId === s);
    return l ? l.noPrice ?? (l.price !== null ? 1 - l.price : null) : null;
  }
  marketLink(t, e) {
    const s = t?.title ?? e, i = (r) => {
      t && !this.emit("market-select", { marketId: e, market: t }, !0) && r.preventDefault();
    };
    return this.marketHref ? n`<a class="link" href=${this.marketHref.replace("{id}", encodeURIComponent(e))} @click=${i}>${s}</a>` : n`<button type="button" class="link" @click=${i}>${s}</button>`;
  }
  /**
   * What a position is worth now: Predyx's own figure when the API gives it (on an LMSR market
   * that is what selling the shares pays, not shares x price), else shares x the current price.
   */
  valueOf(t, e) {
    return e.valueSats != null ? BigInt(e.valueSats) : xt.sharesValueSats(Number(e.shares), this.priceFor(t, e.marketId, e.outcomeId) ?? 0);
  }
  /** What the shares pay if they win, after the win fee and the 1 sat (Predyx's payout rule). */
  winPayout(t, e) {
    const s = (t?.fees?.winBps ?? 0) / 1e4;
    return BigInt(Math.max(0, Math.floor(e - Math.floor(e * s) - 1)));
  }
  render() {
    return n`<section part="root" aria-labelledby="h" aria-busy=${this.data.state === "loading" ? "true" : "false"}>
      <header>
        <slot name="logo"></slot>
        <h2 id="h">${this.t("portfolio.title")}</h2>
        <slot name="actions"></slot>
        <button class="btn sm" type="button" @click=${() => {
      this.load(!0);
    }} ?disabled=${this.data.state === "loading"}>${this.t("portfolio.refresh")}</button>
      </header>
      ${this.renderBody()}
    </section>`;
  }
  renderBody() {
    if (this.data.state === "idle" || this.data.state === "loading")
      return n`<div class="stats" aria-hidden="true">${[0, 1, 2].map(() => n`<div class="skeleton" style="height:64px"></div>`)}</div>
        <div class="skeleton" style="height:180px" aria-hidden="true"></div>
        <span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    if (!t) return n`<div class="state" part="signed-out"><p>${this.t("portfolio.signIn")}</p></div>`;
    let e = 0n, s = 0n;
    const i = (c) => !!c.marketResolved || t.markets.get(c.marketId)?.status === "resolved", r = t.positions.filter((c) => !i(c));
    for (const c of r)
      e += this.valueOf(t, c), c.costBasisSats && (s += BigInt(c.costBasisSats));
    const a = e - s, l = ["positions", "orders"], d = (c) => {
      if (c.key !== "ArrowRight" && c.key !== "ArrowLeft" && c.key !== "Home" && c.key !== "End") return;
      c.preventDefault();
      const u = l.indexOf(this.tab), m = c.key === "Home" ? 0 : c.key === "End" ? l.length - 1 : (u + (c.key === "ArrowRight" ? 1 : l.length - 1)) % l.length;
      this.tab = l[m], this.updateComplete.then(() => this.renderRoot.querySelector(`#tab-${this.tab}`)?.focus());
    };
    return n`
      ${t.me.status === "FROZEN" ? n`<p class="notice error" style="margin-bottom:12px">${this.t("portfolio.frozen")}</p>` : h}
      <div class="stats" part="balance">
        <div class="card stat"><span class="label">${this.t("portfolio.available")}</span><b>${this.money(t.me.availableSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.locked")}</span><b>${this.money(t.me.lockedSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.positionsValue")}</span><b>${this.money(e)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.openPnl")}</span><b class=${a > 0n ? "pos" : a < 0n ? "neg" : ""}>${this.money(a, { signed: !0 })}</b></div>
      </div>
      <div class="tabs" role="tablist" aria-label=${this.t("portfolio.title")} @keydown=${d}>
        ${l.map(
      (c) => n`<button
            type="button"
            role="tab"
            id="tab-${c}"
            aria-selected=${this.tab === c ? "true" : "false"}
            aria-controls="panel-${c}"
            tabindex=${this.tab === c ? "0" : "-1"}
            @click=${() => this.tab = c}
          >
            ${this.t(`portfolio.${c}`)}<span class="count">${c === "positions" ? r.length : t.orders.length}</span>
          </button>`
    )}
      </div>
      <div role="status" aria-live="polite">${this.announcement ? n`<p class="notice ${this.announcement.ok ? "ok" : "error"}" style="margin-bottom:12px">${this.announcement.text}</p>` : h}</div>
      <div role="tabpanel" id="panel-${this.tab}" aria-labelledby="tab-${this.tab}" tabindex="0">${this.tab === "positions" ? this.renderPositions(t) : this.renderOrders(t)}</div>
    `;
  }
  renderPositions(t) {
    const e = (a) => !!a.marketResolved || t.markets.get(a.marketId)?.status === "resolved", s = this.search.trim().toLocaleLowerCase(this.loc), i = t.positions.filter(
      (a) => (this.filter === "all" || this.filter === "resolved" === e(a)) && (!s || (t.markets.get(a.marketId)?.title ?? "").toLocaleLowerCase(this.loc).includes(s))
    ), r = n`<div class="pos-bar" part="filters">
      <div class="tabs sm" role="group" aria-label=${this.t("portfolio.positions")}>
        ${["open", "resolved", "all"].map((a) => n`<button type="button" aria-pressed=${this.filter === a ? "true" : "false"} @click=${() => this.filter = a}>${this.t(`portfolio.filter.${a}`)}</button>`)}
      </div>
      <input class="input" type="search" aria-label=${this.t("portfolio.search")} placeholder=${this.t("portfolio.search")} .value=${this.search} @input=${(a) => this.search = a.target.value} />
    </div>`;
    return i.length ? n`${r}<div class="table-wrap"><table part="positions">
      <thead>
        <tr>
          <th>${this.t("portfolio.market")}</th><th>${this.t("portfolio.outcome")}</th><th class="r">${this.t("portfolio.shares")}</th>
          <th class="r">${this.t("portfolio.avgPrice")}</th><th class="r">${this.t("portfolio.price")}</th><th class="r">${this.t("portfolio.value")}</th><th class="r">${this.t("portfolio.toWin")}</th><th class="r">${this.t("portfolio.pnl")}</th>
        </tr>
      </thead>
      <tbody>
        ${i.map((a) => {
      const l = t.markets.get(a.marketId), d = Number(a.shares), c = this.priceFor(t, a.marketId, a.outcomeId), u = this.valueOf(t, a), m = a.costBasisSats ? BigInt(a.costBasisSats) : null, f = m !== null && d > 0 ? Number(m) / d : typeof a.averagePrice == "number" && a.averagePrice <= 1 ? a.averagePrice : null, p = a.pnlSats != null ? BigInt(a.pnlSats) : m !== null && c !== null ? u - m : null;
      return n`<tr>
            <td class="first">${this.marketLink(l, a.marketId)} ${l?.status === "resolved" ? n`<span class="badge resolved">${this.t("portfolio.resolved")}</span>` : h}</td>
            <td data-label=${this.t("portfolio.outcome")}>${this.outcomeTitle(l, a.outcomeId)}</td>
            <td class="r num" data-label=${this.t("portfolio.shares")}>${this.shares(d)}</td>
            <td class="r num" data-label=${this.t("portfolio.avgPrice")}>${this.price(f)}</td>
            <td class="r num" data-label=${this.t("portfolio.price")}>${this.price(c)}</td>
            <td class="r num" data-label=${this.t("portfolio.value")}>${c === null ? "—" : this.money(u)}</td>
            <td class="r num" data-label=${this.t("portfolio.toWin")}>${l?.status === "resolved" ? n`<span class=${c === 1 ? "pos" : "muted"}>${this.t(c === 1 ? "portfolio.status.won" : "portfolio.status.lost")}</span>` : this.money(this.winPayout(l, d))}</td>
            <td class="r num ${p === null ? "" : p >= 0n ? "pos" : "neg"}" data-label=${this.t("portfolio.pnl")}>${p === null ? "—" : n`${this.money(p, { signed: !0 })}${m && m > 0n ? n`<span class="small"> (${p >= 0n ? "+" : "−"}${Math.abs(Number(p) / Number(m) * 100).toLocaleString(this.loc, { maximumFractionDigits: 1 })}%)</span>` : h}`}</td>
          </tr>`;
    })}
      </tbody>
    </table></div>` : n`${r}<div class="state" part="empty"><p>${this.t("portfolio.noPositions")}</p></div>`;
  }
  renderOrders(t) {
    const e = t.ordersPartial ? n`<p class="hint" style="margin-top:8px">${this.t("portfolio.ordersPartial")}</p>` : h;
    if (!t.orders.length) return n`<div class="state" part="empty"><p>${this.t("portfolio.noOrders")}</p></div>${e}`;
    const s = (i) => i.type === "limit" ? this.t("trade.type.limit") : i.type === "stop" ? i.stopType === "market" || i.price === null && i.stopPrice !== null ? this.t("trade.type.stopMarket") : this.t("trade.type.stopLimit") : this.t("trade.type.market");
    return n`<div class="table-wrap"><table part="orders">
        <thead>
          <tr>
            <th>${this.t("portfolio.market")}</th><th>${this.t("portfolio.outcome")}</th><th>${this.t("portfolio.side")}</th><th>${this.t("portfolio.type")}</th>
            <th class="r">${this.t("portfolio.shares")}</th><th class="r">${this.t("portfolio.price")}</th><th>${this.t("portfolio.created")}</th><th class="r"><span class="sr-only">${this.t("portfolio.cancel")}</span></th>
          </tr>
        </thead>
        <tbody>
          ${t.orders.map((i) => {
      const r = t.markets.get(i.marketId), a = this.cancelling === i.orderId, l = [i.stopPrice !== null && i.stopPrice !== void 0 ? `${this.t("trade.stopPrice").replace(/\s*\(%\)/, "")} ${this.price(i.stopPrice)}` : "", i.price !== null ? this.price(i.price) : ""].filter(Boolean).join(" → ");
      return n`<tr>
              <td class="first">${this.marketLink(r, i.marketId)}</td>
              <td data-label=${this.t("portfolio.outcome")}>${this.outcomeTitle(r, i.outcomeId)}</td>
              <td data-label=${this.t("portfolio.side")} class=${i.side === "buy" ? "pos" : "neg"}>${this.t(i.side === "buy" ? "trade.buy" : "trade.sell")}</td>
              <td data-label=${this.t("portfolio.type")}>${s(i)}</td>
              <td class="r num" data-label=${this.t("portfolio.shares")}>${i.filledShares ? `${this.shares(i.filledShares)} / ` : ""}${this.shares(i.shares)}</td>
              <td class="r num" data-label=${this.t("portfolio.price")}>${l || "—"}</td>
              <td data-label=${this.t("portfolio.created")}>${this.date(i.createdAt, !0)}</td>
              <td class="r">
                ${this.confirming === i.orderId ? n`<span class="confirm" role="group" aria-label=${this.t("portfolio.cancelConfirm")}>
                      <span class="small">${this.t("portfolio.cancelConfirm")}</span>
                      <button class="btn sm danger" type="button" ?disabled=${a} @click=${() => {
        this.cancel(i);
      }}>${this.t("common.yes")}</button>
                      <button class="btn sm" type="button" ?disabled=${a} @click=${() => this.confirming = null}>${this.t("common.no")}</button>
                    </span>` : n`<button class="btn sm" type="button" aria-label="${this.t("portfolio.cancel")}: ${r?.title ?? ""} ${this.outcomeTitle(r, i.outcomeId)}" @click=${() => {
        this.confirming = i.orderId, this.updateComplete.then(() => this.renderRoot.querySelector(".confirm .danger")?.focus());
      }}>${this.t("portfolio.cancel")}</button>`}
              </td>
            </tr>`;
    })}
        </tbody>
      </table></div>
      ${e}`;
  }
}
S("predyx-portfolio", ms);
class fs extends HTMLElement {
  static {
    this.observedAttributes = ["base-url", "locale", "unit-code", "unit-rate", "unit-decimals", "unit-symbol", "publishable-key", "stream-url", "poll-ms", "price-format", "events", "theme", "strings"];
  }
  connectedCallback() {
    this.style.display = "none", this.apply();
  }
  attributeChangedCallback() {
    this.isConnected && this.apply();
  }
  apply() {
    const t = (r) => this.getAttribute(r) ?? void 0, e = (r) => t(r) !== void 0 && Number.isFinite(Number(t(r))) ? Number(t(r)) : void 0;
    let s;
    if (t("strings"))
      try {
        s = JSON.parse(t("strings"));
      } catch {
        console.warn("[predyx] <predyx-config strings> is not valid JSON");
      }
    const i = globalThis.io;
    $e({
      baseUrl: t("base-url"),
      locale: t("locale"),
      unit: t("unit-code") ? { code: t("unit-code"), satsPerUnit: t("unit-rate") ?? "1", decimals: e("unit-decimals"), symbol: t("unit-symbol") } : void 0,
      stream: t("publishable-key") || t("poll-ms") ? { publishableKey: t("publishable-key"), url: t("stream-url"), pollMs: e("poll-ms"), io: typeof i == "function" ? i : void 0 } : void 0,
      theme: Zt(t("theme")) ?? void 0,
      events: t("events") === void 0 || t("events") === "false" ? void 0 : t("events") === "" || t("events") === "true" ? !0 : { url: t("events") },
      priceFormat: t("price-format") === "cents" ? "cents" : t("price-format") === "percent" ? "percent" : void 0,
      strings: s
    });
  }
}
S("predyx-config", fs);
class gs extends _ {
  constructor() {
    super(), this.seq = 0, this.timer = null, this.onOrder = () => {
      this.timer && clearTimeout(this.timer), this.timer = setTimeout(() => {
        this.load(!0);
      }, 700);
    }, this.max = 3, this.data = { state: "idle" };
  }
  static {
    this.properties = {
      href: { type: String },
      marketHref: { type: String, attribute: "market-href" },
      signInHref: { type: String, attribute: "sign-in-href" },
      max: { type: Number },
      data: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      .c {
        display: flex;
        flex-direction: column;
        gap: calc(var(--p-space) * 1.75);
        height: 100%;
        padding: calc(var(--p-space) * 2.5);
      }
      .head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
      }
      .label {
        font-size: 0.8em;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .head a {
        font-size: 0.85em;
        color: var(--p-muted);
        text-decoration: none;
      }
      .head a:hover {
        color: var(--p-text);
      }
      .total {
        font-family: var(--p-font-mono);
        font-size: 1.85em;
        font-weight: 600;
        line-height: 1.2;
      }
      .sub {
        font-family: var(--p-font-mono);
        font-size: 0.88em;
        margin-top: 2px;
      }
      .rows {
        display: flex;
        flex-direction: column;
      }
      .r {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 0;
        border-top: 1px solid var(--p-border);
        color: inherit;
        text-decoration: none;
      }
      a.r:hover .q {
        text-decoration: underline;
      }
      .r .t {
        flex: 1;
        min-width: 0;
      }
      .q {
        font-size: 0.92em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .q b {
        font-weight: 600;
      }
      .s {
        font-family: var(--p-font-mono);
        font-size: 0.78em;
        color: var(--p-muted);
        margin-top: 2px;
      }
      .pl {
        font-family: var(--p-font-mono);
        font-size: 0.88em;
        white-space: nowrap;
      }
      .actions {
        margin-top: auto;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-placed", this.onOrder), document.addEventListener("predyx-order-cancelled", this.onOrder), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-placed", this.onOrder), document.removeEventListener("predyx-order-cancelled", this.onOrder), this.timer && clearTimeout(this.timer);
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    (q(t) || P(t)) && this.onOrder();
  }
  /** Reloads; `quiet` keeps the current view while loading. */
  async load(t = !1) {
    const e = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    const s = this.api;
    try {
      const [i, r] = await Promise.all([s.me(), s.positions({ status: "open", limit: 100 })]), a = (r.positions ?? []).filter((p) => Number(p.shares) > 0 && !p.marketResolved), l = [...new Set(a.map((p) => p.marketId))], d = /* @__PURE__ */ new Map(), c = /* @__PURE__ */ new Map();
      await G(l, 4, async (p) => {
        const [v, g] = await Promise.all([s.market(p), this.kit.feed.get(p).catch(() => null)]);
        d.set(p, v), g && c.set(p, g);
      });
      let u = 0n, m = 0n;
      const f = a.map((p) => {
        const v = c.get(p.marketId)?.outcomes ?? null, g = v?.find((O) => O.outcomeId === p.outcomeId)?.price ?? v?.find((O) => O.noOutcomeId === p.outcomeId)?.noPrice ?? null, y = p.valueSats != null ? BigInt(p.valueSats) : g === null ? 0n : xt.sharesValueSats(Number(p.shares), g), k = p.costBasisSats ? BigInt(p.costBasisSats) : 0n;
        return u += y, m += k, { p, m: d.get(p.marketId), value: y, cost: k };
      });
      f.sort((p, v) => v.value > p.value ? 1 : v.value < p.value ? -1 : 0), e === this.seq && (this.data = { state: "ready", data: { me: i, rows: f, value: u, cost: m } });
    } catch (i) {
      if (e !== this.seq) return;
      this.data = i instanceof $ && i.isAuth ? { state: "ready", data: null } : { state: "error", error: i };
    }
  }
  outcomeTitle(t, e) {
    if (!t || !e) return "—";
    const s = t.outcomes.find((r) => r.outcomeId === e);
    if (s) return s.title;
    const i = t.outcomes.find((r) => r.noOutcomeId === e);
    return i ? `${i.title} · ${this.t("common.no")}` : "—";
  }
  render() {
    const t = n`<div class="head"><span class="label muted">${this.t("summary.title")}</span>${this.href ? n`<a href=${this.href} part="view-all">${this.t("summary.viewAll")} →</a>` : h}</div>`;
    if (this.data.state === "idle" || this.data.state === "loading")
      return n`<div class="card c" part="card" aria-busy="true">${t}<div class="skeleton" style="height:34px;width:60%"></div><div class="skeleton" style="height:90px"></div><span class="sr-only" role="status">${this.t("common.loading")}</span></div>`;
    if (this.data.state === "error") return n`<div class="card c" part="card">${t}${this.renderError(this.data.error, () => {
      this.load();
    })}</div>`;
    const e = this.data.data;
    if (!e)
      return n`<div class="card c" part="card">${t}
        <div class="total" style="font-size:1.35em">${this.t("summary.signIn")}</div>
        <p class="muted small">${this.t("summary.signInHint")}</p>
        ${this.signInHref ? n`<div class="actions"><a class="btn primary" part="sign-in" href=${this.signInHref}>${this.t("summary.signInAction")}</a></div>` : h}
      </div>`;
    const s = BigInt(e.me.availableSats || "0") + BigInt(e.me.lockedSats || "0"), i = e.value - e.cost, r = e.cost > 0n ? ` (${i >= 0n ? "+" : "−"}${(Math.abs(Number(i)) / Number(e.cost) * 100).toFixed(1)}%)` : "", a = (l) => this.marketHref ? this.marketHref.replace("{id}", encodeURIComponent(l)) : null;
    return n`<div class="card c" part="card">
      ${t}
      <div>
        <div class="total" part="total" title=${this.t("summary.totalHint")}>${this.money(s + e.value)}</div>
        <div class="sub">
          ${e.rows.length ? n`<span class=${i > 0n ? "pos" : i < 0n ? "neg" : "muted"}>${this.money(i, { signed: !0 })}</span><span class="muted">${r} ${this.t("summary.pnl")}</span>` : n`<span class="muted">${this.t("summary.cash", { amount: this.money(e.me.availableSats) })}</span>`}
        </div>
      </div>
      <div class="rows" part="positions">
        ${e.rows.length ? e.rows.slice(0, Math.max(1, this.max)).map(({ p: l, m: d, value: c, cost: u }) => {
      const m = this.outcomeTitle(d, l.outcomeId), f = /(^no$| · no$)/i.test(m), p = Number(l.shares), v = u > 0n && p > 0 ? Number(u) / p : null, g = n`<div class="t"><div class="q" title=${d?.title ?? ""}>${d?.title ?? l.marketId}</div><div class="s"><b class=${f ? "neg" : "pos"}>${m.toLocaleUpperCase(this.loc)}</b> · ${this.shares(Math.round(p))} @ ${this.price(v)}</div></div>
                <div class="pl ${c - u > 0n ? "pos" : c - u < 0n ? "neg" : "muted"}">${this.money(c - u, { signed: !0 })}</div>`, y = a(l.marketId);
      return y ? n`<a class="r" href=${y}>${g}</a>` : n`<div class="r">${g}</div>`;
    }) : n`<div class="r"><div class="t"><div class="q muted">${this.t("summary.noPositions")}</div><div class="s">${this.t("summary.noPositionsHint")}</div></div></div>`}
      </div>
    </div>`;
  }
}
S("predyx-portfolio-summary", gs);
class bs extends _ {
  constructor() {
    super(), this.deltaTimer = null, this.timer = null, this.soon = null, this.onOrder = () => {
      this.soon && clearTimeout(this.soon), this.soon = setTimeout(() => {
        this.load();
      }, 700);
    }, this.delta = null, this.refreshMs = 15e3, this.data = { state: "idle" };
  }
  static {
    this.properties = {
      href: { type: String },
      signInHref: { type: String, attribute: "sign-in-href" },
      refreshMs: { type: Number, attribute: "refresh-ms" },
      label: { type: String },
      data: { state: !0 },
      delta: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      :host {
        display: inline-block;
        container-type: normal;
      }
      .pill {
        display: inline-flex;
        align-items: baseline;
        gap: 7px;
        padding: 8px 12px;
        border: 1px solid var(--p-border);
        border-radius: calc(var(--p-radius) * 0.75);
        background: var(--p-surface);
        color: var(--p-text);
        text-decoration: none;
        white-space: nowrap;
      }
      a.pill:hover {
        border-color: var(--p-muted);
      }
      .k {
        font-size: 0.72em;
        letter-spacing: 0.06em;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--p-muted);
      }
      .v {
        font-family: var(--p-font-mono);
        font-weight: 600;
      }
      .delta {
        font-family: var(--p-font-mono);
        font-size: 0.78em;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 999px;
        animation: pop 0.3s ease-out;
      }
      .delta.pos {
        background: color-mix(in srgb, var(--p-positive) 15%, transparent);
      }
      .delta.neg {
        background: color-mix(in srgb, var(--p-negative) 15%, transparent);
      }
      @keyframes pop {
        from {
          transform: scale(0.6);
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .delta {
          animation: none;
        }
      }
      .skeleton {
        display: inline-block;
        width: 120px;
        height: 36px;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-placed", this.onOrder), document.addEventListener("predyx-order-cancelled", this.onOrder), this.refreshMs > 0 && (this.timer = setInterval(() => typeof document < "u" && !document.hidden && void this.load(), this.refreshMs)), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-placed", this.onOrder), document.removeEventListener("predyx-order-cancelled", this.onOrder), this.timer && clearInterval(this.timer), this.soon && clearTimeout(this.soon);
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    q(t) && this.onOrder();
  }
  async load() {
    this.data.state === "idle" && (this.data = { state: "loading" });
    try {
      const t = this.data.state === "ready" && this.data.data ? BigInt(this.data.data.availableSats || "0") : null, e = await this.api.me();
      this.data = { state: "ready", data: e };
      const s = BigInt(e.availableSats || "0");
      t !== null && s !== t && (this.delta = s - t, this.deltaTimer && clearTimeout(this.deltaTimer), this.deltaTimer = setTimeout(() => this.delta = null, 4e3));
    } catch (t) {
      this.data = t instanceof $ && t.isAuth ? { state: "ready", data: null } : { state: "error", error: t, data: this.data.state === "ready" ? this.data.data ?? void 0 : void 0 };
    }
  }
  render() {
    if (this.data.state === "idle" || this.data.state === "loading") return n`<span class="skeleton" aria-hidden="true"></span><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "ready" && !this.data.data)
      return this.signInHref ? n`<a class="btn primary sm" part="sign-in" href=${this.signInHref}>${this.t("balance.signIn")}</a>` : h;
    const t = this.data.data ?? null, e = t ? this.money(t.availableSats) : "—", s = this.data.state === "error" ? this.errorText(this.data.error) : "", i = n`<span class="k">${this.label ?? this.t("balance.label")}</span><span class="v" part="amount">${e}</span>${this.delta ? n`<span class="delta ${this.delta > 0n ? "pos" : "neg"}" part="delta" title=${this.t("balance.changed", { amount: this.money(this.delta, { signed: !0 }) })}>${this.money(this.delta, { signed: !0 })}</span>` : h}`;
    return this.href ? n`<a class="pill" part="pill" href=${this.href} title=${s}>${i}</a>` : n`<span class="pill" part="pill" title=${s}>${i}</span>`;
  }
}
S("predyx-balance", bs);
class vs extends _ {
  static {
    this.properties = {
      href: { type: String },
      max: { type: Number },
      heading: { type: String },
      noHeader: { type: Boolean, attribute: "no-header" },
      layout: { type: String, reflect: !0 },
      allHref: { type: String, attribute: "all-href" },
      current: { type: String },
      data: { state: !0 }
    };
  }
  constructor() {
    super(), this.max = 6, this.noHeader = !1, this.layout = "tiles", this.data = { state: "idle" };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      h2 {
        font-size: 1.2em;
        margin-bottom: calc(var(--p-space) * 1.5);
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: calc(var(--p-space) * 1.5);
        grid-template-columns: 1fr;
      }
      @container (min-width: 520px) {
        ul {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @container (min-width: 860px) {
        ul {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }
      li {
        min-width: 0;
      }
      .tile {
        all: unset;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 4px;
        width: 100%;
        cursor: pointer;
        background: var(--p-surface);
        border: 1px solid var(--p-border);
        border-radius: var(--p-radius);
        padding: calc(var(--p-space) * 2.25);
        color: var(--p-text);
      }
      .tile:hover {
        border-color: color-mix(in srgb, var(--p-muted) 45%, var(--p-border));
      }
      .tile:focus-visible {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
      }
      .row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .name {
        font-weight: 700;
        font-size: 1.08em;
      }
      .n {
        font-family: var(--p-font-mono);
        font-size: 0.78em;
        color: var(--p-positive);
        text-transform: uppercase;
      }
      .d {
        color: var(--p-muted);
        font-size: 0.88em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .strip {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--p-border) transparent;
        padding-bottom: 4px;
      }
      .strip a,
      .strip button {
        all: unset;
        cursor: pointer;
        white-space: nowrap;
        padding: 6px 12px;
        border-radius: calc(var(--p-radius) * 0.75);
        border: 1px solid var(--p-border);
        background: var(--p-surface);
        font-size: 0.9em;
        font-weight: 600;
        color: var(--p-muted);
      }
      .strip a:hover,
      .strip button:hover {
        color: var(--p-text);
      }
      .strip [aria-current='true'] {
        color: var(--p-text);
        border-color: var(--p-muted);
      }
      .strip .n {
        font-family: var(--p-font-mono);
        font-weight: 400;
        margin-left: 6px;
        color: var(--p-muted);
      }
      .sk {
        height: 76px;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.load();
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  async load() {
    this.data = { state: "loading" };
    try {
      const [t, e] = await Promise.all([
        this.api.categories(),
        this.api.markets({ status: "open", sort: "volume", limit: 100 }).catch(() => ({ markets: [], nextCursor: null }))
      ]), s = /* @__PURE__ */ new Map();
      for (const i of t.categories ?? []) i.openMarketCount > 0 && s.set(i.slug, { name: i.slug, open: i.openMarketCount, volume: 0n, titles: [] });
      for (const i of e.markets ?? [])
        if (i.status === "open")
          for (const r of i.categories) {
            const a = s.get(r);
            a && (a.volume += BigInt(i.volumeSats || "0"), a.titles.length < 2 && a.titles.push(i.title));
          }
      this.data = { state: "ready", data: [...s.values()].sort((i, r) => r.open - i.open || i.name.localeCompare(r.name)) };
    } catch (t) {
      this.data = { state: "error", error: t };
    }
  }
  select(t, e) {
    this.emit("category-select", { category: e }, !0) || t.preventDefault();
  }
  render() {
    const t = this.noHeader ? h : n`<h2>${this.heading ?? this.t("categories.title")}</h2>`;
    if (this.data.state === "idle" || this.data.state === "loading")
      return n`${t}<ul aria-hidden="true">${Array.from({ length: Math.min(this.max, 3) }, () => n`<li><div class="skeleton sk"></div></li>`)}</ul><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return n`${t}${this.renderError(this.data.error, () => {
      this.load();
    })}`;
    const e = this.data.data.slice(0, Math.max(1, this.max));
    if (!e.length) return n`${t}<div class="state" part="empty"><p>${this.t("categories.empty")}</p></div>`;
    if (this.layout === "chips") {
      const s = this.data.data;
      return n`${t}<nav class="strip" part="list" aria-label=${this.heading ?? this.t("categories.title")}>
        ${this.allHref ? n`<a href=${this.allHref} aria-current=${this.current ? "false" : "true"}>${this.t("markets.allCategories")}</a>` : h}
        ${s.map((i) => {
        const r = this.href?.replace("{category}", encodeURIComponent(i.name)), a = n`${z(i.name)}<span class="n">${i.open}</span>`, l = this.current === i.name ? "true" : "false";
        return r ? n`<a part="tile" href=${r} aria-current=${l} @click=${(d) => this.select(d, i.name)}>${a}</a>` : n`<button type="button" part="tile" aria-current=${l} @click=${(d) => this.select(d, i.name)}>${a}</button>`;
      })}
      </nav>`;
    }
    return n`${t}<ul part="list">
      ${e.map((s) => {
      const i = n`<span class="row"><span class="name">${z(s.name)}</span><span class="n">${this.t("categories.open", { n: s.open })}</span></span>
          <span class="d">${this.t("categories.volume", { amount: this.money(s.volume, { compact: !0 }) })} · ${s.titles.join(" · ")}</span>`, r = this.href?.replace("{category}", encodeURIComponent(s.name));
      return n`<li>${r ? n`<a class="tile" part="tile" href=${r} @click=${(a) => this.select(a, s.name)}>${i}</a>` : n`<button type="button" class="tile" part="tile" @click=${(a) => this.select(a, s.name)}>${i}</button>`}</li>`;
    })}
    </ul>`;
  }
}
S("predyx-categories", vs);
class ys extends _ {
  constructor() {
    super(), this.seq = 0, this.soon = null, this.onPlaced = () => {
      this.soon && clearTimeout(this.soon), this.soon = setTimeout(() => {
        this.load(!0);
      }, 700);
    }, this.noHeader = !1, this.max = 20, this.data = { state: "idle" }, this.market = null, this.confirming = null, this.cancelling = null, this.announcement = null;
  }
  static {
    this.properties = {
      marketId: { type: String, attribute: "market-id" },
      heading: { type: String },
      noHeader: { type: Boolean, attribute: "no-header" },
      max: { type: Number },
      data: { state: !0 },
      market: { state: !0 },
      confirming: { state: !0 },
      cancelling: { state: !0 },
      announcement: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: var(--p-space);
      }
      .table-wrap {
        overflow-x: auto;
      }
      .when {
        font-size: 0.78em;
        color: var(--p-muted);
      }
      td {
        white-space: nowrap;
      }
      th,
      td {
        padding-left: calc(var(--p-space) * 0.5);
        padding-right: calc(var(--p-space) * 0.5);
      }
      .confirm {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-placed", this.onPlaced), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-placed", this.onPlaced), this.soon && clearTimeout(this.soon);
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  willUpdate(t) {
    super.willUpdate(t), t.has("marketId") && t.get("marketId") !== void 0 && this.load();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    const e = this.marketId;
    (q(t) && (!t.data.marketId || t.data.marketId === e) || e && P(t) === e) && this.onPlaced();
  }
  async load(t = !1) {
    const e = this.marketId;
    if (!e) return;
    const s = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    try {
      const [i, r] = await Promise.all([this.api.orders(e), this.market?.marketId === e ? Promise.resolve(this.market) : this.api.market(e).catch(() => null)]);
      if (s !== this.seq) return;
      this.market = r;
      const a = [...i.orders ?? []].sort((l, d) => new Date(d.createdAt ?? 0).getTime() - new Date(l.createdAt ?? 0).getTime());
      this.data = { state: "ready", data: a };
    } catch (i) {
      if (s !== this.seq) return;
      this.data = i instanceof $ && i.isAuth ? { state: "ready", data: null } : { state: "error", error: i };
    }
  }
  async cancel(t) {
    this.cancelling = t.orderId, this.announcement = null;
    try {
      const e = await this.api.cancel(t.orderId);
      this.announcement = { ok: !0, text: e.refundSats && e.refundSats !== "0" ? this.t("portfolio.cancelledRefund", { amount: this.money(e.refundSats) }) : this.t("portfolio.cancelled") }, this.emit("order-cancelled", { orderId: t.orderId, refundSats: e.refundSats ?? null }), await this.load(!0);
    } catch (e) {
      this.announcement = { ok: !1, text: this.errorText(e) };
    } finally {
      this.cancelling = null, this.confirming = null;
    }
  }
  outcomeTitle(t) {
    const e = this.market;
    if (!e || !t) return "";
    const s = e.outcomes.find((r) => r.outcomeId === t);
    if (s) return s.title;
    const i = e.outcomes.find((r) => r.noOutcomeId === t);
    return i ? `${i.title} · ${this.t("common.no")}` : "";
  }
  statusText(t) {
    const e = `orders.status.${t.toLowerCase()}`, s = this.t(e);
    return s === e ? t : s;
  }
  render() {
    const t = this.noHeader ? h : n`<header><h3>${this.heading ?? this.t("orders.title")}</h3><slot name="actions"></slot></header>`;
    return n`<section part="root">${t}${this.renderBody()}</section>`;
  }
  renderBody() {
    if (this.data.state === "idle" || this.data.state === "loading")
      return n`<div class="skeleton" style="height:84px" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    if (!t) return n`<div class="state" part="signed-out"><p>${this.t("orders.signIn")}</p></div>`;
    if (!t.length) return n`<div class="state" part="empty"><p>${this.t("orders.empty")}</p></div>`;
    const e = (s) => s.type === "limit" ? this.t("trade.type.limit") : s.type === "stop" ? s.stopType === "market" || s.price === null ? this.t("trade.type.stopMarket") : this.t("trade.type.stopLimit") : this.t("trade.type.market");
    return n`
      <div role="status" aria-live="polite">${this.announcement ? n`<p class="notice ${this.announcement.ok ? "ok" : "error"}" style="margin-bottom:8px">${this.announcement.text}</p>` : h}</div>
      <div class="table-wrap"><table part="orders">
        <thead><tr><th>${this.t("portfolio.type")}</th><th class="r">${this.t("portfolio.shares")}</th><th class="r">${this.t("portfolio.price")}</th><th>${this.t("orders.status")}</th><th class="r"><span class="sr-only">${this.t("portfolio.cancel")}</span></th></tr></thead>
        <tbody>
          ${t.slice(0, Math.max(1, this.max)).map((s) => {
      const i = kt(s), r = this.cancelling === s.orderId, a = [s.stopPrice !== null && s.stopPrice !== void 0 ? `stop ${this.price(s.stopPrice)}` : "", s.price !== null ? this.price(s.price) : ""].filter(Boolean).join(" → ") || this.price(s.averagePrice), l = this.outcomeTitle(s.outcomeId);
      return n`<tr>
              <td><span class=${s.side === "buy" ? "pos" : "neg"}>${this.t(s.side === "buy" ? "trade.buy" : "trade.sell")}</span> ${l}<div class="when">${e(s)} · ${this.date(s.createdAt, !0)}</div></td>
              <td class="r num">${s.filledShares ? `${this.shares(s.filledShares)} / ` : ""}${this.shares(s.shares)}</td>
              <td class="r num">${a}</td>
              <td><span class="badge ${i ? "open" : ""}">${this.statusText(s.status)}</span></td>
              <td class="r">
                ${i ? this.confirming === s.orderId ? n`<span class="confirm" role="group" aria-label=${this.t("portfolio.cancelConfirm")}>
                        <span class="small">${this.t("portfolio.cancelConfirm")}</span>
                        <button class="btn sm danger" type="button" ?disabled=${r} @click=${() => {
        this.cancel(s);
      }}>${this.t("common.yes")}</button>
                        <button class="btn sm" type="button" ?disabled=${r} @click=${() => this.confirming = null}>${this.t("common.no")}</button>
                      </span>` : n`<button class="btn sm danger" type="button" @click=${() => this.confirming = s.orderId}>${this.t("common.cancel")}</button>` : h}
              </td>
            </tr>`;
    })}
        </tbody>
      </table></div>`;
  }
}
S("predyx-orders", ys);
const ks = ["all", "trades", "orders", "payouts", "balance"], $s = /* @__PURE__ */ new Set(["BUY_SHARE", "SELL_SHARE", "PAIR_REDEEM", "NEGRISK_SPLIT", "NEGRISK_MERGE", "LIMIT_FILL_SETTLE", "LIMIT_FILL_FEE"]), xs = /* @__PURE__ */ new Set(["LIMIT_LOCK", "LIMIT_UNLOCK", "STOP_ESCROW_LOCK", "STOP_ESCROW_UNLOCK"]), ws = /* @__PURE__ */ new Set(["RESOLUTION_PAYOUT", "REFUND", "REVERSAL", "REWARD"]), Ss = (o) => $s.has(o) || o.startsWith("trade") ? "trades" : xs.has(o) || o.startsWith("order") ? "orders" : ws.has(o) || /payout|refund|win/.test(o) ? "payouts" : "balance";
class Is extends _ {
  constructor() {
    super(), this.soon = null, this.limit = 25, this.noHeader = !1, this.kind = "all", this.data = { state: "idle" };
  }
  static {
    this.properties = {
      limit: { type: Number },
      marketHref: { type: String, attribute: "market-href" },
      heading: { type: String },
      noHeader: { type: Boolean, attribute: "no-header" },
      kind: { state: !0 },
      data: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      h2 {
        font-size: 1.2em;
        margin-bottom: calc(var(--p-space) * 1.5);
      }
      .table-wrap {
        overflow-x: auto;
      }
      a {
        color: inherit;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: var(--p-space);
      }
      .chip {
        min-height: 30px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--p-border);
        background: var(--p-surface);
        cursor: pointer;
        font-size: 0.85em;
        font-weight: 600;
        color: var(--p-muted);
      }
      .chip[aria-pressed='true'] {
        background: var(--p-primary);
        border-color: var(--p-primary);
        color: var(--p-on-primary);
      }
      td.when {
        font-family: var(--p-font-mono);
        color: var(--p-muted);
        white-space: nowrap;
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.load();
  }
  onKitChanged() {
    super.onKitChanged(), this.load();
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    q(t) && (this.soon && clearTimeout(this.soon), this.soon = setTimeout(() => {
      this.load(!0);
    }, 500));
  }
  async load(t = !1) {
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    try {
      const s = (await this.api.transactions({ limit: this.limit })).transactions ?? [], i = /* @__PURE__ */ new Map(), r = [...new Set(s.map((a) => a.marketId).filter((a) => !!a))];
      for (const a of await G(r, 4, (l) => this.api.market(l))) a.status === "fulfilled" && i.set(a.value.marketId, a.value);
      this.data = { state: "ready", data: { list: s, markets: i } };
    } catch (e) {
      e instanceof $ && e.isAuth ? this.data = { state: "ready", data: "signed-out" } : e instanceof $ && e.status === 404 ? this.data = { state: "ready", data: "unavailable" } : this.data = { state: "error", error: e };
    }
  }
  typeLabel(t) {
    const e = `tx.type.${t}`, s = this.t(e);
    if (s !== e) return s;
    const i = t.replace(/[._]+/g, " ").trim().toLowerCase();
    return i ? i[0].toUpperCase() + i.slice(1) : t;
  }
  render() {
    const t = this.noHeader ? h : n`<h2>${this.heading ?? this.t("tx.title")}</h2>`;
    return n`<section part="root">${t}${this.renderBody()}</section>`;
  }
  renderBody() {
    if (this.data.state === "idle" || this.data.state === "loading")
      return n`<div class="skeleton" style="height:120px" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    if (t === "signed-out") return n`<div class="state" part="signed-out"><p>${this.t("tx.signIn")}</p></div>`;
    if (t === "unavailable") return n`<div class="state" part="unavailable"><p>${this.t("tx.unavailable")}</p></div>`;
    if (!t.list.length) return n`<div class="state" part="empty"><p>${this.t("tx.empty")}</p></div>`;
    const e = t.list.filter((i) => this.kind === "all" || Ss(i.type) === this.kind), s = n`<div class="chips" role="group" aria-label=${this.t("tx.filter")} part="filters">
      ${ks.map((i) => n`<button type="button" class="chip" aria-pressed=${this.kind === i ? "true" : "false"} @click=${() => this.kind = i}>${this.t(`tx.filter.${i}`)}</button>`)}
    </div>`;
    return e.length ? n`${s}<div class="card" style="padding:0"><div class="table-wrap"><table part="transactions">
      <thead><tr><th>${this.t("tx.when")}</th><th>${this.t("tx.type")}</th><th>${this.t("tx.market")}</th><th class="r">${this.t("tx.amount")}</th></tr></thead>
      <tbody>
        ${e.map((i) => {
      const r = i.marketId ? t.markets.get(i.marketId) : void 0, a = String(i.amountSats ?? "0"), l = a.startsWith("-"), d = r?.title ?? i.marketId ?? "", c = r && this.marketHref ? n`<a href=${this.marketHref.replace("{id}", encodeURIComponent(r.marketId))}>${d}</a>` : d || n`<span class="muted">—</span>`;
      return n`<tr>
            <td class="when">${this.date(i.createdAt, !0)}</td>
            <td>${this.typeLabel(i.type)}</td>
            <td>${c}</td>
            <td class="r num ${l ? "neg" : /[1-9]/.test(a) ? "pos" : ""}">${/^-?\d+$/.test(a) ? this.money(a, { signed: !0 }) : a}</td>
          </tr>`;
    })}
      </tbody>
    </table></div></div>` : n`${s}<div class="state" part="empty"><p>${this.t("tx.empty")}</p></div>`;
  }
}
S("predyx-transactions", Is);
class Ts extends _ {
  constructor() {
    super(), this.next = 1, this.titles = /* @__PURE__ */ new Map(), this.held = null, this.onPlaced = (t) => {
      const e = t.detail;
      (e?.kind !== "market" || !this.kit.events.enabled) && this.add("ok", this.t("notify.orderPlaced"), e?.marketId ?? null), this.held = null;
    }, this.onCancelled = () => {
      this.add("info", this.t("notify.orderCancelled"), null);
    }, this.max = 3, this.duration = 6e3, this.position = "bottom-right", this.toasts = [];
  }
  static {
    this.properties = {
      max: { type: Number },
      duration: { type: Number },
      marketHref: { type: String, attribute: "market-href" },
      position: { type: String, reflect: !0 },
      toasts: { state: !0 }
    };
  }
  static {
    this.styles = [
      T,
      E,
      x`
      :host {
        position: fixed;
        z-index: 1000;
        bottom: 16px;
        right: 16px;
        width: min(360px, calc(100vw - 32px));
        container-type: normal;
        pointer-events: none;
      }
      :host([position='bottom-left']) {
        right: auto;
        left: 16px;
      }
      :host([position='top-right']) {
        bottom: auto;
        top: 16px;
      }
      :host([position='top-left']) {
        bottom: auto;
        top: 16px;
        right: auto;
        left: 16px;
      }
      /* Phones: the bottom belongs to the market page's trade bar; toasts go on top, full width. */
      @media (max-width: 640px) {
        :host,
        :host([position]) {
          bottom: auto;
          top: 12px;
          left: 12px;
          right: 12px;
          width: auto;
        }
      }
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: var(--p-space);
      }
      li {
        pointer-events: auto;
        display: flex;
        gap: var(--p-space);
        align-items: start;
        padding: calc(var(--p-space) * 1.5);
        border-radius: var(--p-radius);
        border: 1px solid var(--p-border);
        border-left: 3px solid var(--p-muted);
        background: var(--p-surface);
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.25);
        animation: in 0.2s ease-out;
      }
      li.ok {
        border-left-color: var(--p-positive);
      }
      li.warn {
        border-left-color: var(--p-warning);
      }
      li div {
        flex: 1;
        min-width: 0;
      }
      li b {
        display: block;
      }
      li a {
        color: inherit;
      }
      .x {
        all: unset;
        cursor: pointer;
        color: var(--p-muted);
        padding: 0 4px;
      }
      .x:focus-visible {
        outline: 2px solid var(--p-focus);
      }
      @keyframes in {
        from {
          transform: translateY(8px);
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        li {
          animation: none;
        }
      }
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), document.addEventListener("predyx-order-placed", this.onPlaced), document.addEventListener("predyx-order-cancelled", this.onCancelled);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), document.removeEventListener("predyx-order-placed", this.onPlaced), document.removeEventListener("predyx-order-cancelled", this.onCancelled);
  }
  get wantsSiteEvents() {
    return !0;
  }
  onSiteEvent(t) {
    this.handle(t);
  }
  async handle(t) {
    const e = t.data, s = typeof e.marketId == "string" ? e.marketId : null, i = (a) => this.money(String(a ?? "0"));
    if (q(t)) {
      if (this.held = null, t.type === "trade.filled") {
        const a = this.shares(Number(e.shares ?? 0));
        return this.add("ok", this.t(e.side === "sell" ? "notify.sold" : "notify.bought", { shares: a }), s);
      }
      return t.type === "payout.credited" ? this.add("ok", this.t("notify.payout", { amount: i(e.amountSats) }), s) : t.type === "balance.allocated" ? this.add("info", this.t("notify.allocated", { amount: i(e.amountSats) }), null) : t.type === "balance.deallocated" ? this.add("info", this.t("notify.deallocated", { amount: i(e.amountSats) }), null) : void 0;
    }
    const r = P(t);
    if (!(!r || !await this.holds(r))) {
      if (t.type === "market.resolved") {
        const l = (await this.marketOf(r))?.outcomes.find((d) => d.outcomeId === e.winningOutcomeId)?.title ?? "";
        return this.add("warn", this.t("notify.resolved", { outcome: l }), r);
      }
      if (t.type === "market.voided") return this.add("warn", this.t("notify.voided"), r);
      if (t.type === "market.updated" && (e.change === "paused" || e.change === "resumed")) return this.add("warn", this.t(e.change === "paused" ? "notify.paused" : "notify.resumed"), r);
    }
  }
  /** Market events only concern the user when they hold a position there. */
  async holds(t) {
    if (!this.held)
      try {
        const e = await this.api.positions({ status: "open", limit: 100 });
        this.held = new Set((e.positions ?? []).filter((s) => Number(s.shares) > 0).map((s) => s.marketId));
      } catch {
        this.held = /* @__PURE__ */ new Set();
      }
    return this.held.has(t);
  }
  marketOf(t) {
    let e = this.titles.get(t);
    return e || (e = this.api.market(t).catch(() => null), this.titles.set(t, e)), e;
  }
  /** Shows a toast; the market's title is the second line when there is one. */
  async add(t, e, s) {
    const i = s ? await this.marketOf(s) : null, r = { id: this.next++, tone: t, title: e, text: i?.title ?? "", href: i && this.marketHref ? this.marketHref.replace("{id}", encodeURIComponent(i.marketId)) : null };
    this.toasts = [r, ...this.toasts].slice(0, Math.max(1, this.max)), this.duration > 0 && setTimeout(() => this.dismiss(r.id), this.duration);
  }
  dismiss(t) {
    this.toasts = this.toasts.filter((e) => e.id !== t);
  }
  render() {
    return n`<ol role="status" aria-live="polite" aria-label=${this.t("notify.title")} part="list">
      ${this.toasts.map(
      (t) => n`<li class=${t.tone} part="toast">
          <div><b>${t.title}</b>${t.text ? t.href ? n`<a href=${t.href}>${t.text}</a>` : n`<span class="muted small">${t.text}</span>` : h}</div>
          <button type="button" class="x" aria-label=${this.t("notify.dismiss")} @click=${() => this.dismiss(t.id)}>×</button>
        </li>`
    )}
    </ol>`;
  }
}
S("predyx-notifications", Ts);
export {
  ce as DEFAULT_STREAM_URL,
  le as I18n,
  $ as KitError,
  lt as PredyxApi,
  bs as PredyxBalance,
  vs as PredyxCategories,
  hs as PredyxChart,
  fs as PredyxConfig,
  ps as PredyxMarket,
  rs as PredyxMarketCard,
  cs as PredyxMarkets,
  Ts as PredyxNotifications,
  ys as PredyxOrders,
  ms as PredyxPortfolio,
  gs as PredyxPortfolioSummary,
  ss as PredyxTrade,
  Is as PredyxTransactions,
  ue as PriceFeed,
  be as SATS_PER_SHARE,
  de as SiteEvents,
  xt as Unit,
  Ct as buildUrl,
  $e as configure,
  Pt as en,
  Ee as formatDate,
  Se as formatDecimal,
  Ie as formatMoney,
  yt as formatPrice,
  _e as formatRelative,
  Te as formatShares,
  Nt as getKit,
  q as isAccountEvent,
  kt as isOpenOrder,
  P as marketOf,
  at as newIdempotencyKey,
  xe as onKitChange,
  Zt as parseTheme,
  As as percentToPrice,
  _s as resetKit,
  Me as themeVars,
  j as watchlist
};
//# sourceMappingURL=predyx-ui-kit.bundle.js.map
