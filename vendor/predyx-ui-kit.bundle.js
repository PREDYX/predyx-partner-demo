class y extends Error {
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
function tt() {
  const o = globalThis.crypto;
  if (o?.randomUUID) return `kit-${o.randomUUID()}`;
  const t = new Uint8Array(16);
  if (o?.getRandomValues) o.getRandomValues(t);
  else for (let e = 0; e < t.length; e++) t[e] = Math.floor(Math.random() * 256);
  return `kit-${Array.from(t, (e) => e.toString(16).padStart(2, "0")).join("")}`;
}
const O = encodeURIComponent;
function xt(o, t, e) {
  const s = o.replace(/\/+$/, ""), i = e ? Object.entries(e).filter(([, r]) => r != null && r !== "").map(([r, a]) => `${O(r)}=${O(String(a))}`).join("&") : "";
  return `${s}${t.startsWith("/") ? t : `/${t}`}${i ? `?${i}` : ""}`;
}
class it {
  constructor(t = {}) {
    this.inflight = /* @__PURE__ */ new Map(), this.markets = (e = {}) => this.get("/markets", { status: e.status, limit: e.limit, cursor: e.cursor ?? void 0 }), this.market = (e) => this.get(`/markets/${O(e)}`), this.prices = (e) => this.get(`/markets/${O(e)}/prices`), this.chart = (e, s) => this.get(`/markets/${O(e)}/chart`, { period: s }), this.orderbook = (e, s) => this.get(`/markets/${O(e)}/orderbook`, { outcomeId: s }), this.me = () => this.get("/me"), this.positions = (e = {}) => this.get("/me/positions", e), this.orders = (e) => this.get("/me/orders", { marketId: e }), this.trade = (e, s = tt()) => this.send("POST", "/trades", e, s), this.order = (e, s = tt()) => this.send("POST", "/orders", e, s), this.transactions = (e = {}) => this.get("/me/transactions", { limit: e.limit, cursor: e.cursor ?? void 0 }), this.cancel = (e) => this.send("DELETE", `/orders/${O(e)}`, void 0, tt()), this.o = t, this.baseUrl = t.baseUrl ?? "/predyx";
  }
  /** The same settings against another route (an element's own `base-url`). */
  withBaseUrl(t) {
    return new it({ ...this.o, baseUrl: t });
  }
  // ------------------------------------------------------------------ plumbing
  /** GET; identical calls running at the same time share one request. */
  get(t, e) {
    const s = xt(this.baseUrl, t, e), i = this.inflight.get(s);
    if (i) return i;
    const r = this.run("GET", s).finally(() => this.inflight.delete(s));
    return this.inflight.set(s, r), r;
  }
  send(t, e, s, i) {
    return this.run(t, xt(this.baseUrl, e), s, i);
  }
  async run(t, e, s, i) {
    const r = Math.max(0, this.o.retries ?? 1), a = this.o.sleep ?? ((n) => new Promise((c) => setTimeout(c, n)));
    for (let n = 0; ; n++)
      try {
        return await this.once(t, e, s, i);
      } catch (c) {
        const h = c instanceof y ? c : new y(0, "network");
        if (!(h.isRetryable && h.status !== 429 && n < r && (t === "GET" || !!i))) throw h;
        await a(400 * 2 ** n);
      }
  }
  async once(t, e, s, i) {
    const r = this.o.fetch ?? globalThis.fetch.bind(globalThis), n = { accept: "application/json", ...typeof this.o.headers == "function" ? await this.o.headers() : this.o.headers ?? {} };
    s !== void 0 && (n["content-type"] = "application/json"), i && (n["idempotency-key"] = i);
    const c = new AbortController(), h = setTimeout(() => c.abort(), this.o.timeoutMs ?? 15e3);
    let p;
    try {
      p = await r(e, {
        method: t,
        headers: n,
        body: s === void 0 ? void 0 : JSON.stringify(s),
        credentials: this.o.credentials ?? "same-origin",
        signal: c.signal
      });
    } catch {
      throw new y(0, c.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(h);
    }
    const m = await p.text().catch(() => "");
    let u = null;
    if (m)
      try {
        u = JSON.parse(m);
      } catch {
        if (p.ok) throw new y(p.status, "bad_response");
      }
    if (p.ok) return u;
    const f = u && typeof u == "object" ? u : {}, v = typeof f.error == "string" ? f.error : typeof f.code == "string" ? f.code : `http_${p.status}`, g = typeof f.message == "string" ? f.message : Array.isArray(f.message) ? f.message.join("; ") : null;
    throw new y(p.status, v, g);
  }
}
const wt = {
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
  "tx.type.market.refund": "Market voided: refund"
};
class Xt {
  constructor(t = {}) {
    this.dicts = { en: { ...wt } };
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
    const i = this.dicts[this.language(t)]?.[e] ?? this.dicts.en?.[e] ?? wt[e] ?? e;
    return s ? i.replace(/\{(\w+)\}/g, (r, a) => a in s ? String(s[a]) : r) : i;
  }
}
const te = "https://stream.predyx.com", St = /^pub_[0-9a-f]{24}$/, ee = /^[0-9a-f-]{36}$/i;
class se {
  constructor(t, e = {}) {
    this.api = t, this.o = e, this.subs = /* @__PURE__ */ new Map(), this.socket = null, this.modeListeners = /* @__PURE__ */ new Set(), this.onVisibility = () => {
      if (typeof document < "u" && !document.hidden) for (const s of this.subs.keys()) this.schedulePoll(s, 0);
    }, this.currentMode = this.idleMode, e.publishableKey && !St.test(e.publishableKey) && console.warn("[predyx] publishableKey should look like pub_ followed by 24 hex characters"), typeof document < "u" && document.addEventListener("visibilitychange", this.onVisibility);
  }
  get canStream() {
    return !!this.o.io && !!this.o.publishableKey && St.test(this.o.publishableKey);
  }
  get mode() {
    return this.currentMode;
  }
  onMode(t) {
    return this.modeListeners.add(t), () => this.modeListeners.delete(t);
  }
  /** Price snapshots for one market; returns an unsubscribe function. */
  subscribe(t, e, s = {}) {
    if (!ee.test(t)) return () => {
    };
    let i = this.subs.get(t);
    const r = !i;
    return i || (i = { prices: /* @__PURE__ */ new Set(), trades: /* @__PURE__ */ new Set(), book: /* @__PURE__ */ new Set(), live: !1, timer: null }, this.subs.set(t, i)), i.prices.add(e), s.onTrade && i.trades.add(s.onTrade), s.onBook && i.book.add(s.onBook), r && (this.canStream && (this.ensureSocket(), this.socket?.connected && this.join(t)), this.schedulePoll(t, this.o.pollMs ?? 1e4)), () => {
      const a = this.subs.get(t);
      a && (a.prices.delete(e), s.onTrade && a.trades.delete(s.onTrade), s.onBook && a.book.delete(s.onBook), a.prices.size === 0 && a.trades.size === 0 && a.book.size === 0 && (a.timer && clearTimeout(a.timer), this.subs.delete(t), a.live && this.socket?.emit("unsubscribe", { marketId: t }), this.subs.size === 0 && this.closeSocket()));
    };
  }
  /** Stops everything (tests, page teardown). */
  close() {
    for (const t of this.subs.values()) t.timer && clearTimeout(t.timer);
    this.subs.clear(), this.closeSocket(), typeof document < "u" && document.removeEventListener("visibilitychange", this.onVisibility);
  }
  // ------------------------------------------------------------------ socket
  ensureSocket() {
    if (this.socket || !this.o.io || !this.o.publishableKey) return;
    const t = (this.o.url || te).replace(/\/+$/, ""), e = this.o.io(`${t}/partner`, {
      path: "/v1/stream/",
      transports: ["websocket"],
      query: { key: this.o.publishableKey },
      // The stream limits handshakes per IP; keep socket.io's backoff gentle.
      reconnectionDelay: 2e3,
      reconnectionDelayMax: 3e4
    });
    this.socket = e, e.on("connect", () => {
      for (const i of this.subs.keys()) this.join(i);
    }), e.on("price", (i) => this.subs.get(i?.marketId)?.prices.forEach((r) => r(i))), e.on("trade", (i) => this.subs.get(i?.marketId)?.trades.forEach((r) => r(i))), e.on("book", (i) => this.subs.get(i?.marketId)?.book.forEach((r) => r(i)));
    const s = () => {
      for (const [i, r] of this.subs)
        r.live && (r.live = !1, this.schedulePoll(i, 0));
      this.setMode("polling");
    };
    e.on("disconnect", (i) => {
      s(), i === "io server disconnect" && setTimeout(() => this.socket === e && e.connect?.(), 2e3);
    }), e.on("connect_error", s), e.on("stream.error", s);
  }
  join(t) {
    const e = this.socket;
    e && e.emit("subscribe", { marketId: t }, (s) => {
      const i = this.subs.get(t);
      i && s?.ok && (i.live = !0, i.timer && clearTimeout(i.timer), i.timer = null, s.prices && i.prices.forEach((r) => r(s.prices)), this.setMode("live"));
    });
  }
  closeSocket() {
    const t = this.socket;
    this.socket = null, t?.disconnect(), this.setMode(this.idleMode);
  }
  /** Mode while no market is live on the socket. */
  get idleMode() {
    return this.canStream || (this.o.pollMs ?? 1e4) > 0 ? "polling" : "off";
  }
  setMode(t) {
    t !== this.currentMode && (this.currentMode = t, this.modeListeners.forEach((e) => e(t)));
  }
  // ------------------------------------------------------------------ polling
  schedulePoll(t, e) {
    const s = this.o.pollMs ?? 1e4, i = this.subs.get(t);
    !i || i.live || s <= 0 || (i.timer && clearTimeout(i.timer), i.timer = setTimeout(async () => {
      const r = this.subs.get(t);
      if (!(!r || r.live)) {
        if (typeof document > "u" || !document.hidden)
          try {
            const a = await this.api.prices(t), n = this.subs.get(t);
            n && !n.live && n.prices.forEach((c) => c(a));
          } catch {
          }
        this.schedulePoll(t, s);
      }
    }, e));
  }
}
const Ht = 12, ie = 8;
function X(o, t) {
  const e = typeof o == "number" ? re(o) : o.trim(), s = /^(\d{1,18})(?:\.(\d{1,18}))?$/.exec(e);
  if (!s) throw new Error(`${t} must be a non-negative decimal`);
  const i = s[2] ?? "";
  return { n: BigInt(s[1] + i), scale: i.length };
}
function re(o) {
  if (!Number.isFinite(o) || o < 0) throw new Error("rate must be a non-negative finite number");
  return o.toFixed(Ht).replace(/\.?0+$/, "");
}
function ct(o, t, e) {
  let s = o, i = t;
  i > e && (s = s / 10n ** BigInt(i - e), i = e);
  const r = s.toString().padStart(i + 1, "0"), a = r.slice(0, r.length - i), n = i ? r.slice(r.length - i).replace(/0+$/, "") : "";
  return n ? `${a}.${n}` : a;
}
class ae {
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
    const e = await this.rate(), s = X(t, "amount"), i = X(e, "rate");
    return { amountSats: (s.n * i.n / 10n ** BigInt(s.scale + i.scale)).toString(), display: { unit: this.code, amount: ct(s.n, s.scale, ie), satsPerUnit: e } };
  }
  /** Sats -> the unit, rounded down to the unit's decimals. */
  async fromSats(t) {
    const e = await this.rate(), s = BigInt(typeof t == "number" ? Math.trunc(t) : t), i = X(e, "rate"), r = s * 10n ** BigInt(i.scale + this.decimals) / i.n;
    return ct(r, this.decimals, this.decimals);
  }
  checkRate(t) {
    const e = X(t, "satsPerUnit");
    if (e.n === 0n) throw new Error("satsPerUnit must be positive");
    return ct(e.n, e.scale, Ht);
  }
}
const Rt = 1n, oe = /^(-)?(\d+)(?:\.(\d+))?$/;
function et(o) {
  const t = oe.exec(o.trim());
  if (!t) throw new Error(`not a decimal: ${o}`);
  const e = t[3] ?? "", s = BigInt((t[2] ?? "0") + e);
  return { n: t[1] ? -s : s, scale: e.length };
}
function Dt(o, t) {
  const e = o < 0n, s = (e ? -o : o).toString().padStart(t + 1, "0"), i = s.slice(0, s.length - t), r = t ? `.${s.slice(s.length - t)}` : "";
  return `${e ? "-" : ""}${i}${r}`;
}
class T {
  constructor(t = {}) {
    const e = (t.code ?? "SAT").toUpperCase();
    this.isSats = e === "SAT" || e === "SATS", this.code = this.isSats ? "SAT" : e, this.du = new ae({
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
    const s = et(this.rateStr), i = e < 0n, r = (i ? -e : e) * 10n ** BigInt(s.scale + this.decimals) / s.n;
    return Dt(i ? -r : r, this.decimals);
  }
  /**
   * Same rule as toSats, synchronous, for live form validation and estimates. Null if the input
   * is not a non-negative decimal or the rate is not loaded. Orders use the SDK's toSats.
   */
  toSatsSync(t) {
    const e = t.trim();
    if (!/^\d+(\.\d+)?$/.test(e) || this.rateStr === null) return null;
    const s = et(e), i = et(this.rateStr);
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
    return !Number.isFinite(t) || !Number.isFinite(e) || t <= 0 || e <= 0 ? 0n : BigInt(Math.round(t * 1e6)) * BigInt(Math.round(e * 1e6)) * Rt / 1000000000000n;
  }
}
let U = {}, E = null, ne = 0;
const ht = /* @__PURE__ */ new Set();
function le() {
  return (typeof document < "u" ? document.documentElement.lang : "") || "en";
}
function Ft(o, t) {
  const e = o.api instanceof it ? o.api : new it({ ...o.api ?? {}, baseUrl: o.baseUrl ?? o.api?.baseUrl });
  return t?.feed.close(), {
    api: e,
    unit: new T(o.unit),
    i18n: new Xt(o.strings),
    feed: new se(e, o.stream),
    locale: o.locale ?? le(),
    theme: o.theme ?? null,
    minTradeSats: BigInt(Math.max(1, Math.floor(o.minTradeSats ?? 100))),
    priceFormat: o.priceFormat === "cents" ? "cents" : "percent",
    version: ++ne
  };
}
function ce(o) {
  return U = {
    ...U,
    ...o,
    strings: o.strings ? { ...U.strings ?? {}, ...o.strings } : U.strings
  }, E = Ft(U, E), ht.forEach((t) => t(E)), E;
}
function It() {
  return E || (E = Ft(U, null)), E;
}
function de(o) {
  return ht.add(o), () => ht.delete(o);
}
function ss() {
  E?.feed.close(), U = {}, E = null;
}
const _t = /* @__PURE__ */ new Map();
function F(o, t = {}) {
  const e = `${o}|${JSON.stringify(t)}`;
  let s = _t.get(e);
  return s || (s = new Intl.NumberFormat(o, t), _t.set(e, s)), s;
}
function he(o) {
  return F(o).formatToParts(1.5).find((t) => t.type === "decimal")?.value ?? ".";
}
function pe(o, t, e = {}) {
  const { n: s, scale: i } = et(o), r = e.maxDecimals ?? i;
  let a = s, n = i;
  n > r && (a = a / 10n ** BigInt(n - r), n = r);
  const c = Dt(a, n), h = c.startsWith("-"), [p = "0", m = ""] = (h ? c.slice(1) : c).split(".");
  let u = m.replace(/0+$/, "");
  const f = e.minDecimals ?? 0;
  u.length < f && (u = u.padEnd(f, "0"));
  const v = F(t).format(BigInt(p)), g = /^0*$/.test(p) && /^0*$/.test(u);
  return `${h && !g ? "−" : ""}${v}${u ? he(t) + u : ""}`;
}
function ue(o, t, e, s = {}) {
  const i = t.fromSats(o);
  let r;
  s.compact && Math.abs(Number(i)) >= 1e4 ? r = F(e, { notation: "compact", maximumFractionDigits: 1 }).format(Number(i)) : r = pe(i, e, { minDecimals: t.decimals, maxDecimals: t.decimals });
  const a = s.signed && /[1-9]/.test(i) && !i.startsWith("-") ? "+" : "";
  if (t.isSats) return `${a}${r} ${s.satsLabel ?? "sats"}`;
  const n = t.symbol ?? t.code;
  if (t.position === "prefix") {
    const c = r.startsWith("−");
    return `${c ? "−" : a}${n}${t.symbol ? "" : " "}${c ? r.slice(1) : r}`;
  }
  return `${a}${r} ${n}`;
}
function pt(o, t, e = "percent") {
  if (o == null || !Number.isFinite(o)) return "—";
  const s = o * 100, i = s > 0 && s < 1 || s > 99 && s < 100 ? 1 : 0;
  return e === "cents" ? `${F(t, { minimumFractionDigits: 0, maximumFractionDigits: i }).format(s)}¢` : F(t, { style: "percent", minimumFractionDigits: 0, maximumFractionDigits: i }).format(o);
}
function me(o, t) {
  return o == null || !Number.isFinite(o) ? "—" : F(t, { maximumFractionDigits: 2 }).format(o);
}
function fe(o, t, e = !1) {
  if (!o) return "—";
  const s = new Date(o);
  return Number.isNaN(s.getTime()) ? "—" : new Intl.DateTimeFormat(t, e ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(s);
}
function ge(o, t, e = Date.now()) {
  if (!o) return "—";
  const s = new Date(o).getTime();
  if (Number.isNaN(s)) return "—";
  const i = (s - e) / 1e3, r = new Intl.RelativeTimeFormat(t, { numeric: "auto" }), a = Math.abs(i);
  return a < 3600 ? r.format(Math.round(i / 60), "minute") : a < 86400 ? r.format(Math.round(i / 3600), "hour") : a < 86400 * 45 ? r.format(Math.round(i / 86400), "day") : a < 86400 * 365 ? r.format(Math.round(i / (86400 * 30)), "month") : r.format(Math.round(i / (86400 * 365)), "year");
}
function L(o) {
  const t = o.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const e = Number(t) / 100;
  return e > 0 && e < 1 ? Math.round(e * 1e4) / 1e4 : null;
}
const be = {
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
function qt(o) {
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
const At = /^[#(),.%\w\s"'-]{1,200}$/;
function ve(o) {
  const t = {};
  for (const [e, s] of Object.entries(be)) {
    const i = o[e];
    typeof i == "string" && At.test(i) && !/url\s*\(/i.test(i) && (t[s] = i);
  }
  return (o.chart ?? []).slice(0, 8).forEach((e, s) => {
    typeof e == "string" && At.test(e) && (t[`--predyx-chart-${s + 1}`] = e);
  }), t;
}
function ye(o) {
  return o ? typeof o == "string" ? o : o.mode ?? "light" : "light";
}
const $e = /* @__PURE__ */ new Set(["filled", "cancelled", "canceled", "rejected", "expired", "failed", "settled", "completed"]), jt = (o) => o.type !== "market" && !$e.has(o.status.toLowerCase());
const st = globalThis, mt = st.ShadowRoot && (st.ShadyCSS === void 0 || st.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, ft = /* @__PURE__ */ Symbol(), Ct = /* @__PURE__ */ new WeakMap();
let Kt = class {
  constructor(t, e, s) {
    if (this._$cssResult$ = !0, s !== ft) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = e;
  }
  get styleSheet() {
    let t = this.o;
    const e = this.t;
    if (mt && t === void 0) {
      const s = e !== void 0 && e.length === 1;
      s && (t = Ct.get(e)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), s && Ct.set(e, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const ke = (o) => new Kt(typeof o == "string" ? o : o + "", void 0, ft), x = (o, ...t) => {
  const e = o.length === 1 ? o[0] : t.reduce((s, i, r) => s + ((a) => {
    if (a._$cssResult$ === !0) return a.cssText;
    if (typeof a == "number") return a;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + a + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + o[r + 1], o[0]);
  return new Kt(e, o, ft);
}, xe = (o, t) => {
  if (mt) o.adoptedStyleSheets = t.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
  else for (const e of t) {
    const s = document.createElement("style"), i = st.litNonce;
    i !== void 0 && s.setAttribute("nonce", i), s.textContent = e.cssText, o.appendChild(s);
  }
}, Et = mt ? (o) => o : (o) => o instanceof CSSStyleSheet ? ((t) => {
  let e = "";
  for (const s of t.cssRules) e += s.cssText;
  return ke(e);
})(o) : o;
const { is: we, defineProperty: Se, getOwnPropertyDescriptor: Ie, getOwnPropertyNames: _e, getOwnPropertySymbols: Ae, getPrototypeOf: Ce } = Object, nt = globalThis, Mt = nt.trustedTypes, Ee = Mt ? Mt.emptyScript : "", Me = nt.reactiveElementPolyfillSupport, J = (o, t) => o, ut = { toAttribute(o, t) {
  switch (t) {
    case Boolean:
      o = o ? Ee : null;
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
} }, Vt = (o, t) => !we(o, t), Tt = { attribute: !0, type: String, converter: ut, reflect: !1, useDefault: !1, hasChanged: Vt };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), nt.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let B = class extends HTMLElement {
  static addInitializer(t) {
    this._$Ei(), (this.l ??= []).push(t);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t, e = Tt) {
    if (e.state && (e.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(t) && ((e = Object.create(e)).wrapped = !0), this.elementProperties.set(t, e), !e.noAccessor) {
      const s = /* @__PURE__ */ Symbol(), i = this.getPropertyDescriptor(t, s, e);
      i !== void 0 && Se(this.prototype, t, i);
    }
  }
  static getPropertyDescriptor(t, e, s) {
    const { get: i, set: r } = Ie(this.prototype, t) ?? { get() {
      return this[e];
    }, set(a) {
      this[e] = a;
    } };
    return { get: i, set(a) {
      const n = i?.call(this);
      r?.call(this, a), this.requestUpdate(t, n, s);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? Tt;
  }
  static _$Ei() {
    if (this.hasOwnProperty(J("elementProperties"))) return;
    const t = Ce(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(J("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(J("properties"))) {
      const e = this.properties, s = [..._e(e), ...Ae(e)];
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
      for (const i of s) e.unshift(Et(i));
    } else t !== void 0 && e.push(Et(t));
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
    return xe(t, this.constructor.elementStyles), t;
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
      const r = (s.converter?.toAttribute !== void 0 ? s.converter : ut).toAttribute(e, s.type);
      this._$Em = t, r == null ? this.removeAttribute(i) : this.setAttribute(i, r), this._$Em = null;
    }
  }
  _$AK(t, e) {
    const s = this.constructor, i = s._$Eh.get(t);
    if (i !== void 0 && this._$Em !== i) {
      const r = s.getPropertyOptions(i), a = typeof r.converter == "function" ? { fromAttribute: r.converter } : r.converter?.fromAttribute !== void 0 ? r.converter : ut;
      this._$Em = i;
      const n = a.fromAttribute(e, r.type);
      this[i] = n ?? this._$Ej?.get(i) ?? n, this._$Em = null;
    }
  }
  requestUpdate(t, e, s, i = !1, r) {
    if (t !== void 0) {
      const a = this.constructor;
      if (i === !1 && (r = this[t]), s ??= a.getPropertyOptions(t), !((s.hasChanged ?? Vt)(r, e) || s.useDefault && s.reflect && r === this._$Ej?.get(t) && !this.hasAttribute(a._$Eu(t, s)))) return;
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
        const { wrapped: a } = r, n = this[i];
        a !== !0 || this._$AL.has(i) || n === void 0 || this.C(i, void 0, r, n);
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
B.elementStyles = [], B.shadowRootOptions = { mode: "open" }, B[J("elementProperties")] = /* @__PURE__ */ new Map(), B[J("finalized")] = /* @__PURE__ */ new Map(), Me?.({ ReactiveElement: B }), (nt.reactiveElementVersions ??= []).push("2.1.2");
const gt = globalThis, Pt = (o) => o, rt = gt.trustedTypes, Ot = rt ? rt.createPolicy("lit-html", { createHTML: (o) => o }) : void 0, Wt = "$lit$", M = `lit$${Math.random().toFixed(9).slice(2)}$`, Jt = "?" + M, Te = `<${Jt}>`, z = document, Y = () => z.createComment(""), Z = (o) => o === null || typeof o != "object" && typeof o != "function", bt = Array.isArray, Pe = (o) => bt(o) || typeof o?.[Symbol.iterator] == "function", dt = `[ 	
\f\r]`, V = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, Ut = /-->/g, Nt = />/g, P = RegExp(`>|${dt}(?:([^\\s"'>=/]+)(${dt}*=${dt}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), zt = /'/g, Lt = /"/g, Yt = /^(?:script|style|textarea|title)$/i, Zt = (o) => (t, ...e) => ({ _$litType$: o, strings: t, values: e }), l = Zt(1), H = Zt(2), q = /* @__PURE__ */ Symbol.for("lit-noChange"), d = /* @__PURE__ */ Symbol.for("lit-nothing"), Bt = /* @__PURE__ */ new WeakMap(), N = z.createTreeWalker(z, 129);
function Gt(o, t) {
  if (!bt(o) || !o.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return Ot !== void 0 ? Ot.createHTML(t) : t;
}
const Oe = (o, t) => {
  const e = o.length - 1, s = [];
  let i, r = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", a = V;
  for (let n = 0; n < e; n++) {
    const c = o[n];
    let h, p, m = -1, u = 0;
    for (; u < c.length && (a.lastIndex = u, p = a.exec(c), p !== null); ) u = a.lastIndex, a === V ? p[1] === "!--" ? a = Ut : p[1] !== void 0 ? a = Nt : p[2] !== void 0 ? (Yt.test(p[2]) && (i = RegExp("</" + p[2], "g")), a = P) : p[3] !== void 0 && (a = P) : a === P ? p[0] === ">" ? (a = i ?? V, m = -1) : p[1] === void 0 ? m = -2 : (m = a.lastIndex - p[2].length, h = p[1], a = p[3] === void 0 ? P : p[3] === '"' ? Lt : zt) : a === Lt || a === zt ? a = P : a === Ut || a === Nt ? a = V : (a = P, i = void 0);
    const f = a === P && o[n + 1].startsWith("/>") ? " " : "";
    r += a === V ? c + Te : m >= 0 ? (s.push(h), c.slice(0, m) + Wt + c.slice(m) + M + f) : c + M + (m === -2 ? n : f);
  }
  return [Gt(o, r + (o[e] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), s];
};
class G {
  constructor({ strings: t, _$litType$: e }, s) {
    let i;
    this.parts = [];
    let r = 0, a = 0;
    const n = t.length - 1, c = this.parts, [h, p] = Oe(t, e);
    if (this.el = G.createElement(h, s), N.currentNode = this.el.content, e === 2 || e === 3) {
      const m = this.el.content.firstChild;
      m.replaceWith(...m.childNodes);
    }
    for (; (i = N.nextNode()) !== null && c.length < n; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const m of i.getAttributeNames()) if (m.endsWith(Wt)) {
          const u = p[a++], f = i.getAttribute(m).split(M), v = /([.?@])?(.*)/.exec(u);
          c.push({ type: 1, index: r, name: v[2], strings: f, ctor: v[1] === "." ? Ne : v[1] === "?" ? ze : v[1] === "@" ? Le : lt }), i.removeAttribute(m);
        } else m.startsWith(M) && (c.push({ type: 6, index: r }), i.removeAttribute(m));
        if (Yt.test(i.tagName)) {
          const m = i.textContent.split(M), u = m.length - 1;
          if (u > 0) {
            i.textContent = rt ? rt.emptyScript : "";
            for (let f = 0; f < u; f++) i.append(m[f], Y()), N.nextNode(), c.push({ type: 2, index: ++r });
            i.append(m[u], Y());
          }
        }
      } else if (i.nodeType === 8) if (i.data === Jt) c.push({ type: 2, index: r });
      else {
        let m = -1;
        for (; (m = i.data.indexOf(M, m + 1)) !== -1; ) c.push({ type: 7, index: r }), m += M.length - 1;
      }
      r++;
    }
  }
  static createElement(t, e) {
    const s = z.createElement("template");
    return s.innerHTML = t, s;
  }
}
function j(o, t, e = o, s) {
  if (t === q) return t;
  let i = s !== void 0 ? e._$Co?.[s] : e._$Cl;
  const r = Z(t) ? void 0 : t._$litDirective$;
  return i?.constructor !== r && (i?._$AO?.(!1), r === void 0 ? i = void 0 : (i = new r(o), i._$AT(o, e, s)), s !== void 0 ? (e._$Co ??= [])[s] = i : e._$Cl = i), i !== void 0 && (t = j(o, i._$AS(o, t.values), i, s)), t;
}
class Ue {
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
    const { el: { content: e }, parts: s } = this._$AD, i = (t?.creationScope ?? z).importNode(e, !0);
    N.currentNode = i;
    let r = N.nextNode(), a = 0, n = 0, c = s[0];
    for (; c !== void 0; ) {
      if (a === c.index) {
        let h;
        c.type === 2 ? h = new Q(r, r.nextSibling, this, t) : c.type === 1 ? h = new c.ctor(r, c.name, c.strings, this, t) : c.type === 6 && (h = new Be(r, this, t)), this._$AV.push(h), c = s[++n];
      }
      a !== c?.index && (r = N.nextNode(), a++);
    }
    return N.currentNode = z, i;
  }
  p(t) {
    let e = 0;
    for (const s of this._$AV) s !== void 0 && (s.strings !== void 0 ? (s._$AI(t, s, e), e += s.strings.length - 2) : s._$AI(t[e])), e++;
  }
}
class Q {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t, e, s, i) {
    this.type = 2, this._$AH = d, this._$AN = void 0, this._$AA = t, this._$AB = e, this._$AM = s, this.options = i, this._$Cv = i?.isConnected ?? !0;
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
    t = j(this, t, e), Z(t) ? t === d || t == null || t === "" ? (this._$AH !== d && this._$AR(), this._$AH = d) : t !== this._$AH && t !== q && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : Pe(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== d && Z(this._$AH) ? this._$AA.nextSibling.data = t : this.T(z.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: e, _$litType$: s } = t, i = typeof s == "number" ? this._$AC(t) : (s.el === void 0 && (s.el = G.createElement(Gt(s.h, s.h[0]), this.options)), s);
    if (this._$AH?._$AD === i) this._$AH.p(e);
    else {
      const r = new Ue(i, this), a = r.u(this.options);
      r.p(e), this.T(a), this._$AH = r;
    }
  }
  _$AC(t) {
    let e = Bt.get(t.strings);
    return e === void 0 && Bt.set(t.strings, e = new G(t)), e;
  }
  k(t) {
    bt(this._$AH) || (this._$AH = [], this._$AR());
    const e = this._$AH;
    let s, i = 0;
    for (const r of t) i === e.length ? e.push(s = new Q(this.O(Y()), this.O(Y()), this, this.options)) : s = e[i], s._$AI(r), i++;
    i < e.length && (this._$AR(s && s._$AB.nextSibling, i), e.length = i);
  }
  _$AR(t = this._$AA.nextSibling, e) {
    for (this._$AP?.(!1, !0, e); t !== this._$AB; ) {
      const s = Pt(t).nextSibling;
      Pt(t).remove(), t = s;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
let lt = class {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t, e, s, i, r) {
    this.type = 1, this._$AH = d, this._$AN = void 0, this.element = t, this.name = e, this._$AM = i, this.options = r, s.length > 2 || s[0] !== "" || s[1] !== "" ? (this._$AH = Array(s.length - 1).fill(new String()), this.strings = s) : this._$AH = d;
  }
  _$AI(t, e = this, s, i) {
    const r = this.strings;
    let a = !1;
    if (r === void 0) t = j(this, t, e, 0), a = !Z(t) || t !== this._$AH && t !== q, a && (this._$AH = t);
    else {
      const n = t;
      let c, h;
      for (t = r[0], c = 0; c < r.length - 1; c++) h = j(this, n[s + c], e, c), h === q && (h = this._$AH[c]), a ||= !Z(h) || h !== this._$AH[c], h === d ? t = d : t !== d && (t += (h ?? "") + r[c + 1]), this._$AH[c] = h;
    }
    a && !i && this.j(t);
  }
  j(t) {
    t === d ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
};
class Ne extends lt {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === d ? void 0 : t;
  }
}
class ze extends lt {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== d);
  }
}
class Le extends lt {
  constructor(t, e, s, i, r) {
    super(t, e, s, i, r), this.type = 5;
  }
  _$AI(t, e = this) {
    if ((t = j(this, t, e, 0) ?? d) === q) return;
    const s = this._$AH, i = t === d && s !== d || t.capture !== s.capture || t.once !== s.once || t.passive !== s.passive, r = t !== d && (s === d || i);
    i && this.element.removeEventListener(this.name, this, s), r && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Be {
  constructor(t, e, s) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = e, this.options = s;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    j(this, t);
  }
}
const He = gt.litHtmlPolyfillSupport;
He?.(G, Q), (gt.litHtmlVersions ??= []).push("3.3.3");
const Re = (o, t, e) => {
  const s = e?.renderBefore ?? t;
  let i = s._$litPart$;
  if (i === void 0) {
    const r = e?.renderBefore ?? null;
    s._$litPart$ = i = new Q(t.insertBefore(Y(), r), r, void 0, e ?? {});
  }
  return i._$AI(o), i;
};
const vt = globalThis;
class R extends B {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t.firstChild, t;
  }
  update(t) {
    const e = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t), this._$Do = Re(e, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return q;
  }
}
R._$litElement$ = !0, R.finalized = !0, vt.litElementHydrateSupport?.({ LitElement: R });
const De = vt.litElementPolyfillSupport;
De?.({ LitElement: R });
(vt.litElementVersions ??= []).push("4.2.2");
const _ = x`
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
`, A = x`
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
`, at = (o) => `var(--predyx-chart-${o % 8 + 1}, var(--_c${o % 8 + 1}))`;
class C extends R {
  constructor() {
    super(...arguments), this.kit = It(), this.ownApi = null, this.offKit = null, this.appliedVars = [], this.unitError = !1, this.ownApiOf = null;
  }
  static {
    this.properties = {
      locale: { type: String },
      baseUrl: { type: String, attribute: "base-url" },
      theme: {
        // Attribute: "light" | "dark" | "auto" | JSON. Property: the same or a theme object.
        converter: { fromAttribute: (t) => qt(t) }
      }
    };
  }
  connectedCallback() {
    super.connectedCallback(), this.kit = It(), this.offKit = de((t) => {
      this.kit = t, this.unitError = !1, this.onKitChanged();
    }), this.refreshUnit();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.offKit?.(), this.offKit = null;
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
    const e = this.theme ?? this.kit.theme, s = ye(e);
    this.getAttribute("data-mode") !== s && this.setAttribute("data-mode", s);
    for (const i of this.appliedVars) this.style.removeProperty(i);
    if (this.appliedVars = [], e && typeof e == "object")
      for (const [i, r] of Object.entries(ve(e)))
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
      return ue(t, this.kit.unit, this.loc, { satsLabel: this.t("common.sats"), ...e });
    } catch {
      return "—";
    }
  }
  price(t) {
    return pt(t, this.loc, this.kit.priceFormat);
  }
  shares(t) {
    return me(t, this.loc);
  }
  date(t, e = !1) {
    return fe(t, this.loc, e);
  }
  relative(t) {
    return ge(t, this.loc);
  }
  statusLabel(t) {
    return this.t(`status.${t}`);
  }
  /** Dispatches `predyx-<name>`; returns false if a listener called preventDefault(). */
  emit(t, e, s = !1) {
    return this.dispatchEvent(new CustomEvent(`predyx-${t}`, { detail: e, bubbles: !0, composed: !0, cancelable: s }));
  }
  errorText(t) {
    if (t instanceof y) {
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
    return l`<div class="state" role="alert">
      <p>${this.errorText(t)}</p>
      ${e ? l`<button class="btn sm" @click=${e}>${this.t("common.retry")}</button>` : d}
    </div>`;
  }
  renderStatus(t) {
    return l`<span class="badge ${t}" part="status"><span class="dot" aria-hidden="true"></span>${this.statusLabel(t)}</span>`;
  }
}
const ot = (o) => o.slice(0, 1).toLocaleUpperCase() + o.slice(1);
async function D(o, t, e) {
  const s = new Array(o.length);
  let i = 0;
  const r = async () => {
    for (; i < o.length; ) {
      const a = i++;
      try {
        s[a] = { status: "fulfilled", value: await e(o[a]) };
      } catch (n) {
        s[a] = { status: "rejected", reason: n };
      }
    }
  };
  return await Promise.all(Array.from({ length: Math.min(t, o.length) }, r)), s;
}
function S(o, t) {
  typeof customElements < "u" && !customElements.get(o) && customElements.define(o, t);
}
class Fe extends C {
  constructor() {
    super(), this.unsubscribe = null, this.subscribedTo = null, this.sparkFor = null, this.seq = 0, this.variant = "default", this.loaded = { state: "idle" }, this.livePrices = null, this.spark = null;
  }
  static {
    this.properties = {
      marketId: { type: String, attribute: "market-id" },
      variant: { type: String, reflect: !0 },
      href: { type: String },
      outcomeHref: { type: String, attribute: "outcome-href" },
      maxOutcomes: { type: Number, attribute: "max-outcomes" },
      market: { attribute: !1 },
      prices: { attribute: !1 },
      loaded: { state: !0 },
      livePrices: { state: !0 },
      spark: { state: !0 }
    };
  }
  static {
    this.styles = [
      _,
      A,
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
        justify-content: space-between;
        gap: var(--p-space);
        font-family: var(--p-font-mono);
        font-size: 0.78em;
        color: var(--p-muted);
      }
      .tag {
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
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
      .yn button {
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
        min-height: 280px;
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
    `
    ];
  }
  connectedCallback() {
    super.connectedCallback(), this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.stopLive();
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
  async load() {
    const t = ++this.seq;
    if (!this.market && this.marketId) {
      this.loaded = { state: "loading" };
      try {
        const s = await this.api.market(this.marketId);
        if (t !== this.seq) return;
        this.loaded = { state: "ready", data: s };
      } catch (s) {
        t === this.seq && (this.loaded = { state: "error", error: s });
        return;
      }
    }
    const e = this.m;
    if (e) {
      if (this.prices) this.livePrices = this.prices;
      else if (e.status !== "resolved")
        try {
          const s = await this.api.prices(e.marketId);
          t === this.seq && (this.livePrices = s);
        } catch {
        }
      this.goLive(e), this.variant === "spark" && this.sparkFor !== e.marketId && this.loadSpark(e, t);
    }
  }
  goLive(t) {
    t.status !== "open" || this.subscribedTo === t.marketId || (this.stopLive(), this.subscribedTo = t.marketId, this.unsubscribe = this.kit.feed.subscribe(t.marketId, (e) => this.livePrices = e));
  }
  stopLive() {
    this.unsubscribe?.(), this.unsubscribe = null, this.subscribedTo = null;
  }
  async loadSpark(t, e) {
    this.sparkFor = t.marketId;
    try {
      const s = await this.api.chart(t.marketId, "1d"), i = t.outcomes[0]?.outcomeId, r = s.points.filter((a) => a.outcomeId === i).sort((a, n) => a.time - n.time).map((a) => a.close ?? a.price);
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
    this.emit("outcome-select", { marketId: e.marketId, outcomeId: s }, !0) || t.preventDefault();
  }
  render() {
    if (!this.market) {
      if (this.loaded.state === "idle" || this.loaded.state === "loading")
        return l`<div class="skeleton sk" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
      if (this.loaded.state === "error") return l`<div class="card c" part="card">${this.renderError(this.loaded.error, () => {
        this.load();
      })}</div>`;
    }
    const t = this.m;
    if (!t) return l`<div class="card c state" part="card"><p>${this.t("market.select")}</p></div>`;
    switch (this.variant) {
      case "quick":
        return this.renderQuick(t, !1);
      case "spark":
        return this.renderQuick(t, !0);
      case "featured":
        return this.renderFeatured(t);
      default:
        return this.renderDefault(t);
    }
  }
  renderTitle(t) {
    const e = this.marketUrl(t);
    return e ? l`<a class="title" part="title" href=${e} @click=${(s) => this.selectMarket(s, t)}>${t.title}</a>` : l`<button type="button" class="title" part="title" @click=${(s) => this.selectMarket(s, t)}>${t.title}</button>`;
  }
  renderMeta(t) {
    return l`<div class="meta"><span class="tag">${t.categories[0] ? ot(t.categories[0]) : this.t(t.type === "binary" ? "common.yes" : "market.outcomes")}</span>${t.status !== "open" ? this.renderStatus(t.status) : l`<span>${this.t("card.volume", { amount: this.money(t.volumeSats, { compact: !0 }) })}</span>`}</div>`;
  }
  /** Outcomes ranked for display: binary in order, multiple by price. */
  ranked(t) {
    const e = t.outcomes.map((s, i) => ({ o: s, i, price: this.priceOf(s.outcomeId) }));
    return t.type === "multiple" ? [...e].sort((s, i) => (i.price ?? -1) - (s.price ?? -1)) : e;
  }
  renderBars(t, e) {
    const s = this.ranked(t), i = s.slice(0, e);
    return l`<div class="bars" part="outcomes">
      ${i.map(({ o: r, i: a, price: n }) => {
      const c = /^other$/i.test(r.title), h = c ? "var(--p-muted)" : t.type === "binary" ? at(a) : at(0), p = t.status === "resolved" && t.winningOutcomeId === r.outcomeId;
      return l`<div class="bar-row ${c ? "other" : ""}">
          <span class="n ${p ? "win" : ""}" title=${r.title}>${p ? "✓ " : ""}${r.title}</span>
          <span class="track" aria-hidden="true"><span style="width:${Math.round((n ?? 0) * 100)}%;background:${h}"></span></span>
          <span class="p num">${this.price(n)}</span>
        </div>`;
    })}
      ${s.length > i.length ? l`<span class="muted small">${this.t("markets.more", { n: s.length - i.length })}</span>` : d}
    </div>`;
  }
  renderDefault(t) {
    const e = t.endTime && new Date(t.endTime).getTime() < Date.now();
    return l`<article class="card c" part="card">
      ${this.renderMeta(t)} ${this.renderTitle(t)} ${this.renderBars(t, this.maxOutcomes ?? 3)}
      <div class="foot">
        <span>${this.t("markets.traders", { n: t.traderCount })}</span>
        ${t.endTime ? l`<span>${this.t(e ? "markets.ended" : "markets.ends", { when: this.relative(t.endTime) })}</span>` : d}
      </div>
    </article>`;
  }
  renderQuick(t, e) {
    const [s, i] = t.outcomes, r = t.status === "open", a = (c, h) => {
      const p = l`${c.title} <span class="num">${this.price(this.priceOf(c.outcomeId))}</span>`, m = this.outcomeUrl(t, c.outcomeId);
      return r ? m ? l`<a class=${h} part="outcome" href=${m} @click=${(u) => this.selectOutcome(u, t, c.outcomeId)}>${p}</a>` : l`<button type="button" class=${h} part="outcome" @click=${(u) => this.selectOutcome(u, t, c.outcomeId)}>${p}</button>` : l`<span class=${h} aria-disabled="true">${p}</span>`;
    }, n = t.type === "binary" && s && i ? l`<div class="yn">${a(s, "y")}${a(i, "n")}</div>` : this.renderBars(t, this.maxOutcomes ?? 3);
    return l`<article class="card c" part="card">
      ${this.renderMeta(t)} ${this.renderTitle(t)} ${e && t.type === "binary" ? this.renderSpark() : d} ${n}
    </article>`;
  }
  renderSpark() {
    const t = this.spark;
    if (!t || t.length < 2) return l`<svg class="spark" viewBox="0 0 100 30" aria-hidden="true"></svg>`;
    const e = Math.min(...t), i = Math.max(...t) - e || 0.01, r = t.map((n, c) => `${(c / (t.length - 1) * 100).toFixed(1)},${(28 - (n - e) / i * 26).toFixed(1)}`).join(" "), a = t.at(-1) >= t[0];
    return l`<svg class="spark" part="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      ${H`<polyline points=${r} fill="none" stroke=${a ? "var(--p-positive)" : "var(--p-negative)"} stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline>`}
    </svg>`;
  }
  renderFeatured(t) {
    const e = this.marketUrl(t), s = [t.categories[0] ? ot(t.categories[0]) : null, this.t("card.volume", { amount: this.money(t.volumeSats, { compact: !0 }) }), t.endTime ? this.t("markets.ends", { when: this.date(t.endTime) }) : null].filter(Boolean).join(" · ");
    return l`<article class="card c" part="card">
      <div class="hero-meta"><span class="flag">${this.t("card.featured")}</span><span>${s}</span>${t.status !== "open" ? this.renderStatus(t.status) : d}</div>
      ${this.renderTitle(t)} ${this.renderBars(t, this.maxOutcomes ?? 4)}
      <div class="actions">
        ${e ? l`<a class="btn primary" part="trade" href=${e} @click=${(i) => this.selectMarket(i, t)}>${this.t("card.trade")}</a>` : l`<button type="button" class="btn primary" part="trade" @click=${(i) => this.selectMarket(i, t)}>${this.t("card.trade")}</button>`}
        <slot name="actions"></slot>
      </div>
    </article>`;
  }
}
S("predyx-market-card", Fe);
class qe extends C {
  constructor() {
    super(), this.seq = 0, this.status = "open", this.sort = "volume", this.limit = 50, this.noSearch = !1, this.noFilters = !1, this.noHeader = !1, this.layout = "grid", this.card = "default", this.query = "", this.category = null, this.list = { state: "idle" }, this.prices = /* @__PURE__ */ new Map(), this.moreLoading = !1;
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
      list: { state: !0 },
      prices: { state: !0 },
      moreLoading: { state: !0 }
    };
  }
  static {
    this.styles = [
      _,
      A,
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
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: var(--p-space);
        align-items: center;
        justify-content: space-between;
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
      .see-all {
        font-size: 0.88em;
        color: var(--p-muted);
        text-decoration: none;
        white-space: nowrap;
      }
      .see-all:hover {
        color: var(--p-text);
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
      li {
        min-width: 0;
      }
      ul.single {
        grid-template-columns: 1fr !important;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: calc(var(--p-space) * 1.5);
        grid-template-columns: 1fr;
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
      .m {
        display: grid;
        gap: var(--p-space);
        height: 100%;
        width: 100%;
        text-align: left;
        cursor: pointer;
        color: inherit;
        text-decoration: none;
        font: inherit;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .m {
        position: relative;
      }
      .m-link {
        all: unset;
        cursor: pointer;
        font-weight: 650;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }
      .m-link::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--p-radius);
      }
      .m-link:focus-visible::after {
        outline: 2px solid var(--p-focus);
        outline-offset: 2px;
      }
      .m:hover {
        border-color: var(--p-primary);
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.06);
      }
      .m-head {
        display: flex;
        gap: var(--p-space);
        align-items: start;
      }
      .m-head > div {
        flex: 1;
        min-width: 0;
      }
      .m-img {
        width: 44px;
        height: 44px;
        border-radius: var(--p-radius-sm);
        object-fit: cover;
        background: var(--p-surface-alt);
      }
      .m-title {
        font-weight: 650;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }
      .oc {
        display: grid;
        gap: 6px;
      }
      .oc-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: var(--p-space);
        align-items: center;
        font-size: 0.92em;
      }
      .oc-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .bar {
        grid-column: 1 / -1;
        height: 4px;
        border-radius: 2px;
        background: var(--p-surface-alt);
        overflow: hidden;
      }
      .bar span {
        display: block;
        height: 100%;
        border-radius: 2px;
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        font-size: 0.82em;
        color: var(--p-muted);
        margin-top: auto;
      }
      .sk {
        height: 150px;
      }
      .more {
        display: flex;
        justify-content: center;
        margin-top: calc(var(--p-space) * 2);
      }
      .win {
        font-weight: 700;
        color: var(--p-positive);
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
  // willUpdate, not updated: state set here is part of this render, not a second update.
  willUpdate(t) {
    super.willUpdate(t), t.has("status") && t.get("status") !== void 0 && this.load();
  }
  /** Reloads the list from the first page. */
  async load() {
    const t = ++this.seq;
    this.list = { state: "loading" };
    try {
      const e = await this.api.markets({ status: this.status, limit: this.limit });
      if (t !== this.seq) return;
      this.list = { state: "ready", data: { markets: e.markets ?? [], nextCursor: e.nextCursor ?? null } }, this.loadPrices(e.markets ?? [], t);
    } catch (e) {
      t === this.seq && (this.list = { state: "error", error: e });
    }
  }
  async loadMore() {
    if (this.list.state !== "ready" || !this.list.data.nextCursor) return;
    const t = this.seq;
    this.moreLoading = !0;
    try {
      const e = await this.api.markets({ status: this.status, limit: this.limit, cursor: this.list.data.nextCursor });
      if (t !== this.seq || this.list.state !== "ready") return;
      this.list = { state: "ready", data: { markets: [...this.list.data.markets, ...e.markets ?? []], nextCursor: e.nextCursor ?? null } }, this.loadPrices(e.markets ?? [], t);
    } catch (e) {
      this.emit("error", { source: "markets", error: e });
    } finally {
      this.moreLoading = !1;
    }
  }
  /** The list answer has no prices; read them per market, a few at a time. */
  async loadPrices(t, e) {
    await D(t.filter((s) => s.status !== "resolved"), 4, async (s) => {
      const i = await this.api.prices(s.marketId);
      e === this.seq && (this.prices = new Map(this.prices).set(s.marketId, i));
    });
  }
  visible(t) {
    const e = this.query.trim().toLocaleLowerCase(this.loc), s = t.filter(
      (r) => (
        // The status filter is also applied here, in case a backend ignores it.
        (this.status === "all" || this.status === "resolved" == (r.status === "resolved")) && (!this.category || r.categories.includes(this.category)) && (!this.type || r.type === this.type) && (!e || r.title.toLocaleLowerCase(this.loc).includes(e) || r.outcomes.some((a) => a.title.toLocaleLowerCase(this.loc).includes(e)))
      )
    ), i = (r) => r.endTime ? new Date(r.endTime).getTime() : 1 / 0;
    return this.sort === "volume" ? s.sort((r, a) => BigInt(a.volumeSats || "0") > BigInt(r.volumeSats || "0") ? 1 : BigInt(a.volumeSats || "0") < BigInt(r.volumeSats || "0") ? -1 : 0) : this.sort === "ending" ? s.sort((r, a) => i(r) - i(a)) : s.sort((r, a) => new Date(a.createdAt).getTime() - new Date(r.createdAt).getTime()), this.max ? s.slice(0, this.max) : s;
  }
  render() {
    const t = this.list.state === "ready" ? this.list.data : null, e = t ? [...new Set(t.markets.flatMap((i) => i.categories))].sort() : [], s = t ? this.visible(t.markets) : [];
    return l`
      <section part="root" aria-labelledby="h" aria-busy=${this.list.state === "loading" ? "true" : "false"}>
        ${this.noHeader ? d : l`<header>
          <div class="title">
            <slot name="logo"></slot>
            <h2 id="h">${this.heading ?? this.t("markets.title")}</h2>
            ${t && !this.moreHref ? l`<span class="muted small" aria-live="polite">${this.t("markets.count", { n: s.length })}</span>` : d}
            <slot name="actions"></slot>
            ${this.moreHref ? l`<a class="see-all" part="see-all" href=${this.moreHref}>${this.t("markets.seeAll")} →</a>` : d}
          </div>
          ${this.noSearch && this.noFilters ? d : l`<div class="controls">
                ${this.noSearch ? l`<span></span>` : l`<div class="search">
                      <label class="sr-only" for="q">${this.t("markets.search")}</label>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
                      <input id="q" class="input" type="search" part="search" placeholder=${this.t("markets.searchPlaceholder")} .value=${this.query} @input=${(i) => this.query = i.target.value} />
                    </div>`}
                ${this.noFilters ? d : l`<div class="field">
                      <label class="sr-only" for="sort">${this.t("markets.sort")}</label>
                      <select id="sort" class="input" .value=${this.sort} @change=${(i) => this.sort = i.target.value}>
                        ${["volume", "ending", "newest"].map((i) => l`<option value=${i} ?selected=${this.sort === i}>${this.t(`markets.sort.${i}`)}</option>`)}
                      </select>
                    </div>`}
              </div>`}
          ${this.noFilters ? d : l`<div class="filters">
                <div class="tabs" role="group" aria-label=${this.t("markets.status")}>
                  ${["open", "resolved", "all"].map(
      (i) => l`<button type="button" aria-pressed=${this.status === i ? "true" : "false"} @click=${() => this.status = i}>${this.t(`markets.filter.${i}`)}</button>`
    )}
                </div>
                ${e.length > 1 ? l`<div class="chips" role="group" aria-label=${this.t("markets.categories")}>
                      <button type="button" class="chip" aria-pressed=${this.category === null ? "true" : "false"} @click=${() => this.category = null}>${this.t("markets.allCategories")}</button>
                      ${e.map((i) => l`<button type="button" class="chip" aria-pressed=${this.category === i ? "true" : "false"} @click=${() => this.category = this.category === i ? null : i}>${ot(i)}</button>`)}
                    </div>` : d}
              </div>`}
        </header>`}
        ${this.renderBody(t, s)}
      </section>
    `;
  }
  renderBody(t, e) {
    const s = this.card === "featured" || this.max === 1;
    if (this.list.state === "loading" || this.list.state === "idle") {
      const i = Math.min(this.max ?? 6, 6);
      return l`<ul aria-hidden="true" class=${s ? "single" : ""}>${Array.from({ length: i }, () => l`<li><div class="skeleton sk"></div></li>`)}</ul><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    }
    return this.list.state === "error" ? this.renderError(this.list.error, () => {
      this.load();
    }) : !t || t.markets.length === 0 ? l`<div class="state" part="empty"><p>${this.t("markets.empty")}</p></div>` : e.length === 0 ? l`<div class="state" part="empty"><p>${this.t("markets.noMatch")}</p></div>` : l`
      <ul part="list" class=${s ? "single" : ""}>
        ${e.map(
      (i) => l`<li>
            <predyx-market-card
              part="market"
              exportparts="card: market-card, title: market-title"
              .market=${i}
              .prices=${this.prices.get(i.marketId)}
              .variant=${this.card}
              .href=${this.href}
              .baseUrl=${this.baseUrl}
              .locale=${this.locale}
              .theme=${this.theme}
            ></predyx-market-card>
          </li>`
    )}
      </ul>
      ${t.nextCursor && !this.query && !this.category && !this.max ? l`<div class="more"><button class="btn" ?disabled=${this.moreLoading} @click=${() => {
      this.loadMore();
    }}>${this.moreLoading ? this.t("common.loading") : this.t("common.loadMore")}</button></div>` : d}
    `;
  }
}
S("predyx-markets", qe);
const W = 220, I = { top: 12, right: 44, bottom: 24, left: 8 };
class je extends R {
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
      height: ${W}px;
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
    if (!t.length) return l`<div class="empty" role="img" aria-label=${this.emptyText}>${this.emptyText}</div>`;
    const e = Math.max(240, this.width), s = this.times(), i = s[0], r = s.at(-1);
    let a = 1, n = 0;
    for (const b of t) for (const k of b.points)
      a = Math.min(a, k.p), n = Math.max(n, k.p);
    a = Math.max(0, Math.floor((a - 0.05) * 20) / 20), n = Math.min(1, Math.ceil((n + 0.05) * 20) / 20), n - a < 0.1 && (n = Math.min(1, a + 0.1), a = Math.max(0, n - 0.1));
    const c = e - I.left - I.right, h = W - I.top - I.bottom, p = (b) => I.left + (r === i ? c : (b - i) / (r - i) * c), m = (b) => I.top + (1 - (b - a) / (n - a)) * h, u = [0, 0.25, 0.5, 0.75, 1].map((b) => a + (n - a) * b), f = r - i, v = new Intl.DateTimeFormat(this.locale, f < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : f < 400 * 86400 ? { month: "short", day: "numeric" } : { year: "numeric", month: "short" }), g = f > 0 ? [0, 1 / 3, 2 / 3, 1].map((b) => i + f * b) : [i], $ = this.cursor, w = $ !== null ? s[Math.max(0, Math.min(s.length - 1, $))] : void 0, K = (b) => {
      let k = "";
      return b.points.forEach((yt, Qt) => {
        const $t = p(yt.t).toFixed(1), kt = m(yt.p).toFixed(1);
        Qt === 0 ? k += `M${$t},${kt}` : k += `H${$t}V${kt}`;
      }), b.points.at(-1).t < r && (k += `H${p(r).toFixed(1)}`), k;
    };
    return l`
      <svg
        viewBox="0 0 ${e} ${W}"
        role="img"
        tabindex="0"
        aria-label=${this.label}
        @pointermove=${(b) => this.onPointer(b, e, s, p)}
        @pointerleave=${() => this.cursor = null}
        @keydown=${(b) => this.onKey(b, s.length)}
        @blur=${() => this.cursor = null}
      >
        ${u.map(
      (b) => H`<line class="grid" x1=${I.left} x2=${e - I.right} y1=${m(b)} y2=${m(b)}></line>
            <text class="axis" x=${e - I.right + 6} y=${m(b) + 4}>${pt(b, this.locale, this.priceFormat)}</text>`
    )}
        ${g.map((b, k) => H`<text class="axis" x=${p(b)} y=${W - 6} text-anchor=${k === 0 ? "start" : k === g.length - 1 ? "end" : "middle"}>${v.format(new Date(b * 1e3))}</text>`)}
        ${t.map((b) => H`<path d=${K(b)} fill="none" stroke=${b.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></path>`)}
        ${w !== void 0 ? H`<line class="cross" x1=${p(w)} x2=${p(w)} y1=${I.top} y2=${W - I.bottom}></line>
            ${t.map((b) => {
      const k = this.valueAt(b, w);
      return k === null ? d : H`<circle cx=${p(w)} cy=${m(k)} r="4" fill=${b.color} stroke="var(--p-surface, #fff)" stroke-width="2"></circle>`;
    })}` : d}
      </svg>
      ${w !== void 0 ? l`<div class="tip" style="left:${Math.min(Math.max(p(w) / e, 0.15), 0.85) * 100}%" aria-live="polite">
            <div>${new Intl.DateTimeFormat(this.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(w * 1e3))}</div>
            ${t.map((b) => l`<div><span class="sw" style="background:${b.color}"></span>${b.label} <b>${pt(this.valueAt(b, w), this.locale, this.priceFormat)}</b></div>`)}
          </div>` : d}
    `;
  }
  onPointer(t, e, s, i) {
    const a = t.currentTarget.getBoundingClientRect(), n = (t.clientX - a.left) / a.width * e;
    let c = 0, h = 1 / 0;
    s.forEach((p, m) => {
      const u = Math.abs(i(p) - n);
      u < h && (h = u, c = m);
    }), this.cursor = c;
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
S("predyx-chart", je);
class Ke extends C {
  constructor() {
    super(), this.pending = null, this.unsubscribe = null, this.refreshTimer = null, this.onExternalChange = () => this.scheduleAccountRefresh(300), this.side = "buy", this.kind = "market", this.loaded = { state: "idle" }, this.me = { state: "idle" }, this.held = /* @__PURE__ */ new Map(), this.amount = "", this.sharesIn = "", this.limitIn = "", this.stopIn = "", this.tif = "gtc", this.expiresIn = "", this.postOnly = !1, this.slippageIn = "2", this.touched = /* @__PURE__ */ new Set(), this.submitting = !1, this.result = null, this.ownPrices = null;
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
      ownPrices: { state: !0 }
    };
  }
  static {
    this.styles = [
      _,
      A,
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
    super.disconnectedCallback(), document.removeEventListener("predyx-order-cancelled", this.onExternalChange), document.removeEventListener("predyx-order-placed", this.onExternalChange), this.unsubscribe?.(), this.unsubscribe = null, this.refreshTimer && clearTimeout(this.refreshTimer);
  }
  onKitChanged() {
    super.onKitChanged(), !this.market && this.marketId && this.loadMarket(), this.loadAccount();
  }
  // willUpdate, not updated: state set here is part of this render, not a second update.
  willUpdate(t) {
    super.willUpdate(t), t.has("marketId") && t.get("marketId") !== void 0 && !this.market && this.loadMarket(), (t.has("market") || t.has("marketId")) && (this.result = null, this.ensureOutcome()), t.has("livePrices") && this.livePrices && (this.unsubscribe?.(), this.unsubscribe = null);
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
        this.loaded = { state: "ready", data: e }, this.ensureOutcome(), this.ownPrices = await this.api.prices(t).catch(() => null), this.unsubscribe?.(), this.livePrices || (this.unsubscribe = this.kit.feed.subscribe(t, (s) => this.ownPrices = s));
      } catch (e) {
        t === this.marketId && (this.loaded = { state: "error", error: e });
      }
    }
  }
  /** Balance and held shares. A 401 means "not signed in", not an error. */
  async loadAccount() {
    this.me.state !== "ready" && (this.me = { state: "loading" });
    try {
      const [t, e] = await Promise.all([this.api.me(), this.api.positions({ status: "open", limit: 100 }).catch(() => ({ positions: [] }))]), s = /* @__PURE__ */ new Map();
      for (const i of e.positions ?? []) i.outcomeId && s.set(`${i.marketId}|${i.outcomeId}`, (s.get(`${i.marketId}|${i.outcomeId}`) ?? 0) + Number(i.shares || 0));
      this.held = s, this.me = { state: "ready", data: t };
    } catch (t) {
      t instanceof y && t.isAuth ? this.me = { state: "ready", data: null } : this.me = { state: "error", error: t };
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
  parseShares() {
    const t = this.sharesIn.trim().replace(",", ".");
    if (!/^\d+(\.\d{1,4})?$/.test(t)) return null;
    const e = Number(t);
    return e > 0 ? e : null;
  }
  /** Field errors, computed from the current input. */
  errors() {
    const t = {}, e = this.kit.unit, s = this.available(), i = this.heldShares();
    if (this.kind === "market" && this.side === "buy") {
      const n = e.toSatsSync(this.amount.replace(",", "."));
      n === null || n <= 0n ? t.amount = this.t("trade.v.amount") : n < this.kit.minTradeSats ? t.amount = this.t("trade.v.amountMin", { min: this.money(this.kit.minTradeSats) }) : s !== null && n > s && (t.amount = this.t("trade.v.balance"));
    } else {
      const n = this.parseShares();
      n === null ? t.shares = this.t("trade.v.shares") : this.side === "sell" && this.me.state === "ready" && this.me.data && n > i && (t.shares = this.t("trade.v.sharesHeld", { n: this.shares(i) }));
    }
    const r = L(this.limitIn), a = L(this.stopIn);
    if ((this.kind === "limit" || this.kind === "stopLimit") && r === null && (t.limit = this.t("trade.v.price")), (this.kind === "stopLimit" || this.kind === "stopMarket") && a === null && (t.stop = this.t("trade.v.price")), this.kind === "stopLimit" && r !== null && a !== null && (this.side === "buy" && r < a && (t.limit = this.t("trade.v.stopLimit")), this.side === "sell" && r > a && (t.limit = this.t("trade.v.stopLimitSell"))), this.kind !== "market" && this.kind !== "stopMarket" && this.side === "buy" && !t.shares && !t.limit && s !== null && T.sharesValueSats(this.parseShares() ?? 0, r ?? 0) > s && (t.shares = this.t("trade.v.balance")), this.kind !== "market" && this.tif === "gtd") {
      const n = new Date(this.expiresIn).getTime();
      (!this.expiresIn || Number.isNaN(n) || n <= Date.now()) && (t.expires = this.t("trade.v.expires"));
    }
    return t;
  }
  estimates() {
    const t = this.currentPrice(), e = this.kit.unit, s = [[this.t("trade.price"), this.price(t)]];
    if (this.kind === "market" && this.side === "buy") {
      const h = e.toSatsSync(this.amount.replace(",", ".")) ?? 0n, p = t && t > 0 ? Number(h) / (t * Number(Rt)) : 0;
      return s.push([this.t("trade.estShares"), this.shares(p)]), s.push([this.t("trade.payout"), this.money(T.sharesValueSats(p, 1))]), s;
    }
    const i = this.parseShares() ?? 0, r = L(this.limitIn), a = L(this.stopIn), n = this.kind === "market" ? t : this.kind === "stopMarket" ? a : r, c = T.sharesValueSats(i, n ?? 0);
    return s.push([this.side === "buy" ? this.t("trade.estCost") : this.t("trade.estProceeds"), n ? this.money(c) : "—"]), this.side === "buy" && s.push([this.t("trade.payout"), this.money(T.sharesValueSats(i, 1))]), s;
  }
  // ------------------------------------------------------------------ submit
  async submit(t) {
    t.preventDefault();
    const e = this.m, s = this.selection();
    if (!e || !s || !this.outcomeId || this.submitting) return;
    this.touched = /* @__PURE__ */ new Set(["amount", "shares", "limit", "stop", "expires"]);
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
        a = this.side === "buy" ? { ...r, side: "buy", amountSats: await this.kit.unit.toSats(this.amount.replace(",", ".")), maxSlippageBps: m } : { ...r, side: "sell", shares: this.parseShares(), maxSlippageBps: m };
      } else {
        const m = { ...r, type: this.kind === "limit" ? "limit" : "stop", shares: this.parseShares() };
        (this.kind === "limit" || this.kind === "stopLimit") && (m.price = L(this.limitIn)), this.kind !== "limit" && (m.stopPrice = L(this.stopIn), m.stopType = this.kind === "stopMarket" ? "market" : "limit"), m.timeInForce = this.tif, this.tif === "gtd" && (m.expiresAt = new Date(this.expiresIn).toISOString()), this.kind === "limit" && this.postOnly && (m.postOnly = !0), a = m;
      }
      const n = JSON.stringify(a);
      (!this.pending || this.pending.fingerprint !== n) && (this.pending = { key: tt(), fingerprint: n });
      const c = this.pending.key, h = this.kind === "market" ? await this.api.trade(a, c) : await this.api.order(a, c);
      this.pending = null;
      const p = String(h.order?.status ?? "").toLowerCase();
      if (p === "rejected" || h.accepted === !1) {
        const m = h.order?.rejection?.message ?? h.order?.rejection?.code ?? p;
        this.result = { ok: !1, text: this.t("trade.rejected", { reason: m }) }, this.emit("order-error", { error: h, code: h.order?.rejection?.code ?? "rejected" });
      } else
        this.result = { ok: !0, text: p === "filled" || p === "open" ? this.t("trade.accepted") : this.t("trade.acceptedPending") }, this.amount = "", this.sharesIn = "", this.touched = /* @__PURE__ */ new Set(), this.emit("order-placed", { marketId: e.marketId, outcomeId: this.outcomeId, kind: this.kind, side: this.side, request: a, result: h });
      this.scheduleAccountRefresh(800);
    } catch (n) {
      n instanceof y && !n.isRetryable && (this.pending = null), n instanceof y && n.isAuth && (this.me = { state: "ready", data: null }, this.emit("auth-required", {}));
      const c = n instanceof y && n.status === 404 && n.code === "not_found" ? this.t("error.tradingOff") : this.errorText(n);
      this.result = { ok: !1, text: c }, this.emit("order-error", { error: n, code: n instanceof y ? n.code : "error" });
    } finally {
      this.submitting = !1;
    }
  }
  // ------------------------------------------------------------------ render
  render() {
    const t = this.m;
    if (!t)
      return this.loaded.state === "error" ? l`<div class="card">${this.renderError(this.loaded.error, () => {
        this.loadMarket();
      })}</div>` : this.marketId ? l`<div class="card" aria-busy="true"><div class="skeleton" style="height:320px"></div><span class="sr-only" role="status">${this.t("common.loading")}</span></div>` : l`<div class="card state">${this.t("market.select")}</div>`;
    const e = this.selection(), s = this.me.state === "ready" && this.me.data === null, i = this.me.state === "ready" && this.me.data?.status === "FROZEN", r = t.status !== "open", a = r || !!e?.frozen || s || i, n = this.errors(), c = (u) => this.touched.has(u) ? n[u] : void 0, h = this.available(), p = this.heldShares(), m = this.side === "buy" ? "trade.submit.buy" : "trade.submit.sell";
    return l`<section class="card" part="root" aria-labelledby="tt">
      <form @submit=${(u) => {
      this.submit(u);
    }} novalidate>
        <div class="row between">
          <h3 id="tt">${this.t("trade.title")}</h3>
          ${h !== null ? l`<span class="small muted">${this.t("trade.available")}: <span class="num">${this.money(h)}</span></span>` : d}
        </div>

        ${this.renderOutcomePicker(t, e)}

        <div class="tabs side-tabs" role="group" aria-label="${this.t("trade.buy")} / ${this.t("trade.sell")}">
          ${["buy", "sell"].map(
      (u) => l`<button type="button" class=${u} aria-pressed=${this.side === u ? "true" : "false"} @click=${() => this.set({ side: u })}>${this.t(u === "buy" ? "trade.buy" : "trade.sell")}</button>`
    )}
        </div>

        <div class="field">
          <label for="kind">${this.t("trade.orderType")}</label>
          <select id="kind" class="input" .value=${this.kind} @change=${(u) => this.set({ kind: u.target.value })}>
            ${["market", "limit", "stopLimit", "stopMarket"].map((u) => l`<option value=${u} ?selected=${this.kind === u}>${this.t(`trade.type.${u}`)}</option>`)}
          </select>
        </div>

        ${this.kind === "market" && this.side === "buy" ? this.numberField("amount", this.t("trade.amount", { unit: this.kit.unit.isSats ? this.t("common.sats") : this.kit.unit.symbol ?? this.kit.unit.code }), this.amount, (u) => this.set({ amount: u }), c("amount"), h !== null && h > 0n ? () => this.set({ amount: this.kit.unit.fromSats(h) }) : null, this.kit.unit.decimals > 0 ? "decimal" : "numeric") : this.numberField("shares", this.t("trade.shares"), this.sharesIn, (u) => this.set({ sharesIn: u }), c("shares"), this.side === "sell" && p > 0 ? () => this.set({ sharesIn: String(p) }) : null, "decimal", p > 0 ? this.t("trade.youHold", { n: this.shares(p) }) : void 0)}

        ${this.kind === "stopLimit" || this.kind === "stopMarket" || this.kind === "limit" ? l`<div class=${this.kind === "stopLimit" ? "two" : ""}>
              ${this.kind !== "limit" ? this.numberField("stop", this.t("trade.stopPrice"), this.stopIn, (u) => this.set({ stopIn: u }), c("stop"), null, "decimal", this.t(this.side === "buy" ? "trade.stopHint.buy" : "trade.stopHint.sell")) : d}
              ${this.kind !== "stopMarket" ? this.numberField("limit", this.t("trade.limitPrice"), this.limitIn, (u) => this.set({ limitIn: u }), c("limit"), null, "decimal") : d}
            </div>` : d}

        ${this.renderAdvanced(c("expires"))}

        <dl aria-live="polite">${this.estimates().map(([u, f]) => l`<dt>${u}</dt><dd>${f}</dd>`)}</dl>

        ${s ? l`<p class="notice" role="note">${this.t("trade.signIn")}</p>` : d}
        ${r ? l`<p class="notice">${this.t("trade.closed")}</p>` : d}
        ${!r && e?.frozen ? l`<p class="notice">${this.t("trade.frozenOutcome")}</p>` : d}
        ${i ? l`<p class="notice error">${this.t("trade.frozenUser")}</p>` : d}

        <button class="btn primary block sub ${this.side}" part="submit" type="submit" ?disabled=${a || this.submitting} aria-describedby="res">
          ${this.submitting ? this.t("trade.submitting") : this.t(m, { outcome: e?.title ?? "" })}
        </button>
        <div id="res" role="status" aria-live="polite">${this.result ? l`<p class="notice ${this.result.ok ? "ok" : "error"}">${this.result.text}</p>` : d}</div>
      </form>
    </section>`;
  }
  renderOutcomePicker(t, e) {
    const s = (n) => {
      this.set({ outcomeId: n }), this.emit("outcome-change", { outcomeId: n });
    }, i = e?.candidateId, r = t.outcomes.length <= 3 ? l`<div class="tabs oc-tabs" role="group" aria-label=${this.t("trade.outcome")}>
            ${t.outcomes.map((n) => l`<button type="button" aria-pressed=${i === n.outcomeId ? "true" : "false"} @click=${() => s(n.outcomeId)}>${n.title}</button>`)}
          </div>` : l`<div class="field">
            <label for="oc">${this.t("trade.outcome")}</label>
            <select id="oc" class="input" @change=${(n) => s(n.target.value)}>
              ${t.outcomes.map((n) => l`<option value=${n.outcomeId} ?selected=${i === n.outcomeId}>${n.title}</option>`)}
            </select>
          </div>`, a = t.outcomes.find((n) => n.outcomeId === i);
    return l`${r}
      ${e?.hasNo && a?.noOutcomeId ? l`<div class="tabs" role="group" aria-label=${a.title}>
            <button type="button" aria-pressed=${e.isNo ? "false" : "true"} @click=${() => s(a.outcomeId)}>${this.t("common.yes")}</button>
            <button type="button" aria-pressed=${e.isNo ? "true" : "false"} @click=${() => s(a.noOutcomeId)}>${this.t("common.no")}</button>
          </div>` : d}`;
  }
  renderAdvanced(t) {
    const e = this.kind === "market";
    return l`<details ?open=${!!t}>
      <summary>${this.t("trade.advanced")}</summary>
      <div class="adv">
        ${e ? this.numberField("slippage", this.t("trade.slippage"), this.slippageIn, (s) => this.slippageIn = s, void 0, null, "decimal") : l`<div class="field">
                <label for="tif">${this.t("trade.tif")}</label>
                <select id="tif" class="input" @change=${(s) => this.set({ tif: s.target.value })}>
                  ${["gtc", "ioc", "fok", "gtd"].map((s) => l`<option value=${s} ?selected=${this.tif === s}>${this.t(`trade.tif.${s}`)}</option>`)}
                </select>
              </div>
              ${this.tif === "gtd" ? l`<div class="field">
                    <label for="exp">${this.t("trade.expiresAt")}</label>
                    <input id="exp" class="input" type="datetime-local" .value=${this.expiresIn} aria-invalid=${t ? "true" : "false"} aria-describedby="exp-e"
                      @change=${(s) => this.set({ expiresIn: s.target.value }, "expires")} />
                    ${t ? l`<span id="exp-e" class="err">${t}</span>` : d}
                  </div>` : d}
              ${this.kind === "limit" ? l`<label class="check"><input type="checkbox" .checked=${this.postOnly} @change=${(s) => this.postOnly = s.target.checked} />${this.t("trade.postOnly")}</label>` : d}`}
      </div>
    </details>`;
  }
  numberField(t, e, s, i, r, a, n, c) {
    const h = [r ? `${t}-e` : "", c ? `${t}-h` : ""].filter(Boolean).join(" ");
    return l`<div class="field">
      <label for=${t}>${e}</label>
      <div class=${a ? "input-wrap" : ""}>
        <input
          id=${t}
          class="input num"
          type="text"
          inputmode=${n}
          autocomplete="off"
          .value=${s}
          aria-invalid=${r ? "true" : "false"}
          aria-describedby=${h || d}
          @input=${(p) => i(p.target.value)}
          @blur=${() => {
      s && (this.touched = new Set(this.touched).add(t));
    }}
        />
        ${a ? l`<button type="button" class="btn sm" @click=${a}>${this.t("trade.max")}</button>` : d}
      </div>
      ${c ? l`<span id="${t}-h" class="hint">${c}</span>` : d}
      ${r ? l`<span id="${t}-e" class="err">${r}</span>` : d}
    </div>`;
  }
  /** Sets form state; clears the last result so it never describes a different order. */
  set(t, e) {
    Object.assign(this, t), e && (this.touched = new Set(this.touched).add(e)), ("side" in t || "kind" in t || "outcomeId" in t) && (this.touched = /* @__PURE__ */ new Set()), this.result = null;
  }
}
S("predyx-trade", Ke);
const Ve = ["15m", "1d", "1w", "1m", "all"];
class We extends C {
  constructor() {
    super(), this.seq = 0, this.unsubscribe = null, this.offMode = null, this.bookTimer = null, this.period = "1d", this.noTrade = !1, this.noBook = !1, this.market = { state: "idle" }, this.prices = null, this.chart = { state: "idle" }, this.book = { state: "idle" }, this.feedMode = "off", this.trades = [];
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
      trades: { state: !0 }
    };
  }
  static {
    this.styles = [
      _,
      A,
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
    super.connectedCallback(), this.offMode = this.kit.feed.onMode((t) => this.feedMode = t), this.marketId && this.market.state === "idle" && this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this.unsubscribe?.(), this.unsubscribe = null, this.offMode?.(), this.bookTimer && clearTimeout(this.bookTimer);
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
  /** Reloads everything for the current market. */
  async load() {
    const t = this.marketId, e = ++this.seq;
    if (this.unsubscribe?.(), this.unsubscribe = null, this.trades = [], this.prices = null, !t) {
      this.market = { state: "idle" };
      return;
    }
    this.market = { state: "loading" }, this.chart = { state: "loading" };
    try {
      const [s, i] = await Promise.all([this.api.market(t), this.api.prices(t).catch(() => null)]);
      if (e !== this.seq) return;
      this.market = { state: "ready", data: s }, this.prices = i, (!this.outcomeId || !s.outcomes.some((r) => r.outcomeId === this.outcomeId || r.noOutcomeId === this.outcomeId)) && (this.outcomeId = s.outcomes[0]?.outcomeId), this.emit("market-loaded", { market: s }), this.feedMode = this.kit.feed.mode, this.unsubscribe = this.kit.feed.subscribe(t, (r) => this.onPrices(r), {
        onTrade: (r) => this.trades = [r, ...this.trades].slice(0, 20),
        onBook: (r) => {
          r.outcomeId === this.outcomeId && this.scheduleBook();
        }
      }), this.loadChart(), this.loadBook();
    } catch (s) {
      e === this.seq && (this.market = { state: "error", error: s });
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
      s instanceof y && s.status === 404 ? this.chart = { state: "ready", data: { marketId: t, period: this.period, points: [] } } : this.chart = { state: "error", error: s };
    }
  }
  scheduleBook() {
    this.bookTimer || (this.bookTimer = setTimeout(() => {
      this.bookTimer = null, this.loadBook(!0);
    }, 500));
  }
  async loadBook(t = !1) {
    const e = this.marketId, s = this.outcomeId;
    if (!e || !s || this.noBook) return;
    const i = this.seq;
    t || (this.book = { state: "loading" });
    try {
      const r = await this.api.orderbook(e, s);
      i === this.seq && s === this.outcomeId && (this.book = { state: "ready", data: r });
    } catch (r) {
      if (i !== this.seq) return;
      r instanceof y && r.status === 404 ? this.book = { state: "ready", data: null } : t || (this.book = { state: "error", error: r });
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
    if (!this.marketId) return l`<div class="state">${this.t("market.select")}</div>`;
    if (this.market.state === "error") return this.renderError(this.market.error, () => {
      this.load();
    });
    if (this.market.state !== "ready")
      return l`<div class="layout" aria-busy="true">
        <div class="main">
          <div class="skeleton skh"></div>
          <div class="skeleton skc"></div>
        </div>
        <span class="sr-only" role="status">${this.t("common.loading")}</span>
      </div>`;
    const t = this.market.data, e = !this.noTrade;
    return l`
      <div class="layout ${e ? "with-trade" : ""}" part="root">
        <div class="main">
          ${this.renderHead(t)} ${this.renderOutcomes(t)} ${this.renderChart(t)} ${this.renderBook(t)} ${this.renderTrades(t)}
          ${t.description ? l`<section class="card" aria-labelledby="about"><h3 id="about">${this.t("market.about")}</h3><p class="desc" style="margin-top:8px">${t.description}</p></section>` : d}
        </div>
        ${e ? l`<div class="side">
              <predyx-trade
                part="trade"
                .market=${t}
                .livePrices=${this.prices}
                .outcomeId=${this.outcomeId}
                .locale=${this.locale}
                .baseUrl=${this.baseUrl}
                .theme=${this.theme}
                @predyx-outcome-change=${(s) => this.selectOutcome(s.detail.outcomeId)}
              ></predyx-trade>
              <slot name="aside"></slot>
            </div>` : d}
      </div>
    `;
  }
  renderHead(t) {
    return l`<header class="head">
      ${t.imageUrl ? l`<img src=${t.imageUrl} alt="" />` : l`<slot name="logo"></slot>`}
      <div>
        <h2 part="title">${t.title}</h2>
        <div class="facts">
          ${this.renderStatus(t.status)}
          <span>${this.t("market.volume")}: <span class="num">${this.money(t.volumeSats)}</span></span>
          <span>${this.t("market.traders")}: <span class="num">${t.traderCount}</span></span>
          ${t.endTime ? l`<span>${this.t("market.endTime")}: <time datetime=${t.endTime}>${this.date(t.endTime, !0)}</time></span>` : d}
          ${t.categories.length ? l`<span>${t.categories.join(" · ")}</span>` : d}
        </div>
      </div>
    </header>`;
  }
  renderOutcomes(t) {
    const e = t.outcomes.find((s) => s.outcomeId === this.outcomeId || s.noOutcomeId === this.outcomeId)?.outcomeId;
    return l`<fieldset class="outcomes" part="outcomes">
      <legend class="label">${this.t("market.outcomes")}</legend>
      ${t.outcomes.map((s, i) => {
      const r = t.winningOutcomeId === s.outcomeId;
      return l`<label class="oc">
          <input type="radio" name="outcome" .checked=${e === s.outcomeId} @change=${() => this.selectOutcome(s.outcomeId)} />
          <span class="sw" style="background:${at(i)}" aria-hidden="true"></span>
          <span class="oc-title">${s.title} ${s.frozen ? l`<span class="badge paused">${this.t("market.frozen")}</span>` : d}
            ${r ? l`<span class="badge open">${this.t("market.winner")}</span>` : d}</span>
          <span class="oc-price" aria-label="${this.price(this.priceOf(s.outcomeId))} ${this.t("market.chance")}">${t.status === "resolved" ? this.price(r ? 1 : 0) : this.price(this.priceOf(s.outcomeId))}</span>
        </label>`;
    })}
    </fieldset>`;
  }
  renderChart(t) {
    const e = this.chart.state === "ready" ? t.outcomes.map((r, a) => ({
      id: r.outcomeId,
      label: r.title,
      color: at(a),
      points: this.chart.data.points.filter((n) => n.outcomeId === r.outcomeId).map((n) => ({ t: n.time, p: n.close ?? n.price })).sort((n, c) => n.t - c.t)
    })) : [], s = e.filter((r) => r.points.length > 1).map((r) => this.t("market.chartSummary", { outcome: r.label, from: this.price(r.points[0].p), to: this.price(r.points.at(-1).p) })).join(". "), i = this.feedMode;
    return l`<section class="card" aria-labelledby="ch" part="chart">
      <div class="chart-head">
        <div class="row">
          <h3 id="ch">${this.t("market.chart")}</h3>
          ${t.status !== "resolved" && i !== "off" ? l`<span class="live ${i}" title=${i === "live" ? "" : this.t("common.delayed")}><span class="dot" aria-hidden="true"></span>${i === "live" ? this.t("common.live") : this.t("common.delayed")}</span>` : d}
        </div>
        <div class="tabs" role="group" aria-label=${this.t("market.period")}>
          ${Ve.map((r) => l`<button type="button" aria-pressed=${this.period === r ? "true" : "false"} @click=${() => this.period = r}>${this.t(`market.period.${r}`)}</button>`)}
        </div>
      </div>
      ${this.chart.state === "error" ? this.renderError(this.chart.error, () => {
      this.loadChart();
    }) : this.chart.state === "ready" ? l`<predyx-chart .series=${e} .locale=${this.loc} .priceFormat=${this.kit.priceFormat} .label=${s || this.t("market.chartEmpty")} .emptyText=${this.t("market.chartEmpty")}></predyx-chart>
              ${e.length > 1 && e.some((r) => r.points.length) ? l`<div class="legend" aria-hidden="true">${e.map((r) => l`<span><span class="sw" style="background:${r.color}"></span>${r.label}</span>`)}</div>` : d}` : l`<div class="skeleton skc" aria-hidden="true"></div>`}
    </section>`;
  }
  renderBook(t) {
    if (this.noBook || t.status === "resolved" || this.book.state === "ready" && this.book.data === null) return d;
    const e = t.outcomes.find((i) => i.outcomeId === this.outcomeId)?.title ?? "", s = (i, r, a) => l`<table>
        <caption class="sr-only">${a}</caption>
        <thead><tr><th>${a}</th><th class="r">${this.t("market.shares")}</th></tr></thead>
        <tbody>
          ${i.length ? i.slice(0, 8).map((n) => l`<tr><td class="num ${r}">${this.price(n.price)}</td><td class="num r">${this.shares(n.shares)}</td></tr>`) : l`<tr><td colspan="2" class="muted small">${this.t("market.bookEmpty")}</td></tr>`}
        </tbody>
      </table>`;
    return l`<section class="card" aria-labelledby="ob" part="orderbook">
      <h3 id="ob" style="margin-bottom:8px">${this.t("market.orderbook")} <span class="muted small">${e}</span></h3>
      ${this.book.state === "error" ? this.renderError(this.book.error, () => {
      this.loadBook();
    }) : this.book.state === "ready" && this.book.data ? l`<div class="book">${s(this.book.data.bids, "bid", this.t("market.bids"))} ${s(this.book.data.asks, "ask", this.t("market.asks"))}</div>` : l`<div class="skeleton" style="height:120px" aria-hidden="true"></div>`}
    </section>`;
  }
  renderTrades(t) {
    if (!this.trades.length) return d;
    const e = (s) => t.outcomes.find((i) => i.outcomeId === s || i.noOutcomeId === s)?.title ?? "";
    return l`<section class="card" aria-labelledby="rt" part="trades">
      <h3 id="rt" style="margin-bottom:8px">${this.t("market.recentTrades")}</h3>
      <ul class="tr-list" aria-live="polite">
        ${this.trades.slice(0, 8).map(
      (s) => l`<li class="row between">
            <span><span class="${s.side === "buy" ? "pos" : "neg"}">${this.t(s.side === "buy" ? "trade.buy" : "trade.sell")}</span> ${e(s.outcomeId)} · <span class="muted">${s.trader}</span></span>
            <span class="num">${this.shares(s.shares)} @ ${this.price(s.price)}</span>
          </li>`
    )}
      </ul>
    </section>`;
  }
}
S("predyx-market", We);
class Je extends C {
  constructor() {
    super(), this.seq = 0, this.timer = null, this.onPlaced = () => {
      this.timer && clearTimeout(this.timer), this.timer = setTimeout(() => {
        this.load(!0);
      }, 900);
    }, this.tab = "positions", this.maxOrderMarkets = 30, this.data = { state: "idle" }, this.confirming = null, this.cancelling = null, this.announcement = null;
  }
  static {
    this.properties = {
      tab: { type: String, reflect: !0 },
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
      _,
      A,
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
  /** Reloads balance, positions and orders. `quiet` keeps the current view while loading. */
  async load(t = !1) {
    const e = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    const s = this.api;
    try {
      const [i, r, a] = await Promise.all([
        s.me(),
        s.positions({ status: "open", limit: 100 }),
        s.markets({ status: "all", limit: 200 }).catch(() => ({ markets: [], nextCursor: null }))
      ]), n = new Map((a.markets ?? []).map((g) => [g.marketId, g])), c = (r.positions ?? []).filter((g) => Number(g.shares) > 0), h = [...new Set(c.map((g) => g.marketId))].filter((g) => !n.has(g));
      for (const g of await D(h, 4, ($) => s.market($))) g.status === "fulfilled" && n.set(g.value.marketId, g.value);
      const p = [...new Set(c.map((g) => g.marketId))].filter((g) => n.get(g)?.status !== "resolved"), m = /* @__PURE__ */ new Map();
      for (const g of await D(p, 4, ($) => s.prices($))) g.status === "fulfilled" && m.set(g.value.marketId, g.value);
      const u = [.../* @__PURE__ */ new Set([...c.map((g) => g.marketId), ...[...n.values()].filter((g) => g.status === "open").map((g) => g.marketId)])], f = u.slice(0, Math.max(1, this.maxOrderMarkets)), v = [];
      for (const g of await D(f, 4, ($) => s.orders($))) g.status === "fulfilled" && v.push(...(g.value.orders ?? []).filter(jt));
      if (v.sort((g, $) => new Date($.createdAt ?? 0).getTime() - new Date(g.createdAt ?? 0).getTime()), e !== this.seq) return;
      this.data = { state: "ready", data: { me: i, positions: c, orders: v, markets: n, prices: m, ordersPartial: u.length > f.length } };
    } catch (i) {
      if (e !== this.seq) return;
      i instanceof y && i.isAuth ? (this.data = { state: "ready", data: null }, this.emit("auth-required", {})) : this.data = { state: "error", error: i };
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
    const a = r.outcomes.find((c) => c.outcomeId === s);
    if (a) return a.price;
    const n = r.outcomes.find((c) => c.noOutcomeId === s);
    return n ? n.noPrice ?? (n.price !== null ? 1 - n.price : null) : null;
  }
  marketLink(t, e) {
    const s = t?.title ?? e, i = (r) => {
      t && !this.emit("market-select", { marketId: e, market: t }, !0) && r.preventDefault();
    };
    return this.marketHref ? l`<a class="link" href=${this.marketHref.replace("{id}", encodeURIComponent(e))} @click=${i}>${s}</a>` : l`<button type="button" class="link" @click=${i}>${s}</button>`;
  }
  render() {
    return l`<section part="root" aria-labelledby="h" aria-busy=${this.data.state === "loading" ? "true" : "false"}>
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
      return l`<div class="stats" aria-hidden="true">${[0, 1, 2].map(() => l`<div class="skeleton" style="height:64px"></div>`)}</div>
        <div class="skeleton" style="height:180px" aria-hidden="true"></div>
        <span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    if (!t) return l`<div class="state" part="signed-out"><p>${this.t("portfolio.signIn")}</p></div>`;
    let e = 0n, s = 0n;
    for (const n of t.positions) {
      const c = T.sharesValueSats(Number(n.shares), this.priceFor(t, n.marketId, n.outcomeId) ?? 0);
      e += c, n.costBasisSats && (s += BigInt(n.costBasisSats));
    }
    const i = e - s, r = ["positions", "orders"], a = (n) => {
      if (n.key !== "ArrowRight" && n.key !== "ArrowLeft" && n.key !== "Home" && n.key !== "End") return;
      n.preventDefault();
      const c = r.indexOf(this.tab), h = n.key === "Home" ? 0 : n.key === "End" ? r.length - 1 : (c + (n.key === "ArrowRight" ? 1 : r.length - 1)) % r.length;
      this.tab = r[h], this.updateComplete.then(() => this.renderRoot.querySelector(`#tab-${this.tab}`)?.focus());
    };
    return l`
      ${t.me.status === "FROZEN" ? l`<p class="notice error" style="margin-bottom:12px">${this.t("portfolio.frozen")}</p>` : d}
      <div class="stats" part="balance">
        <div class="card stat"><span class="label">${this.t("portfolio.available")}</span><b>${this.money(t.me.availableSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.locked")}</span><b>${this.money(t.me.lockedSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.positionsValue")}</span><b>${this.money(e)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.openPnl")}</span><b class=${i > 0n ? "pos" : i < 0n ? "neg" : ""}>${this.money(i, { signed: !0 })}</b></div>
      </div>
      <div class="tabs" role="tablist" aria-label=${this.t("portfolio.title")} @keydown=${a}>
        ${r.map(
      (n) => l`<button
            type="button"
            role="tab"
            id="tab-${n}"
            aria-selected=${this.tab === n ? "true" : "false"}
            aria-controls="panel-${n}"
            tabindex=${this.tab === n ? "0" : "-1"}
            @click=${() => this.tab = n}
          >
            ${this.t(`portfolio.${n}`)}<span class="count">${n === "positions" ? t.positions.length : t.orders.length}</span>
          </button>`
    )}
      </div>
      <div role="status" aria-live="polite">${this.announcement ? l`<p class="notice ${this.announcement.ok ? "ok" : "error"}" style="margin-bottom:12px">${this.announcement.text}</p>` : d}</div>
      <div role="tabpanel" id="panel-${this.tab}" aria-labelledby="tab-${this.tab}" tabindex="0">${this.tab === "positions" ? this.renderPositions(t) : this.renderOrders(t)}</div>
    `;
  }
  renderPositions(t) {
    return t.positions.length ? l`<div class="table-wrap"><table part="positions">
      <thead>
        <tr>
          <th>${this.t("portfolio.market")}</th><th>${this.t("portfolio.outcome")}</th><th class="r">${this.t("portfolio.shares")}</th>
          <th class="r">${this.t("portfolio.avgPrice")}</th><th class="r">${this.t("portfolio.price")}</th><th class="r">${this.t("portfolio.value")}</th><th class="r">${this.t("portfolio.pnl")}</th>
        </tr>
      </thead>
      <tbody>
        ${t.positions.map((e) => {
      const s = t.markets.get(e.marketId), i = Number(e.shares), r = this.priceFor(t, e.marketId, e.outcomeId), a = T.sharesValueSats(i, r ?? 0), n = e.costBasisSats ? BigInt(e.costBasisSats) : null, c = n !== null && i > 0 ? Number(n) / i : typeof e.averagePrice == "number" && e.averagePrice <= 1 ? e.averagePrice : null, h = n !== null && r !== null ? a - n : null;
      return l`<tr>
            <td class="first">${this.marketLink(s, e.marketId)} ${s?.status === "resolved" ? l`<span class="badge resolved">${this.t("portfolio.resolved")}</span>` : d}</td>
            <td data-label=${this.t("portfolio.outcome")}>${this.outcomeTitle(s, e.outcomeId)}</td>
            <td class="r num" data-label=${this.t("portfolio.shares")}>${this.shares(i)}</td>
            <td class="r num" data-label=${this.t("portfolio.avgPrice")}>${this.price(c)}</td>
            <td class="r num" data-label=${this.t("portfolio.price")}>${this.price(r)}</td>
            <td class="r num" data-label=${this.t("portfolio.value")}>${r === null ? "—" : this.money(a)}</td>
            <td class="r num ${h === null ? "" : h >= 0n ? "pos" : "neg"}" data-label=${this.t("portfolio.pnl")}>${h === null ? "—" : this.money(h, { signed: !0 })}</td>
          </tr>`;
    })}
      </tbody>
    </table></div>` : l`<div class="state" part="empty"><p>${this.t("portfolio.noPositions")}</p></div>`;
  }
  renderOrders(t) {
    const e = t.ordersPartial ? l`<p class="hint" style="margin-top:8px">${this.t("portfolio.ordersPartial")}</p>` : d;
    if (!t.orders.length) return l`<div class="state" part="empty"><p>${this.t("portfolio.noOrders")}</p></div>${e}`;
    const s = (i) => i.type === "limit" ? this.t("trade.type.limit") : i.type === "stop" ? i.stopType === "market" || i.price === null && i.stopPrice !== null ? this.t("trade.type.stopMarket") : this.t("trade.type.stopLimit") : this.t("trade.type.market");
    return l`<div class="table-wrap"><table part="orders">
        <thead>
          <tr>
            <th>${this.t("portfolio.market")}</th><th>${this.t("portfolio.outcome")}</th><th>${this.t("portfolio.side")}</th><th>${this.t("portfolio.type")}</th>
            <th class="r">${this.t("portfolio.shares")}</th><th class="r">${this.t("portfolio.price")}</th><th>${this.t("portfolio.created")}</th><th class="r"><span class="sr-only">${this.t("portfolio.cancel")}</span></th>
          </tr>
        </thead>
        <tbody>
          ${t.orders.map((i) => {
      const r = t.markets.get(i.marketId), a = this.cancelling === i.orderId, n = [i.stopPrice !== null && i.stopPrice !== void 0 ? `${this.t("trade.stopPrice").replace(/\s*\(%\)/, "")} ${this.price(i.stopPrice)}` : "", i.price !== null ? this.price(i.price) : ""].filter(Boolean).join(" → ");
      return l`<tr>
              <td class="first">${this.marketLink(r, i.marketId)}</td>
              <td data-label=${this.t("portfolio.outcome")}>${this.outcomeTitle(r, i.outcomeId)}</td>
              <td data-label=${this.t("portfolio.side")} class=${i.side === "buy" ? "pos" : "neg"}>${this.t(i.side === "buy" ? "trade.buy" : "trade.sell")}</td>
              <td data-label=${this.t("portfolio.type")}>${s(i)}</td>
              <td class="r num" data-label=${this.t("portfolio.shares")}>${i.filledShares ? `${this.shares(i.filledShares)} / ` : ""}${this.shares(i.shares)}</td>
              <td class="r num" data-label=${this.t("portfolio.price")}>${n || "—"}</td>
              <td data-label=${this.t("portfolio.created")}>${this.date(i.createdAt, !0)}</td>
              <td class="r">
                ${this.confirming === i.orderId ? l`<span class="confirm" role="group" aria-label=${this.t("portfolio.cancelConfirm")}>
                      <span class="small">${this.t("portfolio.cancelConfirm")}</span>
                      <button class="btn sm danger" type="button" ?disabled=${a} @click=${() => {
        this.cancel(i);
      }}>${this.t("common.yes")}</button>
                      <button class="btn sm" type="button" ?disabled=${a} @click=${() => this.confirming = null}>${this.t("common.no")}</button>
                    </span>` : l`<button class="btn sm" type="button" aria-label="${this.t("portfolio.cancel")}: ${r?.title ?? ""} ${this.outcomeTitle(r, i.outcomeId)}" @click=${() => {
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
S("predyx-portfolio", Je);
class Ye extends HTMLElement {
  static {
    this.observedAttributes = ["base-url", "locale", "unit-code", "unit-rate", "unit-decimals", "unit-symbol", "publishable-key", "stream-url", "poll-ms", "price-format", "theme", "strings"];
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
    ce({
      baseUrl: t("base-url"),
      locale: t("locale"),
      unit: t("unit-code") ? { code: t("unit-code"), satsPerUnit: t("unit-rate") ?? "1", decimals: e("unit-decimals"), symbol: t("unit-symbol") } : void 0,
      stream: t("publishable-key") || t("poll-ms") ? { publishableKey: t("publishable-key"), url: t("stream-url"), pollMs: e("poll-ms"), io: typeof i == "function" ? i : void 0 } : void 0,
      theme: qt(t("theme")) ?? void 0,
      priceFormat: t("price-format") === "cents" ? "cents" : t("price-format") === "percent" ? "percent" : void 0,
      strings: s
    });
  }
}
S("predyx-config", Ye);
class Ze extends C {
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
      _,
      A,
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
  /** Reloads; `quiet` keeps the current view while loading. */
  async load(t = !1) {
    const e = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    const s = this.api;
    try {
      const [i, r] = await Promise.all([s.me(), s.positions({ status: "open", limit: 100 })]), a = (r.positions ?? []).filter((f) => Number(f.shares) > 0 && !f.marketResolved), n = [...new Set(a.map((f) => f.marketId))], c = /* @__PURE__ */ new Map(), h = /* @__PURE__ */ new Map();
      await D(n, 4, async (f) => {
        const [v, g] = await Promise.all([s.market(f), s.prices(f).catch(() => null)]);
        c.set(f, v), g && h.set(f, g);
      });
      let p = 0n, m = 0n;
      const u = a.map((f) => {
        const v = h.get(f.marketId)?.outcomes ?? null, g = v?.find((K) => K.outcomeId === f.outcomeId)?.price ?? v?.find((K) => K.noOutcomeId === f.outcomeId)?.noPrice ?? null, $ = g === null ? 0n : T.sharesValueSats(Number(f.shares), g), w = f.costBasisSats ? BigInt(f.costBasisSats) : 0n;
        return p += $, m += w, { p: f, m: c.get(f.marketId), value: $, cost: w };
      });
      u.sort((f, v) => v.value > f.value ? 1 : v.value < f.value ? -1 : 0), e === this.seq && (this.data = { state: "ready", data: { me: i, rows: u, value: p, cost: m } });
    } catch (i) {
      if (e !== this.seq) return;
      this.data = i instanceof y && i.isAuth ? { state: "ready", data: null } : { state: "error", error: i };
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
    const t = l`<div class="head"><span class="label muted">${this.t("summary.title")}</span>${this.href ? l`<a href=${this.href} part="view-all">${this.t("summary.viewAll")} →</a>` : d}</div>`;
    if (this.data.state === "idle" || this.data.state === "loading")
      return l`<div class="card c" part="card" aria-busy="true">${t}<div class="skeleton" style="height:34px;width:60%"></div><div class="skeleton" style="height:90px"></div><span class="sr-only" role="status">${this.t("common.loading")}</span></div>`;
    if (this.data.state === "error") return l`<div class="card c" part="card">${t}${this.renderError(this.data.error, () => {
      this.load();
    })}</div>`;
    const e = this.data.data;
    if (!e)
      return l`<div class="card c" part="card">${t}
        <div class="total" style="font-size:1.35em">${this.t("summary.signIn")}</div>
        <p class="muted small">${this.t("summary.signInHint")}</p>
        ${this.signInHref ? l`<div class="actions"><a class="btn primary" part="sign-in" href=${this.signInHref}>${this.t("summary.signInAction")}</a></div>` : d}
      </div>`;
    const s = BigInt(e.me.availableSats || "0") + BigInt(e.me.lockedSats || "0"), i = e.value - e.cost, r = e.cost > 0n ? ` (${i >= 0n ? "+" : "−"}${(Math.abs(Number(i)) / Number(e.cost) * 100).toFixed(1)}%)` : "", a = (n) => this.marketHref ? this.marketHref.replace("{id}", encodeURIComponent(n)) : null;
    return l`<div class="card c" part="card">
      ${t}
      <div>
        <div class="total" part="total" title=${this.t("summary.totalHint")}>${this.money(s + e.value)}</div>
        <div class="sub">
          ${e.rows.length ? l`<span class=${i > 0n ? "pos" : i < 0n ? "neg" : "muted"}>${this.money(i, { signed: !0 })}</span><span class="muted">${r} ${this.t("summary.pnl")}</span>` : l`<span class="muted">${this.t("summary.cash", { amount: this.money(e.me.availableSats) })}</span>`}
        </div>
      </div>
      <div class="rows" part="positions">
        ${e.rows.length ? e.rows.slice(0, Math.max(1, this.max)).map(({ p: n, m: c, value: h, cost: p }) => {
      const m = this.outcomeTitle(c, n.outcomeId), u = /(^no$| · no$)/i.test(m), f = Number(n.shares), v = p > 0n && f > 0 ? Number(p) / f : null, g = l`<div class="t"><div class="q" title=${c?.title ?? ""}>${c?.title ?? n.marketId}</div><div class="s"><b class=${u ? "neg" : "pos"}>${m.toLocaleUpperCase(this.loc)}</b> · ${this.shares(Math.round(f))} @ ${this.price(v)}</div></div>
                <div class="pl ${h - p > 0n ? "pos" : h - p < 0n ? "neg" : "muted"}">${this.money(h - p, { signed: !0 })}</div>`, $ = a(n.marketId);
      return $ ? l`<a class="r" href=${$}>${g}</a>` : l`<div class="r">${g}</div>`;
    }) : l`<div class="r"><div class="t"><div class="q muted">${this.t("summary.noPositions")}</div><div class="s">${this.t("summary.noPositionsHint")}</div></div></div>`}
      </div>
    </div>`;
  }
}
S("predyx-portfolio-summary", Ze);
class Ge extends C {
  constructor() {
    super(), this.timer = null, this.soon = null, this.onOrder = () => {
      this.soon && clearTimeout(this.soon), this.soon = setTimeout(() => {
        this.load();
      }, 700);
    }, this.refreshMs = 15e3, this.data = { state: "idle" };
  }
  static {
    this.properties = {
      href: { type: String },
      signInHref: { type: String, attribute: "sign-in-href" },
      refreshMs: { type: Number, attribute: "refresh-ms" },
      label: { type: String },
      data: { state: !0 }
    };
  }
  static {
    this.styles = [
      _,
      A,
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
  async load() {
    this.data.state === "idle" && (this.data = { state: "loading" });
    try {
      this.data = { state: "ready", data: await this.api.me() };
    } catch (t) {
      this.data = t instanceof y && t.isAuth ? { state: "ready", data: null } : { state: "error", error: t, data: this.data.state === "ready" ? this.data.data ?? void 0 : void 0 };
    }
  }
  render() {
    if (this.data.state === "idle" || this.data.state === "loading") return l`<span class="skeleton" aria-hidden="true"></span><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "ready" && !this.data.data)
      return this.signInHref ? l`<a class="btn primary sm" part="sign-in" href=${this.signInHref}>${this.t("balance.signIn")}</a>` : d;
    const t = this.data.data ?? null, e = t ? this.money(t.availableSats) : "—", s = this.data.state === "error" ? this.errorText(this.data.error) : "", i = l`<span class="k">${this.label ?? this.t("balance.label")}</span><span class="v" part="amount">${e}</span>`;
    return this.href ? l`<a class="pill" part="pill" href=${this.href} title=${s}>${i}</a>` : l`<span class="pill" part="pill" title=${s}>${i}</span>`;
  }
}
S("predyx-balance", Ge);
class Qe extends C {
  static {
    this.properties = {
      href: { type: String },
      max: { type: Number },
      heading: { type: String },
      noHeader: { type: Boolean, attribute: "no-header" },
      data: { state: !0 }
    };
  }
  constructor() {
    super(), this.max = 6, this.noHeader = !1, this.data = { state: "idle" };
  }
  static {
    this.styles = [
      _,
      A,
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
      const t = await this.api.markets({ status: "open", limit: 100 }), e = /* @__PURE__ */ new Map();
      for (const s of t.markets ?? [])
        if (s.status === "open")
          for (const i of s.categories) {
            const r = e.get(i) ?? { name: i, open: 0, volume: 0n, titles: [] };
            r.open++, r.volume += BigInt(s.volumeSats || "0"), r.titles.length < 2 && r.titles.push(s.title), e.set(i, r);
          }
      this.data = { state: "ready", data: [...e.values()].sort((s, i) => i.open - s.open || s.name.localeCompare(i.name)) };
    } catch (t) {
      this.data = { state: "error", error: t };
    }
  }
  select(t, e) {
    this.emit("category-select", { category: e }, !0) || t.preventDefault();
  }
  render() {
    const t = this.noHeader ? d : l`<h2>${this.heading ?? this.t("categories.title")}</h2>`;
    if (this.data.state === "idle" || this.data.state === "loading")
      return l`${t}<ul aria-hidden="true">${Array.from({ length: Math.min(this.max, 3) }, () => l`<li><div class="skeleton sk"></div></li>`)}</ul><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return l`${t}${this.renderError(this.data.error, () => {
      this.load();
    })}`;
    const e = this.data.data.slice(0, Math.max(1, this.max));
    return e.length ? l`${t}<ul part="list">
      ${e.map((s) => {
      const i = l`<span class="row"><span class="name">${ot(s.name)}</span><span class="n">${this.t("categories.open", { n: s.open })}</span></span>
          <span class="d">${this.t("categories.volume", { amount: this.money(s.volume, { compact: !0 }) })} · ${s.titles.join(" · ")}</span>`, r = this.href?.replace("{category}", encodeURIComponent(s.name));
      return l`<li>${r ? l`<a class="tile" part="tile" href=${r} @click=${(a) => this.select(a, s.name)}>${i}</a>` : l`<button type="button" class="tile" part="tile" @click=${(a) => this.select(a, s.name)}>${i}</button>`}</li>`;
    })}
    </ul>` : l`${t}<div class="state" part="empty"><p>${this.t("categories.empty")}</p></div>`;
  }
}
S("predyx-categories", Qe);
class Xe extends C {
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
      _,
      A,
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
  async load(t = !1) {
    const e = this.marketId;
    if (!e) return;
    const s = ++this.seq;
    (!t || this.data.state !== "ready") && (this.data = { state: "loading" });
    try {
      const [i, r] = await Promise.all([this.api.orders(e), this.market?.marketId === e ? Promise.resolve(this.market) : this.api.market(e).catch(() => null)]);
      if (s !== this.seq) return;
      this.market = r;
      const a = [...i.orders ?? []].sort((n, c) => new Date(c.createdAt ?? 0).getTime() - new Date(n.createdAt ?? 0).getTime());
      this.data = { state: "ready", data: a };
    } catch (i) {
      if (s !== this.seq) return;
      this.data = i instanceof y && i.isAuth ? { state: "ready", data: null } : { state: "error", error: i };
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
    const t = this.noHeader ? d : l`<header><h3>${this.heading ?? this.t("orders.title")}</h3><slot name="actions"></slot></header>`;
    return l`<section part="root">${t}${this.renderBody()}</section>`;
  }
  renderBody() {
    if (this.data.state === "idle" || this.data.state === "loading")
      return l`<div class="skeleton" style="height:84px" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    if (!t) return l`<div class="state" part="signed-out"><p>${this.t("orders.signIn")}</p></div>`;
    if (!t.length) return l`<div class="state" part="empty"><p>${this.t("orders.empty")}</p></div>`;
    const e = (s) => s.type === "limit" ? this.t("trade.type.limit") : s.type === "stop" ? s.stopType === "market" || s.price === null ? this.t("trade.type.stopMarket") : this.t("trade.type.stopLimit") : this.t("trade.type.market");
    return l`
      <div role="status" aria-live="polite">${this.announcement ? l`<p class="notice ${this.announcement.ok ? "ok" : "error"}" style="margin-bottom:8px">${this.announcement.text}</p>` : d}</div>
      <div class="table-wrap"><table part="orders">
        <thead><tr><th>${this.t("portfolio.type")}</th><th class="r">${this.t("portfolio.shares")}</th><th class="r">${this.t("portfolio.price")}</th><th>${this.t("orders.status")}</th><th class="r"><span class="sr-only">${this.t("portfolio.cancel")}</span></th></tr></thead>
        <tbody>
          ${t.slice(0, Math.max(1, this.max)).map((s) => {
      const i = jt(s), r = this.cancelling === s.orderId, a = [s.stopPrice !== null && s.stopPrice !== void 0 ? `stop ${this.price(s.stopPrice)}` : "", s.price !== null ? this.price(s.price) : ""].filter(Boolean).join(" → ") || this.price(s.averagePrice), n = this.outcomeTitle(s.outcomeId);
      return l`<tr>
              <td><span class=${s.side === "buy" ? "pos" : "neg"}>${this.t(s.side === "buy" ? "trade.buy" : "trade.sell")}</span> ${n}<div class="when">${e(s)} · ${this.date(s.createdAt, !0)}</div></td>
              <td class="r num">${s.filledShares ? `${this.shares(s.filledShares)} / ` : ""}${this.shares(s.shares)}</td>
              <td class="r num">${a}</td>
              <td><span class="badge ${i ? "open" : ""}">${this.statusText(s.status)}</span></td>
              <td class="r">
                ${i ? this.confirming === s.orderId ? l`<span class="confirm" role="group" aria-label=${this.t("portfolio.cancelConfirm")}>
                        <span class="small">${this.t("portfolio.cancelConfirm")}</span>
                        <button class="btn sm danger" type="button" ?disabled=${r} @click=${() => {
        this.cancel(s);
      }}>${this.t("common.yes")}</button>
                        <button class="btn sm" type="button" ?disabled=${r} @click=${() => this.confirming = null}>${this.t("common.no")}</button>
                      </span>` : l`<button class="btn sm danger" type="button" @click=${() => this.confirming = s.orderId}>${this.t("common.cancel")}</button>` : d}
              </td>
            </tr>`;
    })}
        </tbody>
      </table></div>`;
  }
}
S("predyx-orders", Xe);
class ts extends C {
  static {
    this.properties = {
      limit: { type: Number },
      marketHref: { type: String, attribute: "market-href" },
      heading: { type: String },
      noHeader: { type: Boolean, attribute: "no-header" },
      data: { state: !0 }
    };
  }
  constructor() {
    super(), this.limit = 25, this.noHeader = !1, this.data = { state: "idle" };
  }
  static {
    this.styles = [
      _,
      A,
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
  async load() {
    this.data = { state: "loading" };
    try {
      const e = (await this.api.transactions({ limit: this.limit })).transactions ?? [], s = /* @__PURE__ */ new Map(), i = [...new Set(e.map((r) => r.marketId).filter((r) => !!r))];
      for (const r of await D(i, 4, (a) => this.api.market(a))) r.status === "fulfilled" && s.set(r.value.marketId, r.value);
      this.data = { state: "ready", data: { list: e, markets: s } };
    } catch (t) {
      t instanceof y && t.isAuth ? this.data = { state: "ready", data: "signed-out" } : t instanceof y && t.status === 404 ? this.data = { state: "ready", data: "unavailable" } : this.data = { state: "error", error: t };
    }
  }
  typeLabel(t) {
    const e = `tx.type.${t}`, s = this.t(e);
    return s === e ? t : s;
  }
  render() {
    const t = this.noHeader ? d : l`<h2>${this.heading ?? this.t("tx.title")}</h2>`;
    return l`<section part="root">${t}${this.renderBody()}</section>`;
  }
  renderBody() {
    if (this.data.state === "idle" || this.data.state === "loading")
      return l`<div class="skeleton" style="height:120px" aria-hidden="true"></div><span class="sr-only" role="status">${this.t("common.loading")}</span>`;
    if (this.data.state === "error") return this.renderError(this.data.error, () => {
      this.load();
    });
    const t = this.data.data;
    return t === "signed-out" ? l`<div class="state" part="signed-out"><p>${this.t("tx.signIn")}</p></div>` : t === "unavailable" ? l`<div class="state" part="unavailable"><p>${this.t("tx.unavailable")}</p></div>` : t.list.length ? l`<div class="card" style="padding:0"><div class="table-wrap"><table part="transactions">
      <thead><tr><th>${this.t("tx.when")}</th><th>${this.t("tx.type")}</th><th>${this.t("tx.market")}</th><th class="r">${this.t("tx.amount")}</th></tr></thead>
      <tbody>
        ${t.list.map((e) => {
      const s = e.marketId ? t.markets.get(e.marketId) : void 0, i = String(e.amountSats ?? "0"), r = i.startsWith("-"), a = s?.title ?? e.marketId ?? "", n = s && this.marketHref ? l`<a href=${this.marketHref.replace("{id}", encodeURIComponent(s.marketId))}>${a}</a>` : a || l`<span class="muted">—</span>`;
      return l`<tr>
            <td class="when">${this.date(e.createdAt, !0)}</td>
            <td>${this.typeLabel(e.type)}</td>
            <td>${n}</td>
            <td class="r num ${r ? "neg" : /[1-9]/.test(i) ? "pos" : ""}">${/^-?\d+$/.test(i) ? this.money(i, { signed: !0 }) : i}</td>
          </tr>`;
    })}
      </tbody>
    </table></div></div>` : l`<div class="state" part="empty"><p>${this.t("tx.empty")}</p></div>`;
  }
}
S("predyx-transactions", ts);
export {
  te as DEFAULT_STREAM_URL,
  Xt as I18n,
  y as KitError,
  it as PredyxApi,
  Ge as PredyxBalance,
  Qe as PredyxCategories,
  je as PredyxChart,
  Ye as PredyxConfig,
  We as PredyxMarket,
  Fe as PredyxMarketCard,
  qe as PredyxMarkets,
  Xe as PredyxOrders,
  Je as PredyxPortfolio,
  Ze as PredyxPortfolioSummary,
  Ke as PredyxTrade,
  ts as PredyxTransactions,
  se as PriceFeed,
  Rt as SATS_PER_SHARE,
  T as Unit,
  xt as buildUrl,
  ce as configure,
  wt as en,
  fe as formatDate,
  pe as formatDecimal,
  ue as formatMoney,
  pt as formatPrice,
  ge as formatRelative,
  me as formatShares,
  It as getKit,
  jt as isOpenOrder,
  tt as newIdempotencyKey,
  de as onKitChange,
  qt as parseTheme,
  L as percentToPrice,
  ss as resetKit,
  ve as themeVars
};
//# sourceMappingURL=predyx-ui-kit.bundle.js.map
