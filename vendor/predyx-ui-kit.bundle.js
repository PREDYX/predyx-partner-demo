class v extends Error {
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
function J() {
  const a = globalThis.crypto;
  if (a?.randomUUID) return `kit-${a.randomUUID()}`;
  const t = new Uint8Array(16);
  if (a?.getRandomValues) a.getRandomValues(t);
  else for (let e = 0; e < t.length; e++) t[e] = Math.floor(Math.random() * 256);
  return `kit-${Array.from(t, (e) => e.toString(16).padStart(2, "0")).join("")}`;
}
const A = encodeURIComponent;
function vt(a, t, e) {
  const s = a.replace(/\/+$/, ""), i = e ? Object.entries(e).filter(([, r]) => r != null && r !== "").map(([r, o]) => `${A(r)}=${A(String(o))}`).join("&") : "";
  return `${s}${t.startsWith("/") ? t : `/${t}`}${i ? `?${i}` : ""}`;
}
class kt {
  constructor(t = {}) {
    this.inflight = /* @__PURE__ */ new Map(), this.markets = (e = {}) => this.get("/markets", { status: e.status, limit: e.limit, cursor: e.cursor ?? void 0 }), this.market = (e) => this.get(`/markets/${A(e)}`), this.prices = (e) => this.get(`/markets/${A(e)}/prices`), this.chart = (e, s) => this.get(`/markets/${A(e)}/chart`, { period: s }), this.orderbook = (e, s) => this.get(`/markets/${A(e)}/orderbook`, { outcomeId: s }), this.me = () => this.get("/me"), this.positions = (e = {}) => this.get("/me/positions", e), this.orders = (e) => this.get("/me/orders", { marketId: e }), this.trade = (e, s = J()) => this.send("POST", "/trades", e, s), this.order = (e, s = J()) => this.send("POST", "/orders", e, s), this.cancel = (e) => this.send("DELETE", `/orders/${A(e)}`, void 0, J()), this.o = t, this.baseUrl = t.baseUrl ?? "/predyx";
  }
  // ------------------------------------------------------------------ plumbing
  /** GET; identical calls running at the same time share one request. */
  get(t, e) {
    const s = vt(this.baseUrl, t, e), i = this.inflight.get(s);
    if (i) return i;
    const r = this.run("GET", s).finally(() => this.inflight.delete(s));
    return this.inflight.set(s, r), r;
  }
  send(t, e, s, i) {
    return this.run(t, vt(this.baseUrl, e), s, i);
  }
  async run(t, e, s, i) {
    const r = Math.max(0, this.o.retries ?? 1), o = this.o.sleep ?? ((n) => new Promise((c) => setTimeout(c, n)));
    for (let n = 0; ; n++)
      try {
        return await this.once(t, e, s, i);
      } catch (c) {
        const d = c instanceof v ? c : new v(0, "network");
        if (!(d.isRetryable && d.status !== 429 && n < r && (t === "GET" || !!i))) throw d;
        await o(400 * 2 ** n);
      }
  }
  async once(t, e, s, i) {
    const r = this.o.fetch ?? globalThis.fetch.bind(globalThis), n = { accept: "application/json", ...typeof this.o.headers == "function" ? await this.o.headers() : this.o.headers ?? {} };
    s !== void 0 && (n["content-type"] = "application/json"), i && (n["idempotency-key"] = i);
    const c = new AbortController(), d = setTimeout(() => c.abort(), this.o.timeoutMs ?? 15e3);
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
      throw new v(0, c.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(d);
    }
    const u = await p.text().catch(() => "");
    let m = null;
    if (u)
      try {
        m = JSON.parse(u);
      } catch {
        if (p.ok) throw new v(p.status, "bad_response");
      }
    if (p.ok) return m;
    const b = m && typeof m == "object" ? m : {}, y = typeof b.error == "string" ? b.error : typeof b.code == "string" ? b.code : `http_${p.status}`, f = typeof b.message == "string" ? b.message : Array.isArray(b.message) ? b.message.join("; ") : null;
    throw new v(p.status, y, f);
  }
}
const $t = {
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
  "portfolio.ordersPartial": "Open orders are shown for the markets listed here."
}, Zt = {
  "common.retry": "Tekrar dene",
  "common.loading": "Yükleniyor…",
  "common.loadMore": "Daha fazla",
  "common.cancel": "Vazgeç",
  "common.close": "Kapat",
  "common.yes": "Evet",
  "common.no": "Hayır",
  "common.sats": "sat",
  "common.live": "Canlı",
  "common.delayed": "Birkaç saniyede bir güncellenir",
  "error.network": "Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.",
  "error.timeout": "Sunucu zamanında cevap vermedi.",
  "error.signIn": "Devam etmek için giriş yapın.",
  "error.notFound": "Bulunamadı.",
  "error.rateLimited": "Çok fazla istek. Biraz bekleyip tekrar deneyin.",
  "error.unit": "Tutarlar şu an gösterilemiyor (kur alınamadı).",
  "error.generic": "Bir şeyler ters gitti.",
  "error.tradingOff": "Burada işlem yapılamıyor.",
  "status.open": "Açık",
  "status.pending": "Başlamadı",
  "status.paused": "Durduruldu",
  "status.closed": "Kapandı",
  "status.resolved": "Sonuçlandı",
  "markets.title": "Marketler",
  "markets.search": "Market ara",
  "markets.searchPlaceholder": "Ara…",
  "markets.allCategories": "Tümü",
  "markets.categories": "Kategoriler",
  "markets.sort": "Sırala",
  "markets.sort.volume": "Hacim",
  "markets.sort.ending": "Yakında bitecek",
  "markets.sort.newest": "En yeni",
  "markets.filter.open": "Açık",
  "markets.filter.resolved": "Sonuçlanan",
  "markets.filter.all": "Tümü",
  "markets.status": "Durum",
  "markets.empty": "Henüz market yok.",
  "markets.noMatch": "Aramanıza uyan market yok.",
  "markets.volume": "Hacim",
  "markets.traders": "{n} kişi",
  "markets.ends": "Bitiş {when}",
  "markets.ended": "Bitti {when}",
  "markets.count": "{n} market",
  "markets.more": "+{n} daha",
  "market.chart": "Fiyat geçmişi",
  "market.chartEmpty": "Henüz fiyat geçmişi yok.",
  "market.chartSummary": "{outcome}: bu dönemde {from} seviyesinden {to} seviyesine",
  "market.period": "Dönem",
  "market.period.15m": "15dk",
  "market.period.1d": "1G",
  "market.period.1w": "1H",
  "market.period.1m": "1A",
  "market.period.1y": "1Y",
  "market.period.all": "Tümü",
  "market.outcomes": "Sonuçlar",
  "market.chance": "olasılık",
  "market.about": "Hakkında",
  "market.endTime": "Bitiş tarihi",
  "market.volume": "Hacim",
  "market.traders": "İşlem yapan",
  "market.winner": "Kazanan",
  "market.orderbook": "Emir defteri",
  "market.bids": "Alış",
  "market.asks": "Satış",
  "market.price": "Fiyat",
  "market.shares": "Pay",
  "market.bookEmpty": "Bekleyen emir yok.",
  "market.frozen": "Donduruldu",
  "market.recentTrades": "Son işlemler",
  "market.select": "Bir market seçin.",
  "trade.title": "İşlem",
  "trade.buy": "Al",
  "trade.sell": "Sat",
  "trade.outcome": "Sonuç",
  "trade.orderType": "Emir tipi",
  "trade.type.market": "Piyasa",
  "trade.type.limit": "Limit",
  "trade.type.stopLimit": "Stop limit",
  "trade.type.stopMarket": "Stop piyasa",
  "trade.amount": "Tutar ({unit})",
  "trade.shares": "Pay",
  "trade.limitPrice": "Limit fiyatı (%)",
  "trade.stopPrice": "Stop fiyatı (%)",
  "trade.advanced": "Gelişmiş",
  "trade.tif": "Geçerlilik",
  "trade.tif.gtc": "İptal edilene kadar",
  "trade.tif.ioc": "Hemen gerçekleş, kalanı iptal",
  "trade.tif.fok": "Tamamı ya da hiç",
  "trade.tif.gtd": "Tarihe kadar",
  "trade.expiresAt": "Bitiş zamanı",
  "trade.postOnly": "Yalnızca deftere yaz (hemen eşleşmesin)",
  "trade.slippage": "En fazla kayma (%)",
  "trade.available": "Kullanılabilir",
  "trade.max": "Tümü",
  "trade.price": "Fiyat",
  "trade.estShares": "Tahmini pay",
  "trade.estCost": "Tahmini tutar",
  "trade.estProceeds": "Tahmini gelir",
  "trade.payout": "Kazanırsa ödeme",
  "trade.youHold": "Elinizde {n} pay var",
  "trade.submit.buy": "{outcome} al",
  "trade.submit.sell": "{outcome} sat",
  "trade.submitting": "Emir gönderiliyor…",
  "trade.accepted": "Emir alındı.",
  "trade.acceptedPending": "Emir gönderildi. İşlenince portföyünüzde görünür.",
  "trade.rejected": "Emir reddedildi: {reason}",
  "trade.signIn": "İşlem yapmak için giriş yapın.",
  "trade.closed": "Bu market işleme açık değil.",
  "trade.frozenOutcome": "Bu sonuç donduruldu.",
  "trade.frozenUser": "Hesabınız şu an işlem yapamıyor.",
  "trade.stopHint.buy": "Fiyat stop fiyatına yükselince devreye girer.",
  "trade.stopHint.sell": "Fiyat stop fiyatına düşünce devreye girer.",
  "trade.v.amount": "Sıfırdan büyük bir tutar girin.",
  "trade.v.amountMin": "En küçük emir {min}.",
  "trade.v.balance": "Bakiye yetersiz.",
  "trade.v.shares": "Sıfırdan büyük bir pay sayısı girin.",
  "trade.v.sharesHeld": "Elinizde yalnızca {n} pay var.",
  "trade.v.price": "0 ile 100 arasında (ikisi hariç) bir fiyat girin.",
  "trade.v.stopLimit": "Alış stop limitte limit fiyatı stop fiyatına eşit ya da üstünde olmalı.",
  "trade.v.stopLimitSell": "Satış stop limitte limit fiyatı stop fiyatına eşit ya da altında olmalı.",
  "trade.v.expires": "Gelecekte bir zaman seçin.",
  "portfolio.title": "Portföy",
  "portfolio.balance": "Bakiye",
  "portfolio.available": "Kullanılabilir",
  "portfolio.locked": "Açık emirlerde",
  "portfolio.positionsValue": "Pozisyon değeri",
  "portfolio.positions": "Pozisyonlar",
  "portfolio.orders": "Açık emirler",
  "portfolio.market": "Market",
  "portfolio.outcome": "Sonuç",
  "portfolio.shares": "Pay",
  "portfolio.avgPrice": "Ort. fiyat",
  "portfolio.price": "Fiyat",
  "portfolio.value": "Değer",
  "portfolio.pnl": "K/Z",
  "portfolio.noPositions": "Açık pozisyon yok.",
  "portfolio.noOrders": "Açık emir yok.",
  "portfolio.signIn": "Portföyünüzü görmek için giriş yapın.",
  "portfolio.side": "Yön",
  "portfolio.type": "Tip",
  "portfolio.filled": "Gerçekleşen",
  "portfolio.created": "Verildi",
  "portfolio.cancel": "Emri iptal et",
  "portfolio.cancelConfirm": "Bu emir iptal edilsin mi?",
  "portfolio.cancelled": "Emir iptal edildi.",
  "portfolio.cancelledRefund": "Emir iptal edildi. {amount} bakiyenize döndü.",
  "portfolio.refresh": "Yenile",
  "portfolio.resolved": "Sonuçlandı",
  "portfolio.frozen": "Hesap donduruldu",
  "portfolio.ordersPartial": "Açık emirler burada listelenen marketler için gösterilir."
};
class Xt {
  constructor(t = {}) {
    this.dicts = { en: { ...$t }, tr: { ...Zt } };
    for (const [e, s] of Object.entries(t)) this.dicts[e] = { ...this.dicts[e] ?? {}, ...s };
  }
  /** "tr-TR" -> tr, unknown -> en. */
  language(t) {
    const e = t.toLowerCase();
    if (this.dicts[e]) return e;
    const s = e.split("-")[0] ?? "en";
    return this.dicts[s] ? s : "en";
  }
  t(t, e, s) {
    const i = this.dicts[this.language(t)]?.[e] ?? this.dicts.en?.[e] ?? $t[e] ?? e;
    return s ? i.replace(/\{(\w+)\}/g, (r, o) => o in s ? String(s[o]) : r) : i;
  }
}
const Qt = "https://stream.predyx.com", xt = /^pub_[0-9a-f]{24}$/, te = /^[0-9a-f-]{36}$/i;
class ee {
  constructor(t, e = {}) {
    this.api = t, this.o = e, this.subs = /* @__PURE__ */ new Map(), this.socket = null, this.modeListeners = /* @__PURE__ */ new Set(), this.onVisibility = () => {
      if (typeof document < "u" && !document.hidden) for (const s of this.subs.keys()) this.schedulePoll(s, 0);
    }, this.currentMode = this.idleMode, e.publishableKey && !xt.test(e.publishableKey) && console.warn("[predyx] publishableKey should look like pub_ followed by 24 hex characters"), typeof document < "u" && document.addEventListener("visibilitychange", this.onVisibility);
  }
  get canStream() {
    return !!this.o.io && !!this.o.publishableKey && xt.test(this.o.publishableKey);
  }
  get mode() {
    return this.currentMode;
  }
  onMode(t) {
    return this.modeListeners.add(t), () => this.modeListeners.delete(t);
  }
  /** Price snapshots for one market; returns an unsubscribe function. */
  subscribe(t, e, s = {}) {
    if (!te.test(t)) return () => {
    };
    let i = this.subs.get(t);
    const r = !i;
    return i || (i = { prices: /* @__PURE__ */ new Set(), trades: /* @__PURE__ */ new Set(), book: /* @__PURE__ */ new Set(), live: !1, timer: null }, this.subs.set(t, i)), i.prices.add(e), s.onTrade && i.trades.add(s.onTrade), s.onBook && i.book.add(s.onBook), r && (this.canStream && (this.ensureSocket(), this.socket?.connected && this.join(t)), this.schedulePoll(t, this.o.pollMs ?? 1e4)), () => {
      const o = this.subs.get(t);
      o && (o.prices.delete(e), s.onTrade && o.trades.delete(s.onTrade), s.onBook && o.book.delete(s.onBook), o.prices.size === 0 && o.trades.size === 0 && o.book.size === 0 && (o.timer && clearTimeout(o.timer), this.subs.delete(t), o.live && this.socket?.emit("unsubscribe", { marketId: t }), this.subs.size === 0 && this.closeSocket()));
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
    const t = (this.o.url || Qt).replace(/\/+$/, ""), e = this.o.io(`${t}/partner`, {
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
            const o = await this.api.prices(t), n = this.subs.get(t);
            n && !n.live && n.prices.forEach((c) => c(o));
          } catch {
          }
        this.schedulePoll(t, s);
      }
    }, e));
  }
}
const Bt = 12, se = 8;
function Y(a, t) {
  const e = typeof a == "number" ? ie(a) : a.trim(), s = /^(\d{1,18})(?:\.(\d{1,18}))?$/.exec(e);
  if (!s) throw new Error(`${t} must be a non-negative decimal`);
  const i = s[2] ?? "";
  return { n: BigInt(s[1] + i), scale: i.length };
}
function ie(a) {
  if (!Number.isFinite(a) || a < 0) throw new Error("rate must be a non-negative finite number");
  return a.toFixed(Bt).replace(/\.?0+$/, "");
}
function at(a, t, e) {
  let s = a, i = t;
  i > e && (s = s / 10n ** BigInt(i - e), i = e);
  const r = s.toString().padStart(i + 1, "0"), o = r.slice(0, r.length - i), n = i ? r.slice(r.length - i).replace(/0+$/, "") : "";
  return n ? `${o}.${n}` : o;
}
class re {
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
    const e = await this.rate(), s = Y(t, "amount"), i = Y(e, "rate");
    return { amountSats: (s.n * i.n / 10n ** BigInt(s.scale + i.scale)).toString(), display: { unit: this.code, amount: at(s.n, s.scale, se), satsPerUnit: e } };
  }
  /** Sats -> the unit, rounded down to the unit's decimals. */
  async fromSats(t) {
    const e = await this.rate(), s = BigInt(typeof t == "number" ? Math.trunc(t) : t), i = Y(e, "rate"), r = s * 10n ** BigInt(i.scale + this.decimals) / i.n;
    return at(r, this.decimals, this.decimals);
  }
  checkRate(t) {
    const e = Y(t, "satsPerUnit");
    if (e.n === 0n) throw new Error("satsPerUnit must be positive");
    return at(e.n, e.scale, Bt);
  }
}
const Lt = 1n, ae = /^(-)?(\d+)(?:\.(\d+))?$/;
function G(a) {
  const t = ae.exec(a.trim());
  if (!t) throw new Error(`not a decimal: ${a}`);
  const e = t[3] ?? "", s = BigInt((t[2] ?? "0") + e);
  return { n: t[1] ? -s : s, scale: e.length };
}
function Dt(a, t) {
  const e = a < 0n, s = (e ? -a : a).toString().padStart(t + 1, "0"), i = s.slice(0, s.length - t), r = t ? `.${s.slice(s.length - t)}` : "";
  return `${e ? "-" : ""}${i}${r}`;
}
class T {
  constructor(t = {}) {
    const e = (t.code ?? "SAT").toUpperCase();
    this.isSats = e === "SAT" || e === "SATS", this.code = this.isSats ? "SAT" : e, this.du = new re({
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
    const s = G(this.rateStr), i = e < 0n, r = (i ? -e : e) * 10n ** BigInt(s.scale + this.decimals) / s.n;
    return Dt(i ? -r : r, this.decimals);
  }
  /**
   * Same rule as toSats, synchronous, for live form validation and estimates. Null if the input
   * is not a non-negative decimal or the rate is not loaded. Orders use the SDK's toSats.
   */
  toSatsSync(t) {
    const e = t.trim();
    if (!/^\d+(\.\d+)?$/.test(e) || this.rateStr === null) return null;
    const s = G(e), i = G(this.rateStr);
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
    return !Number.isFinite(t) || !Number.isFinite(e) || t <= 0 || e <= 0 ? 0n : BigInt(Math.round(t * 1e6)) * BigInt(Math.round(e * 1e6)) * Lt / 1000000000000n;
  }
}
let E = {}, S = null, oe = 0;
const nt = /* @__PURE__ */ new Set();
function ne() {
  return (typeof document < "u" ? document.documentElement.lang : "") || "en";
}
function Rt(a, t) {
  const e = a.api instanceof kt ? a.api : new kt({ ...a.api ?? {}, baseUrl: a.baseUrl ?? a.api?.baseUrl });
  return t?.feed.close(), {
    api: e,
    unit: new T(a.unit),
    i18n: new Xt(a.strings),
    feed: new ee(e, a.stream),
    locale: a.locale ?? ne(),
    theme: a.theme ?? null,
    minTradeSats: BigInt(Math.max(1, Math.floor(a.minTradeSats ?? 100))),
    priceFormat: a.priceFormat === "cents" ? "cents" : "percent",
    version: ++oe
  };
}
function le(a) {
  return E = {
    ...E,
    ...a,
    strings: a.strings ? { ...E.strings ?? {}, ...a.strings } : E.strings
  }, S = Rt(E, S), nt.forEach((t) => t(S)), S;
}
function wt() {
  return S || (S = Rt(E, null)), S;
}
function ce(a) {
  return nt.add(a), () => nt.delete(a);
}
function Ge() {
  S?.feed.close(), E = {}, S = null;
}
const St = /* @__PURE__ */ new Map();
function N(a, t = {}) {
  const e = `${a}|${JSON.stringify(t)}`;
  let s = St.get(e);
  return s || (s = new Intl.NumberFormat(a, t), St.set(e, s)), s;
}
function de(a) {
  return N(a).formatToParts(1.5).find((t) => t.type === "decimal")?.value ?? ".";
}
function he(a, t, e = {}) {
  const { n: s, scale: i } = G(a), r = e.maxDecimals ?? i;
  let o = s, n = i;
  n > r && (o = o / 10n ** BigInt(n - r), n = r);
  const c = Dt(o, n), d = c.startsWith("-"), [p = "0", u = ""] = (d ? c.slice(1) : c).split(".");
  let m = u.replace(/0+$/, "");
  const b = e.minDecimals ?? 0;
  m.length < b && (m = m.padEnd(b, "0"));
  const y = N(t).format(BigInt(p)), f = /^0*$/.test(p) && /^0*$/.test(m);
  return `${d && !f ? "−" : ""}${y}${m ? de(t) + m : ""}`;
}
function pe(a, t, e, s = {}) {
  const i = t.fromSats(a);
  let r;
  s.compact && Math.abs(Number(i)) >= 1e4 ? r = N(e, { notation: "compact", maximumFractionDigits: 1 }).format(Number(i)) : r = he(i, e, { minDecimals: t.decimals, maxDecimals: t.decimals });
  const o = s.signed && /[1-9]/.test(i) && !i.startsWith("-") ? "+" : "";
  if (t.isSats) return `${o}${r} ${s.satsLabel ?? "sats"}`;
  const n = t.symbol ?? t.code;
  if (t.position === "prefix") {
    const c = r.startsWith("−");
    return `${c ? "−" : o}${n}${t.symbol ? "" : " "}${c ? r.slice(1) : r}`;
  }
  return `${o}${r} ${n}`;
}
function lt(a, t, e = "percent") {
  if (a == null || !Number.isFinite(a)) return "—";
  const s = a * 100, i = s > 0 && s < 1 || s > 99 && s < 100 ? 1 : 0;
  return e === "cents" ? `${N(t, { minimumFractionDigits: 0, maximumFractionDigits: i }).format(s)}¢` : N(t, { style: "percent", minimumFractionDigits: 0, maximumFractionDigits: i }).format(a);
}
function ue(a, t) {
  return a == null || !Number.isFinite(a) ? "—" : N(t, { maximumFractionDigits: 2 }).format(a);
}
function me(a, t, e = !1) {
  if (!a) return "—";
  const s = new Date(a);
  return Number.isNaN(s.getTime()) ? "—" : new Intl.DateTimeFormat(t, e ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(s);
}
function fe(a, t, e = Date.now()) {
  if (!a) return "—";
  const s = new Date(a).getTime();
  if (Number.isNaN(s)) return "—";
  const i = (s - e) / 1e3, r = new Intl.RelativeTimeFormat(t, { numeric: "auto" }), o = Math.abs(i);
  return o < 3600 ? r.format(Math.round(i / 60), "minute") : o < 86400 ? r.format(Math.round(i / 3600), "hour") : o < 86400 * 45 ? r.format(Math.round(i / 86400), "day") : o < 86400 * 365 ? r.format(Math.round(i / (86400 * 30)), "month") : r.format(Math.round(i / (86400 * 365)), "year");
}
function O(a) {
  const t = a.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const e = Number(t) / 100;
  return e > 0 && e < 1 ? Math.round(e * 1e4) / 1e4 : null;
}
const ge = {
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
function Ft(a) {
  if (!a) return null;
  const t = a.trim();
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
const _t = /^[#(),.%\w\s"'-]{1,200}$/;
function be(a) {
  const t = {};
  for (const [e, s] of Object.entries(ge)) {
    const i = a[e];
    typeof i == "string" && _t.test(i) && !/url\s*\(/i.test(i) && (t[s] = i);
  }
  return (a.chart ?? []).slice(0, 8).forEach((e, s) => {
    typeof e == "string" && _t.test(e) && (t[`--predyx-chart-${s + 1}`] = e);
  }), t;
}
function ye(a) {
  return a ? typeof a == "string" ? a : a.mode ?? "light" : "light";
}
const ve = /* @__PURE__ */ new Set(["filled", "cancelled", "canceled", "rejected", "expired", "failed", "settled", "completed"]), ke = (a) => a.type !== "market" && !ve.has(a.status.toLowerCase());
const Z = globalThis, ht = Z.ShadowRoot && (Z.ShadyCSS === void 0 || Z.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, pt = /* @__PURE__ */ Symbol(), It = /* @__PURE__ */ new WeakMap();
let Ht = class {
  constructor(t, e, s) {
    if (this._$cssResult$ = !0, s !== pt) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = e;
  }
  get styleSheet() {
    let t = this.o;
    const e = this.t;
    if (ht && t === void 0) {
      const s = e !== void 0 && e.length === 1;
      s && (t = It.get(e)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), s && It.set(e, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const $e = (a) => new Ht(typeof a == "string" ? a : a + "", void 0, pt), C = (a, ...t) => {
  const e = a.length === 1 ? a[0] : t.reduce((s, i, r) => s + ((o) => {
    if (o._$cssResult$ === !0) return o.cssText;
    if (typeof o == "number") return o;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + o + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + a[r + 1], a[0]);
  return new Ht(e, a, pt);
}, xe = (a, t) => {
  if (ht) a.adoptedStyleSheets = t.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
  else for (const e of t) {
    const s = document.createElement("style"), i = Z.litNonce;
    i !== void 0 && s.setAttribute("nonce", i), s.textContent = e.cssText, a.appendChild(s);
  }
}, At = ht ? (a) => a : (a) => a instanceof CSSStyleSheet ? ((t) => {
  let e = "";
  for (const s of t.cssRules) e += s.cssText;
  return $e(e);
})(a) : a;
const { is: we, defineProperty: Se, getOwnPropertyDescriptor: _e, getOwnPropertyNames: Ie, getOwnPropertySymbols: Ae, getPrototypeOf: Ee } = Object, tt = globalThis, Et = tt.trustedTypes, Te = Et ? Et.emptyScript : "", Me = tt.reactiveElementPolyfillSupport, j = (a, t) => a, ct = { toAttribute(a, t) {
  switch (t) {
    case Boolean:
      a = a ? Te : null;
      break;
    case Object:
    case Array:
      a = a == null ? a : JSON.stringify(a);
  }
  return a;
}, fromAttribute(a, t) {
  let e = a;
  switch (t) {
    case Boolean:
      e = a !== null;
      break;
    case Number:
      e = a === null ? null : Number(a);
      break;
    case Object:
    case Array:
      try {
        e = JSON.parse(a);
      } catch {
        e = null;
      }
  }
  return e;
} }, jt = (a, t) => !we(a, t), Tt = { attribute: !0, type: String, converter: ct, reflect: !1, useDefault: !1, hasChanged: jt };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), tt.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let z = class extends HTMLElement {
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
    const { get: i, set: r } = _e(this.prototype, t) ?? { get() {
      return this[e];
    }, set(o) {
      this[e] = o;
    } };
    return { get: i, set(o) {
      const n = i?.call(this);
      r?.call(this, o), this.requestUpdate(t, n, s);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? Tt;
  }
  static _$Ei() {
    if (this.hasOwnProperty(j("elementProperties"))) return;
    const t = Ee(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(j("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(j("properties"))) {
      const e = this.properties, s = [...Ie(e), ...Ae(e)];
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
      for (const i of s) e.unshift(At(i));
    } else t !== void 0 && e.push(At(t));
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
      const r = (s.converter?.toAttribute !== void 0 ? s.converter : ct).toAttribute(e, s.type);
      this._$Em = t, r == null ? this.removeAttribute(i) : this.setAttribute(i, r), this._$Em = null;
    }
  }
  _$AK(t, e) {
    const s = this.constructor, i = s._$Eh.get(t);
    if (i !== void 0 && this._$Em !== i) {
      const r = s.getPropertyOptions(i), o = typeof r.converter == "function" ? { fromAttribute: r.converter } : r.converter?.fromAttribute !== void 0 ? r.converter : ct;
      this._$Em = i;
      const n = o.fromAttribute(e, r.type);
      this[i] = n ?? this._$Ej?.get(i) ?? n, this._$Em = null;
    }
  }
  requestUpdate(t, e, s, i = !1, r) {
    if (t !== void 0) {
      const o = this.constructor;
      if (i === !1 && (r = this[t]), s ??= o.getPropertyOptions(t), !((s.hasChanged ?? jt)(r, e) || s.useDefault && s.reflect && r === this._$Ej?.get(t) && !this.hasAttribute(o._$Eu(t, s)))) return;
      this.C(t, e, s);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(t, e, { useDefault: s, reflect: i, wrapped: r }, o) {
    s && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t) && (this._$Ej.set(t, o ?? e ?? this[t]), r !== !0 || o !== void 0) || (this._$AL.has(t) || (this.hasUpdated || s || (e = void 0), this._$AL.set(t, e)), i === !0 && this._$Em !== t && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t));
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
        const { wrapped: o } = r, n = this[i];
        o !== !0 || this._$AL.has(i) || n === void 0 || this.C(i, void 0, r, n);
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
z.elementStyles = [], z.shadowRootOptions = { mode: "open" }, z[j("elementProperties")] = /* @__PURE__ */ new Map(), z[j("finalized")] = /* @__PURE__ */ new Map(), Me?.({ ReactiveElement: z }), (tt.reactiveElementVersions ??= []).push("2.1.2");
const ut = globalThis, Mt = (a) => a, Q = ut.trustedTypes, Pt = Q ? Q.createPolicy("lit-html", { createHTML: (a) => a }) : void 0, qt = "$lit$", _ = `lit$${Math.random().toFixed(9).slice(2)}$`, Kt = "?" + _, Pe = `<${Kt}>`, P = document, q = () => P.createComment(""), K = (a) => a === null || typeof a != "object" && typeof a != "function", mt = Array.isArray, Ce = (a) => mt(a) || typeof a?.[Symbol.iterator] == "function", ot = `[ 	
\f\r]`, R = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, Ct = /-->/g, Ot = />/g, I = RegExp(`>|${ot}(?:([^\\s"'>=/]+)(${ot}*=${ot}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), zt = /'/g, Ut = /"/g, Vt = /^(?:script|style|textarea|title)$/i, Wt = (a) => (t, ...e) => ({ _$litType$: a, strings: t, values: e }), l = Wt(1), F = Wt(2), B = /* @__PURE__ */ Symbol.for("lit-noChange"), h = /* @__PURE__ */ Symbol.for("lit-nothing"), Nt = /* @__PURE__ */ new WeakMap(), M = P.createTreeWalker(P, 129);
function Yt(a, t) {
  if (!mt(a) || !a.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return Pt !== void 0 ? Pt.createHTML(t) : t;
}
const Oe = (a, t) => {
  const e = a.length - 1, s = [];
  let i, r = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", o = R;
  for (let n = 0; n < e; n++) {
    const c = a[n];
    let d, p, u = -1, m = 0;
    for (; m < c.length && (o.lastIndex = m, p = o.exec(c), p !== null); ) m = o.lastIndex, o === R ? p[1] === "!--" ? o = Ct : p[1] !== void 0 ? o = Ot : p[2] !== void 0 ? (Vt.test(p[2]) && (i = RegExp("</" + p[2], "g")), o = I) : p[3] !== void 0 && (o = I) : o === I ? p[0] === ">" ? (o = i ?? R, u = -1) : p[1] === void 0 ? u = -2 : (u = o.lastIndex - p[2].length, d = p[1], o = p[3] === void 0 ? I : p[3] === '"' ? Ut : zt) : o === Ut || o === zt ? o = I : o === Ct || o === Ot ? o = R : (o = I, i = void 0);
    const b = o === I && a[n + 1].startsWith("/>") ? " " : "";
    r += o === R ? c + Pe : u >= 0 ? (s.push(d), c.slice(0, u) + qt + c.slice(u) + _ + b) : c + _ + (u === -2 ? n : b);
  }
  return [Yt(a, r + (a[e] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), s];
};
class V {
  constructor({ strings: t, _$litType$: e }, s) {
    let i;
    this.parts = [];
    let r = 0, o = 0;
    const n = t.length - 1, c = this.parts, [d, p] = Oe(t, e);
    if (this.el = V.createElement(d, s), M.currentNode = this.el.content, e === 2 || e === 3) {
      const u = this.el.content.firstChild;
      u.replaceWith(...u.childNodes);
    }
    for (; (i = M.nextNode()) !== null && c.length < n; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const u of i.getAttributeNames()) if (u.endsWith(qt)) {
          const m = p[o++], b = i.getAttribute(u).split(_), y = /([.?@])?(.*)/.exec(m);
          c.push({ type: 1, index: r, name: y[2], strings: b, ctor: y[1] === "." ? Ue : y[1] === "?" ? Ne : y[1] === "@" ? Be : et }), i.removeAttribute(u);
        } else u.startsWith(_) && (c.push({ type: 6, index: r }), i.removeAttribute(u));
        if (Vt.test(i.tagName)) {
          const u = i.textContent.split(_), m = u.length - 1;
          if (m > 0) {
            i.textContent = Q ? Q.emptyScript : "";
            for (let b = 0; b < m; b++) i.append(u[b], q()), M.nextNode(), c.push({ type: 2, index: ++r });
            i.append(u[m], q());
          }
        }
      } else if (i.nodeType === 8) if (i.data === Kt) c.push({ type: 2, index: r });
      else {
        let u = -1;
        for (; (u = i.data.indexOf(_, u + 1)) !== -1; ) c.push({ type: 7, index: r }), u += _.length - 1;
      }
      r++;
    }
  }
  static createElement(t, e) {
    const s = P.createElement("template");
    return s.innerHTML = t, s;
  }
}
function L(a, t, e = a, s) {
  if (t === B) return t;
  let i = s !== void 0 ? e._$Co?.[s] : e._$Cl;
  const r = K(t) ? void 0 : t._$litDirective$;
  return i?.constructor !== r && (i?._$AO?.(!1), r === void 0 ? i = void 0 : (i = new r(a), i._$AT(a, e, s)), s !== void 0 ? (e._$Co ??= [])[s] = i : e._$Cl = i), i !== void 0 && (t = L(a, i._$AS(a, t.values), i, s)), t;
}
class ze {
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
    const { el: { content: e }, parts: s } = this._$AD, i = (t?.creationScope ?? P).importNode(e, !0);
    M.currentNode = i;
    let r = M.nextNode(), o = 0, n = 0, c = s[0];
    for (; c !== void 0; ) {
      if (o === c.index) {
        let d;
        c.type === 2 ? d = new W(r, r.nextSibling, this, t) : c.type === 1 ? d = new c.ctor(r, c.name, c.strings, this, t) : c.type === 6 && (d = new Le(r, this, t)), this._$AV.push(d), c = s[++n];
      }
      o !== c?.index && (r = M.nextNode(), o++);
    }
    return M.currentNode = P, i;
  }
  p(t) {
    let e = 0;
    for (const s of this._$AV) s !== void 0 && (s.strings !== void 0 ? (s._$AI(t, s, e), e += s.strings.length - 2) : s._$AI(t[e])), e++;
  }
}
class W {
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
    t = L(this, t, e), K(t) ? t === h || t == null || t === "" ? (this._$AH !== h && this._$AR(), this._$AH = h) : t !== this._$AH && t !== B && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : Ce(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== h && K(this._$AH) ? this._$AA.nextSibling.data = t : this.T(P.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: e, _$litType$: s } = t, i = typeof s == "number" ? this._$AC(t) : (s.el === void 0 && (s.el = V.createElement(Yt(s.h, s.h[0]), this.options)), s);
    if (this._$AH?._$AD === i) this._$AH.p(e);
    else {
      const r = new ze(i, this), o = r.u(this.options);
      r.p(e), this.T(o), this._$AH = r;
    }
  }
  _$AC(t) {
    let e = Nt.get(t.strings);
    return e === void 0 && Nt.set(t.strings, e = new V(t)), e;
  }
  k(t) {
    mt(this._$AH) || (this._$AH = [], this._$AR());
    const e = this._$AH;
    let s, i = 0;
    for (const r of t) i === e.length ? e.push(s = new W(this.O(q()), this.O(q()), this, this.options)) : s = e[i], s._$AI(r), i++;
    i < e.length && (this._$AR(s && s._$AB.nextSibling, i), e.length = i);
  }
  _$AR(t = this._$AA.nextSibling, e) {
    for (this._$AP?.(!1, !0, e); t !== this._$AB; ) {
      const s = Mt(t).nextSibling;
      Mt(t).remove(), t = s;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
let et = class {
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
    let o = !1;
    if (r === void 0) t = L(this, t, e, 0), o = !K(t) || t !== this._$AH && t !== B, o && (this._$AH = t);
    else {
      const n = t;
      let c, d;
      for (t = r[0], c = 0; c < r.length - 1; c++) d = L(this, n[s + c], e, c), d === B && (d = this._$AH[c]), o ||= !K(d) || d !== this._$AH[c], d === h ? t = h : t !== h && (t += (d ?? "") + r[c + 1]), this._$AH[c] = d;
    }
    o && !i && this.j(t);
  }
  j(t) {
    t === h ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
};
class Ue extends et {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === h ? void 0 : t;
  }
}
class Ne extends et {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== h);
  }
}
class Be extends et {
  constructor(t, e, s, i, r) {
    super(t, e, s, i, r), this.type = 5;
  }
  _$AI(t, e = this) {
    if ((t = L(this, t, e, 0) ?? h) === B) return;
    const s = this._$AH, i = t === h && s !== h || t.capture !== s.capture || t.once !== s.once || t.passive !== s.passive, r = t !== h && (s === h || i);
    i && this.element.removeEventListener(this.name, this, s), r && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Le {
  constructor(t, e, s) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = e, this.options = s;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    L(this, t);
  }
}
const De = ut.litHtmlPolyfillSupport;
De?.(V, W), (ut.litHtmlVersions ??= []).push("3.3.3");
const Re = (a, t, e) => {
  const s = e?.renderBefore ?? t;
  let i = s._$litPart$;
  if (i === void 0) {
    const r = e?.renderBefore ?? null;
    s._$litPart$ = i = new W(t.insertBefore(q(), r), r, void 0, e ?? {});
  }
  return i._$AI(a), i;
};
const ft = globalThis;
class U extends z {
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
    return B;
  }
}
U._$litElement$ = !0, U.finalized = !0, ft.litElementHydrateSupport?.({ LitElement: U });
const Fe = ft.litElementPolyfillSupport;
Fe?.({ LitElement: U });
(ft.litElementVersions ??= []).push("4.2.2");
const st = C`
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
`, it = C`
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
`, dt = (a) => `var(--predyx-chart-${a % 8 + 1}, var(--_c${a % 8 + 1}))`;
class rt extends U {
  constructor() {
    super(...arguments), this.kit = wt(), this.offKit = null, this.appliedVars = [], this.unitError = !1;
  }
  static {
    this.properties = {
      locale: { type: String },
      theme: {
        // Attribute: "light" | "dark" | "auto" | JSON. Property: the same or a theme object.
        converter: { fromAttribute: (t) => Ft(t) }
      }
    };
  }
  connectedCallback() {
    super.connectedCallback(), this.kit = wt(), this.offKit = ce((t) => {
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
      for (const [i, r] of Object.entries(be(e)))
        this.style.setProperty(i, r), this.appliedVars.push(i);
  }
  // ------------------------------------------------------------------ helpers for subclasses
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
      return pe(t, this.kit.unit, this.loc, { satsLabel: this.t("common.sats"), ...e });
    } catch {
      return "—";
    }
  }
  price(t) {
    return lt(t, this.loc, this.kit.priceFormat);
  }
  shares(t) {
    return ue(t, this.loc);
  }
  date(t, e = !1) {
    return me(t, this.loc, e);
  }
  relative(t) {
    return fe(t, this.loc);
  }
  statusLabel(t) {
    return this.t(`status.${t}`);
  }
  /** Dispatches `predyx-<name>`; returns false if a listener called preventDefault(). */
  emit(t, e, s = !1) {
    return this.dispatchEvent(new CustomEvent(`predyx-${t}`, { detail: e, bubbles: !0, composed: !0, cancelable: s }));
  }
  errorText(t) {
    if (t instanceof v) {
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
      ${e ? l`<button class="btn sm" @click=${e}>${this.t("common.retry")}</button>` : h}
    </div>`;
  }
  renderStatus(t) {
    return l`<span class="badge ${t}" part="status"><span class="dot" aria-hidden="true"></span>${this.statusLabel(t)}</span>`;
  }
}
async function X(a, t, e) {
  const s = new Array(a.length);
  let i = 0;
  const r = async () => {
    for (; i < a.length; ) {
      const o = i++;
      try {
        s[o] = { status: "fulfilled", value: await e(a[o]) };
      } catch (n) {
        s[o] = { status: "rejected", reason: n };
      }
    }
  };
  return await Promise.all(Array.from({ length: Math.min(t, a.length) }, r)), s;
}
function D(a, t) {
  typeof customElements < "u" && !customElements.get(a) && customElements.define(a, t);
}
class He extends rt {
  constructor() {
    super(), this.seq = 0, this.status = "open", this.sort = "volume", this.limit = 50, this.noSearch = !1, this.noFilters = !1, this.query = "", this.category = null, this.list = { state: "idle" }, this.prices = /* @__PURE__ */ new Map(), this.moreLoading = !1;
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
      query: { state: !0 },
      category: { state: !0 },
      list: { state: !0 },
      prices: { state: !0 },
      moreLoading: { state: !0 }
    };
  }
  static {
    this.styles = [
      st,
      it,
      C`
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
      const e = await this.kit.api.markets({ status: this.status, limit: this.limit });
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
      const e = await this.kit.api.markets({ status: this.status, limit: this.limit, cursor: this.list.data.nextCursor });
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
    await X(t.filter((s) => s.status !== "resolved"), 4, async (s) => {
      const i = await this.kit.api.prices(s.marketId);
      e === this.seq && (this.prices = new Map(this.prices).set(s.marketId, i));
    });
  }
  visible(t) {
    const e = this.query.trim().toLocaleLowerCase(this.loc), s = t.filter(
      (r) => (
        // The status filter is also applied here, in case a backend ignores it.
        (this.status === "all" || this.status === "resolved" == (r.status === "resolved")) && (!this.category || r.categories.includes(this.category)) && (!e || r.title.toLocaleLowerCase(this.loc).includes(e) || r.outcomes.some((o) => o.title.toLocaleLowerCase(this.loc).includes(e)))
      )
    ), i = (r) => r.endTime ? new Date(r.endTime).getTime() : 1 / 0;
    return this.sort === "volume" ? s.sort((r, o) => BigInt(o.volumeSats || "0") > BigInt(r.volumeSats || "0") ? 1 : BigInt(o.volumeSats || "0") < BigInt(r.volumeSats || "0") ? -1 : 0) : this.sort === "ending" ? s.sort((r, o) => i(r) - i(o)) : s.sort((r, o) => new Date(o.createdAt).getTime() - new Date(r.createdAt).getTime()), s;
  }
  select(t, e) {
    this.emit("market-select", { marketId: e.marketId, market: e }, !0) || t.preventDefault();
  }
  render() {
    const t = this.list.state === "ready" ? this.list.data : null, e = t ? [...new Set(t.markets.flatMap((i) => i.categories))].sort() : [], s = t ? this.visible(t.markets) : [];
    return l`
      <section part="root" aria-labelledby="h" aria-busy=${this.list.state === "loading" ? "true" : "false"}>
        <header>
          <div class="title">
            <slot name="logo"></slot>
            <h2 id="h">${this.heading ?? this.t("markets.title")}</h2>
            ${t ? l`<span class="muted small" aria-live="polite">${this.t("markets.count", { n: s.length })}</span>` : h}
            <slot name="actions"></slot>
          </div>
          ${this.noSearch && this.noFilters ? h : l`<div class="controls">
                ${this.noSearch ? l`<span></span>` : l`<div class="search">
                      <label class="sr-only" for="q">${this.t("markets.search")}</label>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
                      <input id="q" class="input" type="search" part="search" placeholder=${this.t("markets.searchPlaceholder")} .value=${this.query} @input=${(i) => this.query = i.target.value} />
                    </div>`}
                ${this.noFilters ? h : l`<div class="field">
                      <label class="sr-only" for="sort">${this.t("markets.sort")}</label>
                      <select id="sort" class="input" .value=${this.sort} @change=${(i) => this.sort = i.target.value}>
                        ${["volume", "ending", "newest"].map((i) => l`<option value=${i} ?selected=${this.sort === i}>${this.t(`markets.sort.${i}`)}</option>`)}
                      </select>
                    </div>`}
              </div>`}
          ${this.noFilters ? h : l`<div class="filters">
                <div class="tabs" role="group" aria-label=${this.t("markets.status")}>
                  ${["open", "resolved", "all"].map(
      (i) => l`<button type="button" aria-pressed=${this.status === i ? "true" : "false"} @click=${() => this.status = i}>${this.t(`markets.filter.${i}`)}</button>`
    )}
                </div>
                ${e.length > 1 ? l`<div class="chips" role="group" aria-label=${this.t("markets.categories")}>
                      <button type="button" class="chip" aria-pressed=${this.category === null ? "true" : "false"} @click=${() => this.category = null}>${this.t("markets.allCategories")}</button>
                      ${e.map((i) => l`<button type="button" class="chip" aria-pressed=${this.category === i ? "true" : "false"} @click=${() => this.category = this.category === i ? null : i}>${i}</button>`)}
                    </div>` : h}
              </div>`}
        </header>
        ${this.renderBody(t, s)}
      </section>
    `;
  }
  renderBody(t, e) {
    return this.list.state === "loading" || this.list.state === "idle" ? l`<ul aria-hidden="true">${Array.from({ length: 6 }, () => l`<li><div class="skeleton sk"></div></li>`)}</ul><span class="sr-only" role="status">${this.t("common.loading")}</span>` : this.list.state === "error" ? this.renderError(this.list.error, () => {
      this.load();
    }) : !t || t.markets.length === 0 ? l`<div class="state" part="empty"><p>${this.t("markets.empty")}</p></div>` : e.length === 0 ? l`<div class="state" part="empty"><p>${this.t("markets.noMatch")}</p></div>` : l`
      <ul part="list">
        ${e.map((s) => l`<li>${this.renderCard(s)}</li>`)}
      </ul>
      ${t.nextCursor && !this.query && !this.category ? l`<div class="more"><button class="btn" ?disabled=${this.moreLoading} @click=${() => {
      this.loadMore();
    }}>${this.moreLoading ? this.t("common.loading") : this.t("common.loadMore")}</button></div>` : h}
    `;
  }
  renderCard(t) {
    const e = this.prices.get(t.marketId), s = (d) => e?.outcomes.find((p) => p.outcomeId === d)?.price ?? null;
    let i = t.outcomes.map((d, p) => ({ o: d, i: p, price: s(d.outcomeId) }));
    t.type === "multiple" && (i = [...i].sort((d, p) => (p.price ?? -1) - (d.price ?? -1)));
    const r = i.slice(0, t.type === "multiple" ? 3 : 2), o = i.length - r.length, n = t.endTime && new Date(t.endTime).getTime() < Date.now(), c = l`
      <div class="m-head">
        ${t.imageUrl ? l`<img class="m-img" src=${t.imageUrl} alt="" loading="lazy" />` : h}
        <div class="row between wrap" style="align-items:start">
          ${this.renderTitleLink(t)}
          ${t.status !== "open" ? this.renderStatus(t.status) : h}
        </div>
      </div>
      <div class="oc">
        ${r.map(
      ({ o: d, i: p, price: u }) => l`<div class="oc-row">
            <span class="oc-name ${t.winningOutcomeId === d.outcomeId ? "win" : ""}">${d.title}</span>
            <span class="num" style="font-weight:650">${t.status === "resolved" ? t.winningOutcomeId === d.outcomeId ? "✓" : "" : this.price(u)}</span>
            ${t.status !== "resolved" ? l`<span class="bar" aria-hidden="true"><span style="width:${Math.round((u ?? 0) * 100)}%;background:${dt(p)}"></span></span>` : h}
          </div>`
    )}
        ${o > 0 ? l`<span class="muted small">${this.t("markets.more", { n: o })}</span>` : h}
      </div>
      <div class="meta">
        <span>${this.t("markets.volume")}: <span class="num">${this.money(t.volumeSats, { compact: !0 })}</span></span>
        <span>${this.t("markets.traders", { n: t.traderCount })}</span>
        ${t.endTime ? l`<span>${this.t(n ? "markets.ended" : "markets.ends", { when: this.relative(t.endTime) })}</span>` : h}
      </div>
    `;
    return l`<article class="card m" part="market">${c}</article>`;
  }
  /** The title is the one interactive element; its ::after covers the card (one tab stop, short name). */
  renderTitleLink(t) {
    if (this.href) {
      const e = this.href.replace("{id}", encodeURIComponent(t.marketId));
      return l`<a class="m-title m-link" part="market-title" href=${e} @click=${(s) => this.select(s, t)}>${t.title}</a>`;
    }
    return l`<button type="button" class="m-title m-link" part="market-title" @click=${(e) => this.select(e, t)}>${t.title}</button>`;
  }
}
D("predyx-markets", He);
const H = 220, $ = { top: 12, right: 44, bottom: 24, left: 8 };
class je extends U {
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
    this.styles = C`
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
      height: ${H}px;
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
    const t = this.series.filter((g) => g.points.length > 0);
    if (!t.length) return l`<div class="empty" role="img" aria-label=${this.emptyText}>${this.emptyText}</div>`;
    const e = Math.max(240, this.width), s = this.times(), i = s[0], r = s.at(-1);
    let o = 1, n = 0;
    for (const g of t) for (const k of g.points)
      o = Math.min(o, k.p), n = Math.max(n, k.p);
    o = Math.max(0, Math.floor((o - 0.05) * 20) / 20), n = Math.min(1, Math.ceil((n + 0.05) * 20) / 20), n - o < 0.1 && (n = Math.min(1, o + 0.1), o = Math.max(0, n - 0.1));
    const c = e - $.left - $.right, d = H - $.top - $.bottom, p = (g) => $.left + (r === i ? c : (g - i) / (r - i) * c), u = (g) => $.top + (1 - (g - o) / (n - o)) * d, m = [0, 0.25, 0.5, 0.75, 1].map((g) => o + (n - o) * g), b = r - i, y = new Intl.DateTimeFormat(this.locale, b < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : b < 400 * 86400 ? { month: "short", day: "numeric" } : { year: "numeric", month: "short" }), f = b > 0 ? [0, 1 / 3, 2 / 3, 1].map((g) => i + b * g) : [i], x = this.cursor, w = x !== null ? s[Math.max(0, Math.min(s.length - 1, x))] : void 0, Jt = (g) => {
      let k = "";
      return g.points.forEach((gt, Gt) => {
        const bt = p(gt.t).toFixed(1), yt = u(gt.p).toFixed(1);
        Gt === 0 ? k += `M${bt},${yt}` : k += `H${bt}V${yt}`;
      }), g.points.at(-1).t < r && (k += `H${p(r).toFixed(1)}`), k;
    };
    return l`
      <svg
        viewBox="0 0 ${e} ${H}"
        role="img"
        tabindex="0"
        aria-label=${this.label}
        @pointermove=${(g) => this.onPointer(g, e, s, p)}
        @pointerleave=${() => this.cursor = null}
        @keydown=${(g) => this.onKey(g, s.length)}
        @blur=${() => this.cursor = null}
      >
        ${m.map(
      (g) => F`<line class="grid" x1=${$.left} x2=${e - $.right} y1=${u(g)} y2=${u(g)}></line>
            <text class="axis" x=${e - $.right + 6} y=${u(g) + 4}>${lt(g, this.locale, this.priceFormat)}</text>`
    )}
        ${f.map((g, k) => F`<text class="axis" x=${p(g)} y=${H - 6} text-anchor=${k === 0 ? "start" : k === f.length - 1 ? "end" : "middle"}>${y.format(new Date(g * 1e3))}</text>`)}
        ${t.map((g) => F`<path d=${Jt(g)} fill="none" stroke=${g.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></path>`)}
        ${w !== void 0 ? F`<line class="cross" x1=${p(w)} x2=${p(w)} y1=${$.top} y2=${H - $.bottom}></line>
            ${t.map((g) => {
      const k = this.valueAt(g, w);
      return k === null ? h : F`<circle cx=${p(w)} cy=${u(k)} r="4" fill=${g.color} stroke="var(--p-surface, #fff)" stroke-width="2"></circle>`;
    })}` : h}
      </svg>
      ${w !== void 0 ? l`<div class="tip" style="left:${Math.min(Math.max(p(w) / e, 0.15), 0.85) * 100}%" aria-live="polite">
            <div>${new Intl.DateTimeFormat(this.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(w * 1e3))}</div>
            ${t.map((g) => l`<div><span class="sw" style="background:${g.color}"></span>${g.label} <b>${lt(this.valueAt(g, w), this.locale, this.priceFormat)}</b></div>`)}
          </div>` : h}
    `;
  }
  onPointer(t, e, s, i) {
    const o = t.currentTarget.getBoundingClientRect(), n = (t.clientX - o.left) / o.width * e;
    let c = 0, d = 1 / 0;
    s.forEach((p, u) => {
      const m = Math.abs(i(p) - n);
      m < d && (d = m, c = u);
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
D("predyx-chart", je);
class qe extends rt {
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
      st,
      it,
      C`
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
        const e = await this.kit.api.market(t);
        if (t !== this.marketId) return;
        this.loaded = { state: "ready", data: e }, this.ensureOutcome(), this.ownPrices = await this.kit.api.prices(t).catch(() => null), this.unsubscribe?.(), this.livePrices || (this.unsubscribe = this.kit.feed.subscribe(t, (s) => this.ownPrices = s));
      } catch (e) {
        t === this.marketId && (this.loaded = { state: "error", error: e });
      }
    }
  }
  /** Balance and held shares. A 401 means "not signed in", not an error. */
  async loadAccount() {
    this.me.state !== "ready" && (this.me = { state: "loading" });
    try {
      const [t, e] = await Promise.all([this.kit.api.me(), this.kit.api.positions({ status: "open", limit: 100 }).catch(() => ({ positions: [] }))]), s = /* @__PURE__ */ new Map();
      for (const i of e.positions ?? []) i.outcomeId && s.set(`${i.marketId}|${i.outcomeId}`, (s.get(`${i.marketId}|${i.outcomeId}`) ?? 0) + Number(i.shares || 0));
      this.held = s, this.me = { state: "ready", data: t };
    } catch (t) {
      t instanceof v && t.isAuth ? this.me = { state: "ready", data: null } : this.me = { state: "error", error: t };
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
    const e = t.outcomes.find((o) => o.outcomeId === this.outcomeId || o.noOutcomeId === this.outcomeId);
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
    const r = O(this.limitIn), o = O(this.stopIn);
    if ((this.kind === "limit" || this.kind === "stopLimit") && r === null && (t.limit = this.t("trade.v.price")), (this.kind === "stopLimit" || this.kind === "stopMarket") && o === null && (t.stop = this.t("trade.v.price")), this.kind === "stopLimit" && r !== null && o !== null && (this.side === "buy" && r < o && (t.limit = this.t("trade.v.stopLimit")), this.side === "sell" && r > o && (t.limit = this.t("trade.v.stopLimitSell"))), this.kind !== "market" && this.kind !== "stopMarket" && this.side === "buy" && !t.shares && !t.limit && s !== null && T.sharesValueSats(this.parseShares() ?? 0, r ?? 0) > s && (t.shares = this.t("trade.v.balance")), this.kind !== "market" && this.tif === "gtd") {
      const n = new Date(this.expiresIn).getTime();
      (!this.expiresIn || Number.isNaN(n) || n <= Date.now()) && (t.expires = this.t("trade.v.expires"));
    }
    return t;
  }
  estimates() {
    const t = this.currentPrice(), e = this.kit.unit, s = [[this.t("trade.price"), this.price(t)]];
    if (this.kind === "market" && this.side === "buy") {
      const d = e.toSatsSync(this.amount.replace(",", ".")) ?? 0n, p = t && t > 0 ? Number(d) / (t * Number(Lt)) : 0;
      return s.push([this.t("trade.estShares"), this.shares(p)]), s.push([this.t("trade.payout"), this.money(T.sharesValueSats(p, 1))]), s;
    }
    const i = this.parseShares() ?? 0, r = O(this.limitIn), o = O(this.stopIn), n = this.kind === "market" ? t : this.kind === "stopMarket" ? o : r, c = T.sharesValueSats(i, n ?? 0);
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
    let o;
    try {
      if (this.kind === "market") {
        const u = Math.round(Math.min(5, Math.max(0, Number(this.slippageIn.replace(",", ".")) || 0)) * 100);
        o = this.side === "buy" ? { ...r, side: "buy", amountSats: await this.kit.unit.toSats(this.amount.replace(",", ".")), maxSlippageBps: u } : { ...r, side: "sell", shares: this.parseShares(), maxSlippageBps: u };
      } else {
        const u = { ...r, type: this.kind === "limit" ? "limit" : "stop", shares: this.parseShares() };
        (this.kind === "limit" || this.kind === "stopLimit") && (u.price = O(this.limitIn)), this.kind !== "limit" && (u.stopPrice = O(this.stopIn), u.stopType = this.kind === "stopMarket" ? "market" : "limit"), u.timeInForce = this.tif, this.tif === "gtd" && (u.expiresAt = new Date(this.expiresIn).toISOString()), this.kind === "limit" && this.postOnly && (u.postOnly = !0), o = u;
      }
      const n = JSON.stringify(o);
      (!this.pending || this.pending.fingerprint !== n) && (this.pending = { key: J(), fingerprint: n });
      const c = this.pending.key, d = this.kind === "market" ? await this.kit.api.trade(o, c) : await this.kit.api.order(o, c);
      this.pending = null;
      const p = String(d.order?.status ?? "").toLowerCase();
      if (p === "rejected" || d.accepted === !1) {
        const u = d.order?.rejection?.message ?? d.order?.rejection?.code ?? p;
        this.result = { ok: !1, text: this.t("trade.rejected", { reason: u }) }, this.emit("order-error", { error: d, code: d.order?.rejection?.code ?? "rejected" });
      } else
        this.result = { ok: !0, text: p === "filled" || p === "open" ? this.t("trade.accepted") : this.t("trade.acceptedPending") }, this.amount = "", this.sharesIn = "", this.touched = /* @__PURE__ */ new Set(), this.emit("order-placed", { marketId: e.marketId, outcomeId: this.outcomeId, kind: this.kind, side: this.side, request: o, result: d });
      this.scheduleAccountRefresh(800);
    } catch (n) {
      n instanceof v && !n.isRetryable && (this.pending = null), n instanceof v && n.isAuth && (this.me = { state: "ready", data: null }, this.emit("auth-required", {}));
      const c = n instanceof v && n.status === 404 && n.code === "not_found" ? this.t("error.tradingOff") : this.errorText(n);
      this.result = { ok: !1, text: c }, this.emit("order-error", { error: n, code: n instanceof v ? n.code : "error" });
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
    const e = this.selection(), s = this.me.state === "ready" && this.me.data === null, i = this.me.state === "ready" && this.me.data?.status === "FROZEN", r = t.status !== "open", o = r || !!e?.frozen || s || i, n = this.errors(), c = (m) => this.touched.has(m) ? n[m] : void 0, d = this.available(), p = this.heldShares(), u = this.side === "buy" ? "trade.submit.buy" : "trade.submit.sell";
    return l`<section class="card" part="root" aria-labelledby="tt">
      <form @submit=${(m) => {
      this.submit(m);
    }} novalidate>
        <div class="row between">
          <h3 id="tt">${this.t("trade.title")}</h3>
          ${d !== null ? l`<span class="small muted">${this.t("trade.available")}: <span class="num">${this.money(d)}</span></span>` : h}
        </div>

        ${this.renderOutcomePicker(t, e)}

        <div class="tabs side-tabs" role="group" aria-label="${this.t("trade.buy")} / ${this.t("trade.sell")}">
          ${["buy", "sell"].map(
      (m) => l`<button type="button" class=${m} aria-pressed=${this.side === m ? "true" : "false"} @click=${() => this.set({ side: m })}>${this.t(m === "buy" ? "trade.buy" : "trade.sell")}</button>`
    )}
        </div>

        <div class="field">
          <label for="kind">${this.t("trade.orderType")}</label>
          <select id="kind" class="input" .value=${this.kind} @change=${(m) => this.set({ kind: m.target.value })}>
            ${["market", "limit", "stopLimit", "stopMarket"].map((m) => l`<option value=${m} ?selected=${this.kind === m}>${this.t(`trade.type.${m}`)}</option>`)}
          </select>
        </div>

        ${this.kind === "market" && this.side === "buy" ? this.numberField("amount", this.t("trade.amount", { unit: this.kit.unit.isSats ? this.t("common.sats") : this.kit.unit.symbol ?? this.kit.unit.code }), this.amount, (m) => this.set({ amount: m }), c("amount"), d !== null && d > 0n ? () => this.set({ amount: this.kit.unit.fromSats(d) }) : null, this.kit.unit.decimals > 0 ? "decimal" : "numeric") : this.numberField("shares", this.t("trade.shares"), this.sharesIn, (m) => this.set({ sharesIn: m }), c("shares"), this.side === "sell" && p > 0 ? () => this.set({ sharesIn: String(p) }) : null, "decimal", p > 0 ? this.t("trade.youHold", { n: this.shares(p) }) : void 0)}

        ${this.kind === "stopLimit" || this.kind === "stopMarket" || this.kind === "limit" ? l`<div class=${this.kind === "stopLimit" ? "two" : ""}>
              ${this.kind !== "limit" ? this.numberField("stop", this.t("trade.stopPrice"), this.stopIn, (m) => this.set({ stopIn: m }), c("stop"), null, "decimal", this.t(this.side === "buy" ? "trade.stopHint.buy" : "trade.stopHint.sell")) : h}
              ${this.kind !== "stopMarket" ? this.numberField("limit", this.t("trade.limitPrice"), this.limitIn, (m) => this.set({ limitIn: m }), c("limit"), null, "decimal") : h}
            </div>` : h}

        ${this.renderAdvanced(c("expires"))}

        <dl aria-live="polite">${this.estimates().map(([m, b]) => l`<dt>${m}</dt><dd>${b}</dd>`)}</dl>

        ${s ? l`<p class="notice" role="note">${this.t("trade.signIn")}</p>` : h}
        ${r ? l`<p class="notice">${this.t("trade.closed")}</p>` : h}
        ${!r && e?.frozen ? l`<p class="notice">${this.t("trade.frozenOutcome")}</p>` : h}
        ${i ? l`<p class="notice error">${this.t("trade.frozenUser")}</p>` : h}

        <button class="btn primary block sub ${this.side}" part="submit" type="submit" ?disabled=${o || this.submitting} aria-describedby="res">
          ${this.submitting ? this.t("trade.submitting") : this.t(u, { outcome: e?.title ?? "" })}
        </button>
        <div id="res" role="status" aria-live="polite">${this.result ? l`<p class="notice ${this.result.ok ? "ok" : "error"}">${this.result.text}</p>` : h}</div>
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
          </div>`, o = t.outcomes.find((n) => n.outcomeId === i);
    return l`${r}
      ${e?.hasNo && o?.noOutcomeId ? l`<div class="tabs" role="group" aria-label=${o.title}>
            <button type="button" aria-pressed=${e.isNo ? "false" : "true"} @click=${() => s(o.outcomeId)}>${this.t("common.yes")}</button>
            <button type="button" aria-pressed=${e.isNo ? "true" : "false"} @click=${() => s(o.noOutcomeId)}>${this.t("common.no")}</button>
          </div>` : h}`;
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
                    ${t ? l`<span id="exp-e" class="err">${t}</span>` : h}
                  </div>` : h}
              ${this.kind === "limit" ? l`<label class="check"><input type="checkbox" .checked=${this.postOnly} @change=${(s) => this.postOnly = s.target.checked} />${this.t("trade.postOnly")}</label>` : h}`}
      </div>
    </details>`;
  }
  numberField(t, e, s, i, r, o, n, c) {
    const d = [r ? `${t}-e` : "", c ? `${t}-h` : ""].filter(Boolean).join(" ");
    return l`<div class="field">
      <label for=${t}>${e}</label>
      <div class=${o ? "input-wrap" : ""}>
        <input
          id=${t}
          class="input num"
          type="text"
          inputmode=${n}
          autocomplete="off"
          .value=${s}
          aria-invalid=${r ? "true" : "false"}
          aria-describedby=${d || h}
          @input=${(p) => i(p.target.value)}
          @blur=${() => {
      s && (this.touched = new Set(this.touched).add(t));
    }}
        />
        ${o ? l`<button type="button" class="btn sm" @click=${o}>${this.t("trade.max")}</button>` : h}
      </div>
      ${c ? l`<span id="${t}-h" class="hint">${c}</span>` : h}
      ${r ? l`<span id="${t}-e" class="err">${r}</span>` : h}
    </div>`;
  }
  /** Sets form state; clears the last result so it never describes a different order. */
  set(t, e) {
    Object.assign(this, t), e && (this.touched = new Set(this.touched).add(e)), ("side" in t || "kind" in t || "outcomeId" in t) && (this.touched = /* @__PURE__ */ new Set()), this.result = null;
  }
}
D("predyx-trade", qe);
const Ke = ["15m", "1d", "1w", "1m", "all"];
class Ve extends rt {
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
      st,
      it,
      C`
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
      const [s, i] = await Promise.all([this.kit.api.market(t), this.kit.api.prices(t).catch(() => null)]);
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
      const s = await this.kit.api.chart(t, this.period);
      e === this.seq && (this.chart = { state: "ready", data: s });
    } catch (s) {
      if (e !== this.seq) return;
      s instanceof v && s.status === 404 ? this.chart = { state: "ready", data: { marketId: t, period: this.period, points: [] } } : this.chart = { state: "error", error: s };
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
      const r = await this.kit.api.orderbook(e, s);
      i === this.seq && s === this.outcomeId && (this.book = { state: "ready", data: r });
    } catch (r) {
      if (i !== this.seq) return;
      r instanceof v && r.status === 404 ? this.book = { state: "ready", data: null } : t || (this.book = { state: "error", error: r });
    }
  }
  onPrices(t) {
    if (this.prices = t, this.chart.state !== "ready") return;
    const e = Math.floor((t.updatedAt ? new Date(t.updatedAt).getTime() : Date.now()) / 1e3), s = [...this.chart.data.points];
    for (const i of t.outcomes) {
      if (i.price === null) continue;
      const r = [...s].reverse().find((o) => o.outcomeId === i.outcomeId);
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
          ${t.description ? l`<section class="card" aria-labelledby="about"><h3 id="about">${this.t("market.about")}</h3><p class="desc" style="margin-top:8px">${t.description}</p></section>` : h}
        </div>
        ${e ? l`<div class="side">
              <predyx-trade
                part="trade"
                .market=${t}
                .livePrices=${this.prices}
                .outcomeId=${this.outcomeId}
                .locale=${this.locale}
                .theme=${this.theme}
                @predyx-outcome-change=${(s) => this.selectOutcome(s.detail.outcomeId)}
              ></predyx-trade>
              <slot name="aside"></slot>
            </div>` : h}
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
          ${t.endTime ? l`<span>${this.t("market.endTime")}: <time datetime=${t.endTime}>${this.date(t.endTime, !0)}</time></span>` : h}
          ${t.categories.length ? l`<span>${t.categories.join(" · ")}</span>` : h}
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
          <span class="sw" style="background:${dt(i)}" aria-hidden="true"></span>
          <span class="oc-title">${s.title} ${s.frozen ? l`<span class="badge paused">${this.t("market.frozen")}</span>` : h}
            ${r ? l`<span class="badge open">${this.t("market.winner")}</span>` : h}</span>
          <span class="oc-price" aria-label="${this.price(this.priceOf(s.outcomeId))} ${this.t("market.chance")}">${t.status === "resolved" ? this.price(r ? 1 : 0) : this.price(this.priceOf(s.outcomeId))}</span>
        </label>`;
    })}
    </fieldset>`;
  }
  renderChart(t) {
    const e = this.chart.state === "ready" ? t.outcomes.map((r, o) => ({
      id: r.outcomeId,
      label: r.title,
      color: dt(o),
      points: this.chart.data.points.filter((n) => n.outcomeId === r.outcomeId).map((n) => ({ t: n.time, p: n.close ?? n.price })).sort((n, c) => n.t - c.t)
    })) : [], s = e.filter((r) => r.points.length > 1).map((r) => this.t("market.chartSummary", { outcome: r.label, from: this.price(r.points[0].p), to: this.price(r.points.at(-1).p) })).join(". "), i = this.feedMode;
    return l`<section class="card" aria-labelledby="ch" part="chart">
      <div class="chart-head">
        <div class="row">
          <h3 id="ch">${this.t("market.chart")}</h3>
          ${t.status !== "resolved" && i !== "off" ? l`<span class="live ${i}" title=${i === "live" ? "" : this.t("common.delayed")}><span class="dot" aria-hidden="true"></span>${i === "live" ? this.t("common.live") : this.t("common.delayed")}</span>` : h}
        </div>
        <div class="tabs" role="group" aria-label=${this.t("market.period")}>
          ${Ke.map((r) => l`<button type="button" aria-pressed=${this.period === r ? "true" : "false"} @click=${() => this.period = r}>${this.t(`market.period.${r}`)}</button>`)}
        </div>
      </div>
      ${this.chart.state === "error" ? this.renderError(this.chart.error, () => {
      this.loadChart();
    }) : this.chart.state === "ready" ? l`<predyx-chart .series=${e} .locale=${this.loc} .priceFormat=${this.kit.priceFormat} .label=${s || this.t("market.chartEmpty")} .emptyText=${this.t("market.chartEmpty")}></predyx-chart>
              ${e.length > 1 && e.some((r) => r.points.length) ? l`<div class="legend" aria-hidden="true">${e.map((r) => l`<span><span class="sw" style="background:${r.color}"></span>${r.label}</span>`)}</div>` : h}` : l`<div class="skeleton skc" aria-hidden="true"></div>`}
    </section>`;
  }
  renderBook(t) {
    if (this.noBook || t.status === "resolved" || this.book.state === "ready" && this.book.data === null) return h;
    const e = t.outcomes.find((i) => i.outcomeId === this.outcomeId)?.title ?? "", s = (i, r, o) => l`<table>
        <caption class="sr-only">${o}</caption>
        <thead><tr><th>${o}</th><th class="r">${this.t("market.shares")}</th></tr></thead>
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
    if (!this.trades.length) return h;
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
D("predyx-market", Ve);
class We extends rt {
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
      st,
      it,
      C`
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
        grid-template-columns: repeat(3, minmax(0, 1fr));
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
    const s = this.kit.api;
    try {
      const [i, r, o] = await Promise.all([
        s.me(),
        s.positions({ status: "open", limit: 100 }),
        s.markets({ status: "all", limit: 200 }).catch(() => ({ markets: [], nextCursor: null }))
      ]), n = new Map((o.markets ?? []).map((f) => [f.marketId, f])), c = (r.positions ?? []).filter((f) => Number(f.shares) > 0), d = [...new Set(c.map((f) => f.marketId))].filter((f) => !n.has(f));
      for (const f of await X(d, 4, (x) => s.market(x))) f.status === "fulfilled" && n.set(f.value.marketId, f.value);
      const p = [...new Set(c.map((f) => f.marketId))].filter((f) => n.get(f)?.status !== "resolved"), u = /* @__PURE__ */ new Map();
      for (const f of await X(p, 4, (x) => s.prices(x))) f.status === "fulfilled" && u.set(f.value.marketId, f.value);
      const m = [.../* @__PURE__ */ new Set([...c.map((f) => f.marketId), ...[...n.values()].filter((f) => f.status === "open").map((f) => f.marketId)])], b = m.slice(0, Math.max(1, this.maxOrderMarkets)), y = [];
      for (const f of await X(b, 4, (x) => s.orders(x))) f.status === "fulfilled" && y.push(...(f.value.orders ?? []).filter(ke));
      if (y.sort((f, x) => new Date(x.createdAt ?? 0).getTime() - new Date(f.createdAt ?? 0).getTime()), e !== this.seq) return;
      this.data = { state: "ready", data: { me: i, positions: c, orders: y, markets: n, prices: u, ordersPartial: m.length > b.length } };
    } catch (i) {
      if (e !== this.seq) return;
      i instanceof v && i.isAuth ? (this.data = { state: "ready", data: null }, this.emit("auth-required", {})) : this.data = { state: "error", error: i };
    }
  }
  async cancel(t) {
    this.cancelling = t.orderId, this.announcement = null;
    try {
      const e = await this.kit.api.cancel(t.orderId);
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
    const o = r.outcomes.find((c) => c.outcomeId === s);
    if (o) return o.price;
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
    let e = 0n;
    for (const r of t.positions) e += T.sharesValueSats(Number(r.shares), this.priceFor(t, r.marketId, r.outcomeId) ?? 0);
    const s = ["positions", "orders"], i = (r) => {
      if (r.key !== "ArrowRight" && r.key !== "ArrowLeft" && r.key !== "Home" && r.key !== "End") return;
      r.preventDefault();
      const o = s.indexOf(this.tab), n = r.key === "Home" ? 0 : r.key === "End" ? s.length - 1 : (o + (r.key === "ArrowRight" ? 1 : s.length - 1)) % s.length;
      this.tab = s[n], this.updateComplete.then(() => this.renderRoot.querySelector(`#tab-${this.tab}`)?.focus());
    };
    return l`
      ${t.me.status === "FROZEN" ? l`<p class="notice error" style="margin-bottom:12px">${this.t("portfolio.frozen")}</p>` : h}
      <div class="stats" part="balance">
        <div class="card stat"><span class="label">${this.t("portfolio.available")}</span><b>${this.money(t.me.availableSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.locked")}</span><b>${this.money(t.me.lockedSats)}</b></div>
        <div class="card stat"><span class="label">${this.t("portfolio.positionsValue")}</span><b>${this.money(e)}</b></div>
      </div>
      <div class="tabs" role="tablist" aria-label=${this.t("portfolio.title")} @keydown=${i}>
        ${s.map(
      (r) => l`<button
            type="button"
            role="tab"
            id="tab-${r}"
            aria-selected=${this.tab === r ? "true" : "false"}
            aria-controls="panel-${r}"
            tabindex=${this.tab === r ? "0" : "-1"}
            @click=${() => this.tab = r}
          >
            ${this.t(`portfolio.${r}`)}<span class="count">${r === "positions" ? t.positions.length : t.orders.length}</span>
          </button>`
    )}
      </div>
      <div role="status" aria-live="polite">${this.announcement ? l`<p class="notice ${this.announcement.ok ? "ok" : "error"}" style="margin-bottom:12px">${this.announcement.text}</p>` : h}</div>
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
      const s = t.markets.get(e.marketId), i = Number(e.shares), r = this.priceFor(t, e.marketId, e.outcomeId), o = T.sharesValueSats(i, r ?? 0), n = e.costBasisSats ? BigInt(e.costBasisSats) : null, c = n !== null && i > 0 ? Number(n) / i : typeof e.averagePrice == "number" && e.averagePrice <= 1 ? e.averagePrice : null, d = n !== null && r !== null ? o - n : null;
      return l`<tr>
            <td class="first">${this.marketLink(s, e.marketId)} ${s?.status === "resolved" ? l`<span class="badge resolved">${this.t("portfolio.resolved")}</span>` : h}</td>
            <td data-label=${this.t("portfolio.outcome")}>${this.outcomeTitle(s, e.outcomeId)}</td>
            <td class="r num" data-label=${this.t("portfolio.shares")}>${this.shares(i)}</td>
            <td class="r num" data-label=${this.t("portfolio.avgPrice")}>${this.price(c)}</td>
            <td class="r num" data-label=${this.t("portfolio.price")}>${this.price(r)}</td>
            <td class="r num" data-label=${this.t("portfolio.value")}>${r === null ? "—" : this.money(o)}</td>
            <td class="r num ${d === null ? "" : d >= 0n ? "pos" : "neg"}" data-label=${this.t("portfolio.pnl")}>${d === null ? "—" : this.money(d, { signed: !0 })}</td>
          </tr>`;
    })}
      </tbody>
    </table></div>` : l`<div class="state" part="empty"><p>${this.t("portfolio.noPositions")}</p></div>`;
  }
  renderOrders(t) {
    const e = t.ordersPartial ? l`<p class="hint" style="margin-top:8px">${this.t("portfolio.ordersPartial")}</p>` : h;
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
      const r = t.markets.get(i.marketId), o = this.cancelling === i.orderId, n = [i.stopPrice !== null && i.stopPrice !== void 0 ? `${this.t("trade.stopPrice").replace(/\s*\(%\)/, "")} ${this.price(i.stopPrice)}` : "", i.price !== null ? this.price(i.price) : ""].filter(Boolean).join(" → ");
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
                      <button class="btn sm danger" type="button" ?disabled=${o} @click=${() => {
        this.cancel(i);
      }}>${this.t("common.yes")}</button>
                      <button class="btn sm" type="button" ?disabled=${o} @click=${() => this.confirming = null}>${this.t("common.no")}</button>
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
D("predyx-portfolio", We);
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
    le({
      baseUrl: t("base-url"),
      locale: t("locale"),
      unit: t("unit-code") ? { code: t("unit-code"), satsPerUnit: t("unit-rate") ?? "1", decimals: e("unit-decimals"), symbol: t("unit-symbol") } : void 0,
      stream: t("publishable-key") || t("poll-ms") ? { publishableKey: t("publishable-key"), url: t("stream-url"), pollMs: e("poll-ms"), io: typeof i == "function" ? i : void 0 } : void 0,
      theme: Ft(t("theme")) ?? void 0,
      priceFormat: t("price-format") === "cents" ? "cents" : t("price-format") === "percent" ? "percent" : void 0,
      strings: s
    });
  }
}
D("predyx-config", Ye);
export {
  Qt as DEFAULT_STREAM_URL,
  Xt as I18n,
  v as KitError,
  kt as PredyxApi,
  je as PredyxChart,
  Ye as PredyxConfig,
  Ve as PredyxMarket,
  He as PredyxMarkets,
  We as PredyxPortfolio,
  qe as PredyxTrade,
  ee as PriceFeed,
  Lt as SATS_PER_SHARE,
  T as Unit,
  vt as buildUrl,
  le as configure,
  $t as en,
  me as formatDate,
  he as formatDecimal,
  pe as formatMoney,
  lt as formatPrice,
  fe as formatRelative,
  ue as formatShares,
  wt as getKit,
  ke as isOpenOrder,
  J as newIdempotencyKey,
  ce as onKitChange,
  Ft as parseTheme,
  O as percentToPrice,
  Ge as resetKit,
  be as themeVars,
  Zt as tr
};
//# sourceMappingURL=predyx-ui-kit.bundle.js.map
