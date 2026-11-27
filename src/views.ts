import type { Market } from '@predyx/partner-sdk';
import { cents, day, esc, jsonBlock, label, pnl, sats, satsCompact, satsShort, sparkPoints, stat, when } from './pages.ts';

/**
 * HTML for each page, from the SDK's answers only (src/app.ts makes the calls). Nothing here
 * invents a market, a price or an amount; when a call is not available the panel says so.
 */

type Prices = Map<string, Map<string, number>>;
type Json = Record<string, unknown>;

export interface Position {
  marketId: string;
  outcomeId: string | null;
  shares: number;
  costBasisSats: string | null;
  marketResolved: boolean;
}

export interface Order {
  orderId: string;
  status: string;
  type: string;
  side: string;
  outcomeId: string | null;
  shares: number | null;
  filledShares: number | null;
  price: number | null;
  stopPrice: number | null;
  createdAt: string | null;
}

/** A winning share pays 1 sat, so a position is worth shares × price sats. */
const SATS_PER_SHARE = 1;
const OPEN_ORDER = new Set(['open', 'pending', 'new', 'partially_filled', 'accepted', 'resting']);
const COLORS = ['var(--blue)', 'var(--red)', 'var(--green)', '#e3c45a', '#c98cf0', '#4fc3dc'];

// ------------------------------------------------------------------ answer shapes

export function positionList(r: unknown): Position[] {
  const list = (Array.isArray(r) ? r : ((r as { positions?: unknown[] } | null)?.positions ?? [])) as Json[];
  return list.map((p) => ({
    marketId: String(p.marketId ?? ''),
    outcomeId: (p.outcomeId as string | null) ?? null,
    shares: Number(p.shares ?? 0),
    costBasisSats: p.costBasisSats === undefined || p.costBasisSats === null ? null : String(p.costBasisSats),
    marketResolved: !!p.marketResolved,
  }));
}

export function orderList(r: unknown): Order[] | null {
  if (r === null || r === undefined) return null;
  const list = (Array.isArray(r) ? r : ((r as { orders?: unknown[] }).orders ?? [])) as Json[];
  return list.map((o) => ({
    orderId: String(o.orderId ?? o.id ?? ''),
    status: String(o.status ?? ''),
    type: String(o.type ?? ''),
    side: String(o.side ?? ''),
    outcomeId: (o.outcomeId as string | null) ?? null,
    shares: o.shares === null || o.shares === undefined ? null : Number(o.shares),
    filledShares: o.filledShares === null || o.filledShares === undefined ? null : Number(o.filledShares),
    price: o.price === null || o.price === undefined ? null : Number(o.price),
    stopPrice: o.stopPrice === null || o.stopPrice === undefined ? null : Number(o.stopPrice),
    createdAt: (o.createdAt as string | null) ?? null,
  }));
}

export const errorOf = (r: unknown): string | null => ((r as { unavailable?: string } | null)?.unavailable ? String((r as { unavailable: string }).unavailable) : null);

/** Categories of the given markets, most markets first. */
export function categoriesOf(markets: Market[]): string[] {
  const n = new Map<string, number>();
  for (const m of markets) for (const c of m.categories ?? []) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

// ------------------------------------------------------------------ pieces

const outcomeTitle = (m: Market | undefined, outcomeId: string | null): string => {
  if (!m || !outcomeId) return '–';
  const direct = m.outcomes.find((o) => o.outcomeId === outcomeId);
  if (direct) return direct.title;
  const no = m.outcomes.find((o) => o.noOutcomeId === outcomeId);
  return no ? `${no.title}: No` : '–';
};

const metaLine = (m: Market) =>
  [m.categories?.[0] ? label(m.categories[0]) : null, `${satsCompact(m.volumeSats)} vol`, m.endTime ? `ends ${day(m.endTime)}` : null].filter(Boolean).join(' · ').toUpperCase();

/** Outcome bars like the design: name, bar, price in cents (kept live by site.js). */
function bars(m: Market, prices: Map<string, number> | undefined, small = false, max = 4): string {
  const ranked = [...m.outcomes].map((o, i) => ({ o, i, p: prices?.get(o.outcomeId) })).sort((a, b) => (m.type === 'binary' ? a.i - b.i : (b.p ?? 0) - (a.p ?? 0)));
  const shown = ranked.slice(0, max);
  return `<div class="bars${small ? ' sm' : ''}">${shown
    .map(({ o, i, p }) => {
      const other = /^other$/i.test(o.title);
      const color = other ? 'var(--dim)' : m.type === 'binary' ? COLORS[i % 2] : 'var(--blue)';
      return `<div class="barrow${other ? ' other' : ''}" data-oid="${esc(o.outcomeId)}"><div class="n" title="${esc(o.title)}">${esc(o.title)}</div><div class="track"><i data-w style="width:${pctW(p)};background:${color}"></i></div><div class="p" data-p>${cents(p)}</div></div>`;
    })
    .join('')}${m.outcomes.length > max ? `<div class="dim" style="font-size:12px">+${m.outcomes.length - max} more</div>` : ''}</div>`;
}

const pctW = (p: number | undefined) => `${p === undefined ? 0 : Math.max(0, Math.min(100, Math.round(p * 100)))}%`;

/** Yes / No buttons that open the market with that side selected. */
function yesNo(m: Market, prices: Map<string, number> | undefined): string {
  const [yes, no] = m.outcomes;
  if (!yes || !no) return '';
  const href = (id: string) => `/markets/${esc(m.marketId)}?outcome=${esc(id)}`;
  return `<div class="yn"><a class="y" href="${href(yes.outcomeId)}" data-oid="${esc(yes.outcomeId)}">${esc(short(yes.title))} <span data-p>${cents(prices?.get(yes.outcomeId))}</span></a><a class="n" href="${href(no.outcomeId)}" data-oid="${esc(no.outcomeId)}">${esc(short(no.title))} <span data-p>${cents(prices?.get(no.outcomeId))}</span></a></div>`;
}
const short = (s: string) => (s.length > 10 ? `${s.slice(0, 9)}…` : s);

function positionValue(p: Position, prices: Map<string, number> | undefined): bigint | null {
  const price = p.outcomeId ? prices?.get(p.outcomeId) : undefined;
  if (price === undefined) return null;
  return BigInt(Math.floor(p.shares * price * SATS_PER_SHARE));
}

// ------------------------------------------------------------------ home

export function home(d: {
  open: Market[];
  prices: Prices;
  sparks: Map<string, number[]>;
  me: { name: string; raw: { availableSats?: string; lockedSats?: string } } | null;
  positions: Position[];
  held: Map<string, Market>;
  heldPrices: Prices;
}): string {
  if (!d.open.length) {
    return `<section class="card empty"><h2>No open markets yet</h2><p>Markets are created by the partner in Admin → Markets (<code>client.markets.create</code>). As soon as one is open it shows up here.</p><a class="btn" href="/admin/markets">Create a market</a></section>`;
  }
  const [featured, ...rest] = d.open;
  const f = featured!;
  const hero = `<section class="hero">
  <div class="card feat" data-mid="${esc(f.marketId)}">
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="flag">FEATURED</span><span class="mono" style="color:var(--muted2);font-size:12px">${esc(metaLine(f))}</span></div>
    <h1><a href="/markets/${esc(f.marketId)}">${esc(f.title)}</a></h1>
    ${bars(f, d.prices.get(f.marketId), false, 4)}
    <div class="actions"><a class="btn lg" href="/markets/${esc(f.marketId)}">Trade</a><a class="btn ghost lg" href="/markets">All markets</a></div>
  </div>
  ${portfolioCard(d)}
</section>`;

  const binary = d.open.filter((m) => m.type === 'binary').sort((a, b) => (a.endTime ?? '9').localeCompare(b.endTime ?? '9'));
  const quick = binary.length
    ? `<section class="sec"><div class="sec-h"><h2>Quick predict</h2><span class="sub">Ending soonest · pick a side</span><a class="more" href="/markets">See all →</a></div>
<div class="strip">${binary
        .slice(0, 10)
        .map((m) => `<div class="card qcard hover" data-mid="${esc(m.marketId)}"><div class="meta"><span class="tag">${esc(m.categories?.[0] ?? m.type)}</span><span class="v">${esc(satsCompact(m.volumeSats))}</span></div><a class="q" href="/markets/${esc(m.marketId)}">${esc(m.title)}</a>${yesNo(m, d.prices.get(m.marketId))}</div>`)
        .join('')}</div></section>`
    : '';

  const cats = categoriesOf(d.open);
  const trending = rest.slice(0, 6);
  const trend = trending.length
    ? `<section class="sec"><div class="sec-h"><h2>Trending</h2><div class="pills"><a class="on" href="/markets">All</a>${cats
        .slice(0, 4)
        .map((c) => `<a href="/markets?category=${encodeURIComponent(c)}">${esc(label(c))}</a>`)
        .join('')}</div><a class="more" href="/markets">See all →</a></div>
<div class="grid3">${trending.map((m) => marketCard(m, d.prices.get(m.marketId), d.sparks.get(m.marketId))).join('')}</div></section>`
    : '';

  const categories = cats.length
    ? `<section class="sec"><div class="sec-h"><h2>Explore categories</h2></div><div class="grid3">${cats
        .slice(0, 6)
        .map((c) => {
          const ms = d.open.filter((m) => m.categories?.includes(c));
          const vol = ms.reduce((n, m) => n + BigInt(m.volumeSats || '0'), 0n);
          return `<a class="card cat" href="/markets?category=${encodeURIComponent(c)}"><div class="row"><b>${esc(label(c))}</b><span class="n">${ms.length} OPEN</span></div><div class="d">${esc(satsCompact(vol.toString()))} volume · ${esc(ms.slice(0, 2).map((m) => m.title).join(' · ').slice(0, 70))}</div></a>`;
        })
        .join('')}</div></section>`
    : '';
  return hero + quick + trend + categories;
}

function portfolioCard(d: Parameters<typeof home>[0]): string {
  if (!d.me) {
    return `<div class="card pf"><div class="pf-h"><div class="label">Portfolio</div></div>
<div class="big" style="font-size:20px">Sign in to trade</div>
<p class="muted" style="margin:0;font-size:13px">Pick a nickname; the site creates your Predyx user. Your balance is given by the partner's treasury (Admin → Users).</p>
<div class="actions"><a class="btn lg" href="/login">Log in</a></div></div>`;
  }
  const open = d.positions.filter((p) => p.shares > 0 && !p.marketResolved);
  let value = 0n;
  let cost = 0n;
  const rows = open.map((p) => {
    const v = positionValue(p, d.heldPrices.get(p.marketId)) ?? 0n;
    const c = BigInt(p.costBasisSats ?? '0');
    value += v;
    cost += c;
    return { p, v, c };
  });
  const cash = BigInt(d.me.raw.availableSats ?? '0') + BigInt(d.me.raw.lockedSats ?? '0');
  const gain = value - cost;
  const pctTxt = cost > 0n ? ` (${gain >= 0n ? '+' : '−'}${(Math.abs(Number(gain)) / Number(cost) * 100).toFixed(1)}%)` : '';
  const list = rows
    .sort((a, b) => Number(b.v - a.v))
    .slice(0, 3)
    .map(({ p, v, c }) => {
      const m = d.held.get(p.marketId);
      const t = outcomeTitle(m, p.outcomeId);
      const isNo = /(^no$|: No$)/i.test(t);
      const avg = p.shares > 0 && p.costBasisSats ? Number(p.costBasisSats) / p.shares / SATS_PER_SHARE : null;
      return `<a class="pos-row" href="/markets/${esc(p.marketId)}"><div class="t"><div class="q">${esc(m?.title ?? p.marketId)} · <b class="${isNo ? 'neg' : 'pos'}" style="font-weight:600">${esc(t.toUpperCase())}</b></div><div class="s">${esc(Math.round(p.shares).toLocaleString('en'))} @ ${cents(avg)}</div></div><div class="pl">${pnl(v - c)}</div></a>`;
    })
    .join('');
  return `<div class="card pf"><div class="pf-h"><div class="label">Portfolio</div><a href="/portfolio" style="font-size:12px">View all →</a></div>
<div><div class="big" title="Cash, locked in orders and the current value of open positions">${esc(satsShort((cash + value).toString()))}</div>
<div class="chg">${open.length ? `${pnl(gain)}<span class="muted">${esc(pctTxt)} on open positions</span>` : `<span class="muted">${esc(satsShort(d.me.raw.availableSats ?? '0'))} cash</span>`}</div></div>
<div style="display:flex;flex-direction:column">${list || `<div class="pos-row"><div class="t"><div class="q muted">No open positions yet</div><div class="s">Pick a side below to make your first call.</div></div></div>`}</div></div>`;
}

function marketCard(m: Market, prices: Map<string, number> | undefined, spark?: number[]): string {
  const head = `<div class="meta"><span class="tag">${esc(m.categories?.[0] ?? m.type)}</span><span class="v">${esc(satsCompact(m.volumeSats))}</span></div><a class="q" href="/markets/${esc(m.marketId)}">${esc(m.title)}</a>`;
  if (m.type === 'binary') {
    const pts = spark && spark.length > 1 ? sparkPoints(spark) : '';
    const up = spark && spark.length > 1 ? spark.at(-1)! >= spark[0]! : true;
    return `<div class="card mcard hover" data-mid="${esc(m.marketId)}">${head}${pts ? `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--green)' : 'var(--red)'}" stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline></svg>` : bars(m, prices, true)}${yesNo(m, prices)}</div>`;
  }
  return `<div class="card mcard hover" data-mid="${esc(m.marketId)}">${head}${bars(m, prices, true, 4)}</div>`;
}

// ------------------------------------------------------------------ markets list

export function markets(d: { list: Market[]; prices: Prices; category: string; query: string; status: 'open' | 'resolved' }): string {
  const cats = categoriesOf(d.list);
  const q = d.query.toLowerCase();
  const shown = d.list.filter((m) => (!d.category || m.categories?.includes(d.category)) && (!q || m.title.toLowerCase().includes(q) || (m.description ?? '').toLowerCase().includes(q)));
  const link = (o: { category?: string; status?: string }) => {
    const p = new URLSearchParams();
    const cat = o.category ?? d.category;
    const st = o.status ?? d.status;
    if (cat) p.set('category', cat);
    if (d.query) p.set('q', d.query);
    if (st !== 'open') p.set('status', st);
    const s = p.toString();
    return `/markets${s ? `?${s}` : ''}`;
  };
  return `<div class="page-h"><h1>${d.category ? esc(label(d.category)) : d.status === 'resolved' ? 'Resolved markets' : 'Markets'}</h1>
<div class="pills" style="margin-left:0"><a${!d.category ? ' class="on"' : ''} href="${esc(link({ category: '' }))}">All</a>${cats.map((c) => `<a${c === d.category ? ' class="on"' : ''} href="${esc(link({ category: c }))}">${esc(label(c))}</a>`).join('')}</div>
<div class="pills more"><a${d.status === 'open' ? ' class="on"' : ''} href="${esc(link({ status: 'open' }))}">Open</a><a${d.status === 'resolved' ? ' class="on"' : ''} href="${esc(link({ status: 'resolved' }))}">Resolved</a></div></div>
${d.query ? `<div class="muted">${shown.length} result${shown.length === 1 ? '' : 's'} for “${esc(d.query)}”</div>` : ''}
${shown.length ? `<div class="grid3">${shown.map((m) => (m.status === 'resolved' ? resolvedCard(m) : marketCard(m, d.prices.get(m.marketId)))).join('')}</div>` : `<section class="card empty"><h2>Nothing here</h2><p>No ${d.status} markets${d.category ? ` in ${esc(label(d.category))}` : ''}${d.query ? ' match your search' : ''}.</p></section>`}`;
}

function resolvedCard(m: Market): string {
  const won = m.outcomes.find((o) => o.outcomeId === m.winningOutcomeId);
  return `<a class="card mcard" href="/markets/${esc(m.marketId)}"><div class="meta"><span class="tag">${esc(m.categories?.[0] ?? m.type)}</span><span class="v">${esc(satsCompact(m.volumeSats))}</span></div><div class="q">${esc(m.title)}</div><div><span class="pill resolved">Resolved</span> <span class="muted">${won ? `Winner: <b style="color:var(--text)">${esc(won.title)}</b>` : 'Voided'}</span></div></a>`;
}

// ------------------------------------------------------------------ market page

export function market(d: { m: Market; outcomeId: string | null; signedIn: boolean; orders: Order[] | null }): string {
  const m = d.m;
  const facts: Array<[string, string]> = [
    ['Status', `<span class="pill ${esc(m.status)}">${esc(m.status)}</span>`],
    ['Ends', esc(m.endTime ? when(m.endTime) + ' UTC' : '–')],
    ['Volume', `<span class="mono">${esc(satsShort(m.volumeSats))}</span>`],
    ['Traders', `<span class="mono">${esc(m.traderCount)}</span>`],
    ['Type', esc(`${m.type} · ${m.pricing}`)],
    ['Fees', `<span class="mono">${esc(`buy ${bps(m.fees?.buyBps)} · sell ${bps(m.fees?.sellBps)} · win ${bps(m.fees?.winBps)}`)}</span>`],
  ];
  return `<div class="crumbs"><a href="/markets">Markets</a>${m.categories?.[0] ? `<span>/</span><a href="/markets?category=${encodeURIComponent(m.categories[0])}">${esc(label(m.categories[0]))}</a>` : ''}</div>
<predyx-market market-id="${esc(m.marketId)}"${d.outcomeId ? ` outcome-id="${esc(d.outcomeId)}"` : ''}></predyx-market>
<div class="two">
  <section class="card pad2" id="orders" data-refresh="/markets/${esc(m.marketId)}/orders">${ordersBox(m.marketId, d.signedIn, d.orders)}</section>
  <section class="card pad2 sec"><div class="label">About this market</div>${m.description ? `<p style="margin:0;color:var(--text2)">${esc(m.description)}</p>` : ''}
    <table>${facts.map(([k, val]) => `<tr><td class="muted" style="width:120px">${esc(k)}</td><td>${val}</td></tr>`).join('')}</table>
    <p class="hint" style="margin:0">Prices are the cost of one share in cents of a sat-share: a winning share pays out in full, so 62¢ means the market gives it about a 62% chance.</p></section>
</div>`;
}

const bps = (n: number | undefined) => (n === undefined ? '–' : `${(n / 100).toFixed(2)}%`);

/** Inner HTML of the "your orders" box (also served alone, for the browser to refresh). */
export function ordersBox(marketId: string, signedIn: boolean, orders: Order[] | null): string {
  const head = `<div class="sec-h" style="margin-bottom:10px"><div class="label">Your orders here</div><a class="more" href="/portfolio">Portfolio →</a></div>`;
  if (!signedIn) return `${head}<p class="muted" style="margin:0"><a href="/login?next=${encodeURIComponent(`/markets/${marketId}`)}">Log in</a> to trade and see your orders.</p>`;
  if (orders === null) return `${head}<p class="muted" style="margin:0">Orders are not available right now.</p>`;
  if (!orders.length) return `${head}<p class="muted" style="margin:0">No orders in this market yet. Limit and stop orders you place in the trade panel show here.</p>`;
  return `${head}<div class="tbl"><table><tr><th>Order</th><th class="r">Shares</th><th class="r">Price</th><th>Status</th><th></th></tr>${orders
    .slice(0, 20)
    .map((o) => {
      const open = OPEN_ORDER.has(o.status.toLowerCase());
      const price = [o.stopPrice !== null ? `stop ${cents(o.stopPrice)}` : '', o.price !== null ? cents(o.price) : ''].filter(Boolean).join(' → ') || 'market';
      return `<tr><td><span class="${o.side === 'sell' ? 'neg' : 'pos'}">${esc(o.side)}</span> ${esc(o.type)}<div class="dim mono" style="font-size:11px">${esc(when(o.createdAt))}</div></td><td class="r num">${esc(fmtShares(o.shares))}${o.filledShares ? `<div class="dim" style="font-size:11px">${esc(fmtShares(o.filledShares))} filled</div>` : ''}</td><td class="r num">${esc(price)}</td><td><span class="pill ${open ? 'open' : ''}">${esc(o.status)}</span></td><td class="r">${
        open && o.orderId ? `<form method="post" action="/app/orders/${esc(o.orderId)}/cancel"><input type="hidden" name="marketId" value="${esc(marketId)}"><button class="btn danger sm">Cancel</button></form>` : ''
      }</td></tr>`;
    })
    .join('')}</table></div>`;
}

const fmtShares = (n: number | null) => (n === null ? '–' : n.toLocaleString('en', { maximumFractionDigits: 2 }));

// ------------------------------------------------------------------ portfolio

export function portfolio(d: {
  me: { raw: { availableSats?: string; lockedSats?: string } };
  positions: Position[];
  positionsError: string | null;
  held: Map<string, Market>;
  prices: Prices;
  tx: unknown;
  all: Map<string, Market>;
}): string {
  const open = d.positions.filter((p) => p.shares > 0 && !p.marketResolved);
  let value = 0n;
  let cost = 0n;
  for (const p of open) {
    value += positionValue(p, d.prices.get(p.marketId)) ?? 0n;
    cost += BigInt(p.costBasisSats ?? '0');
  }
  const avail = BigInt(d.me.raw.availableSats ?? '0');
  const locked = BigInt(d.me.raw.lockedSats ?? '0');
  const stats = `<div class="stats">${stat('Total', esc(satsShort((avail + locked + value).toString())), 'cash + orders + positions')}${stat('Cash', esc(satsShort(avail.toString())), 'available to trade')}${stat('In orders', esc(satsShort(locked.toString())), 'locked by open buy orders')}${stat('Positions', esc(satsShort(value.toString())), `${open.length} open · at current prices`)}${stat('Open P&L', pnl(value - cost), cost > 0n ? `on ${esc(satsShort(cost.toString()))} cost` : 'no open positions')}</div>`;
  const kit = `<predyx-portfolio market-href="/markets/{id}"></predyx-portfolio>`;
  const txList = (Array.isArray(d.tx) ? d.tx : ((d.tx as { transactions?: unknown[]; items?: unknown[] } | null)?.transactions ?? (d.tx as { items?: unknown[] } | null)?.items ?? null)) as Json[] | null;
  const txHtml = txList
    ? txList.length
      ? `<div class="tbl"><table><tr><th>When</th><th>Type</th><th>Market</th><th class="r">Amount</th></tr>${txList
          .map((t) => {
            const amount = String(t.amountSats ?? t.amount ?? '0');
            const m = t.marketId ? d.all.get(String(t.marketId)) : undefined;
            return `<tr><td class="num dim">${esc(when(String(t.createdAt ?? t.occurredAt ?? '')))}</td><td>${esc(txLabel(String(t.type ?? '')))}</td><td>${m ? `<a href="/markets/${esc(m.marketId)}">${esc(m.title)}</a>` : t.marketId ? `<span class="dim mono">${esc(t.marketId)}</span>` : '<span class="dim">–</span>'}</td><td class="r num">${/^-?\d+$/.test(amount) ? pnl(BigInt(amount)) : esc(amount)}</td></tr>`;
          })
          .join('')}</table></div>`
      : '<p class="muted">No transactions yet.</p>'
    : `<p class="muted">Transactions are not available: ${esc(errorOf(d.tx) ?? 'unknown')}</p>`;
  return `<div class="page-h"><h1>Portfolio</h1><a class="more btn ghost" href="/markets">Find markets</a></div>
${stats}
${d.positionsError ? `<div class="msg err">Positions are not available: ${esc(d.positionsError)}</div>` : ''}
${kit}
<section class="sec"><div class="sec-h"><h2>Transactions</h2><span class="sub">client.users.transactions</span></div><div class="card">${txHtml}</div></section>`;
}

function txLabel(t: string): string {
  const names: Record<string, string> = {
    allocation: 'Received from the site',
    take_back: 'Returned to the site',
    'trade.buy': 'Bought shares',
    'trade.sell': 'Sold shares',
    'order.lock': 'Order placed (locked)',
    'order.refund': 'Order released',
    payout: 'Winnings paid',
    'market.refund': 'Market voided: refund',
  };
  return names[t] ?? t;
}

// ------------------------------------------------------------------ admin

export function adminTreasury(d: { b: Json; rec: unknown; withdrawals: unknown; fees: unknown; platform: unknown }): string {
  const b = d.b;
  const s = (k: string) => esc(satsShort(String(b[k] ?? '0')));
  return `<div class="page-h"><h1>Treasury</h1><span class="muted">client.balance()</span></div>
<div class="stats">${stat('Treasury available', s('availableSats'), 'yours to give to users')}${stat('Given to users', s('allocatedAvailableSats'), 'users\' cash')}${stat('Locked in orders', s('allocatedLockedSats'))}${stat('In markets', s('marketsSats'))}${stat('Total', s('totalSats'))}${stat('Users', esc(String(b.subUserCount ?? '–')))}</div>
<div class="two">
  <section class="card pad2 sec"><div class="label">Deposit</div><p class="muted" style="margin:0">A Lightning invoice to the treasury (<code>client.deposits.create</code>); the balance moves when it is paid.</p>
    <form method="post" action="/admin/deposit" class="row"><input name="amountSats" placeholder="sats" required inputmode="numeric" size="14"><button class="btn">Create invoice</button></form>
    <div class="label" style="margin-top:8px">Withdrawals</div><p class="muted" style="margin:0">Requested only in the partner panel, by a person with a second factor; the API lists them (<code>client.withdrawals.list</code>).</p>${panel(d.withdrawals)}</section>
  <section class="card pad2 sec"><div class="label">Reconciliation</div><p class="muted" style="margin:0">The last closed-loop check of your money (<code>client.reconciliation</code>).</p>${d.rec === null ? '<p class="muted">No check has run yet.</p>' : panel(d.rec)}
    <div class="label" style="margin-top:8px">Fees</div>${panel(d.fees)}${panel(d.platform)}</section>
</div>`;
}

const panel = (x: unknown) => (errorOf(x) ? `<p class="dim" style="margin:0">Not available: ${esc(errorOf(x))}</p>` : jsonBlock(x));

export function adminDeposit(dep: Json): string {
  const invoice = String(dep.paymentRequest ?? dep.invoice ?? dep.bolt11 ?? '');
  return `<div class="page-h"><h1>Deposit</h1><a class="more" href="/admin">← Treasury</a></div>
<section class="card pad2 sec"><div class="stats">${stat('Amount', esc(satsShort(String(dep.amountSats ?? ''))))}${stat('Status', esc(String(dep.status ?? '–')))}${stat('Expires', esc(when(String(dep.expiresAt ?? ''))))}</div>
${invoice ? `<div class="label">Lightning invoice</div><pre>${esc(invoice)}</pre>` : ''}${dep.testMode ? `<p class="msg err" style="margin:0">${esc(dep.testMode)}</p>` : '<p class="muted" style="margin:0">Pay it with any Lightning wallet; the treasury balance moves when it settles.</p>'}
${dep.depositId ? `<p style="margin:0"><a class="btn ghost" href="/admin/deposits/${esc(dep.depositId)}">Check status</a> <span class="dim">client.deposits.get</span></p>` : ''}
<details><summary class="muted">Answer</summary>${jsonBlock(dep)}</details></section>`;
}

export function adminUsers(users: Json[]): string {
  return `<div class="page-h"><h1>Users</h1><span class="muted">client.users.list</span></div>
<div class="two">
  <section class="card pad2 sec"><div class="label">Give or take back balance</div>
    <form method="post" action="/admin/allocate" class="row">
      <select name="externalUserId" aria-label="User">${users.map((u) => `<option>${esc(u.externalUserId)}</option>`).join('')}</select>
      <input name="amountSats" placeholder="sats" required inputmode="numeric" size="10" aria-label="Amount in sats">
      <select name="direction" aria-label="Direction"><option value="allocate">Give (treasury → user)</option><option value="takeBack">Take back (user → treasury)</option></select>
      <button class="btn">Move</button>
    </form><p class="hint" style="margin:0">client.users.allocate / client.users.takeBack, with an Idempotency-Key per move.</p></section>
  <section class="card pad2 sec"><div class="label">Create users in bulk</div>
    <form method="post" action="/admin/users/bulk" class="stack"><textarea name="ids" placeholder="one id per line&#10;user-2&#10;user-3" aria-label="User ids"></textarea><div><button class="btn">Create</button> <span class="hint">client.users.createMany (up to 100)</span></div></form></section>
</div>
<section class="card"><div class="tbl"><table><tr><th>externalUserId</th><th>Name</th><th class="r">Cash</th><th class="r">Locked</th><th>Status</th><th>Created</th></tr>${users
    .map((u) => `<tr><td class="num">${esc(u.externalUserId)}</td><td>${esc(u.displayName ?? '')}</td><td class="r num">${esc(satsShort(u.availableSats))}</td><td class="r num">${esc(satsShort(u.lockedSats ?? '0'))}</td><td><span class="pill ${u.status === 'ACTIVE' ? 'open' : 'paused'}">${esc(u.status)}</span></td><td class="num dim">${esc(when(String(u.createdAt ?? '')))}</td></tr>`)
    .join('') || '<tr><td colspan="6" class="muted">No users yet. Log in on the site or create some here.</td></tr>'}</table></div></section>`;
}

export function adminMarkets(list: Market[]): string {
  return `<div class="page-h"><h1>Markets</h1><span class="muted">client.markets.*</span></div>
<section class="card pad2 sec"><div class="label">New market</div>
<form method="post" action="/admin/markets" class="stack">
  <input name="title" placeholder="Question, e.g. Will it rain in Istanbul tomorrow?" required maxlength="200" aria-label="Question">
  <input name="description" placeholder="How it resolves (optional)" maxlength="1000" aria-label="Description">
  <textarea name="outcomes" placeholder="One outcome per line (leave empty for Yes / No)" aria-label="Outcomes" style="min-height:70px"></textarea>
  <div class="row"><input name="category" placeholder="category, e.g. sports" size="16" aria-label="Category"><label class="muted">Ends in <input name="days" value="7" size="4" inputmode="numeric" aria-label="Days"> days</label><input name="liquiditySats" placeholder="liquidity sats (optional)" inputmode="numeric" size="22" aria-label="Liquidity in sats"><button class="btn">Create</button></div>
</form></section>
<section class="card"><div class="tbl"><table><tr><th>Market</th><th>Status</th><th class="r">Volume</th><th>Actions</th></tr>${list.map(marketRow).join('') || '<tr><td colspan="4" class="muted">No markets yet.</td></tr>'}</table></div></section>`;
}

/** Pause / resume, resolve and void buttons for a market that has not ended. */
function marketActions(m: Market): string {
  const id = esc(m.marketId);
  const btn = (action: string, text: string, cls = 'ghost', confirm = '') => `<form method="post" action="/admin/markets/${id}/${action}"${confirm ? ` data-confirm="${esc(confirm)}"` : ''}><button class="btn ${cls} sm">${text}</button></form>`;
  const resolve = `<form method="post" action="/admin/markets/${id}/resolve" class="row" data-confirm="Resolve this market? Winning shares are paid out; this cannot be undone."><select name="winningOutcomeId" aria-label="Winner">${m.outcomes.map((o) => `<option value="${esc(o.outcomeId)}">${esc(o.title)}</option>`).join('')}</select><button class="btn sm">Resolve</button></form>`;
  const live = m.status === 'open' || m.status === 'paused' || (m.status === 'closed' && !(m as Market & { voided?: boolean }).voided);
  return live ? `${m.status === 'paused' ? btn('resume', 'Resume') : m.status === 'open' ? btn('pause', 'Pause') : ''}${resolve}${btn('void', 'Void', 'danger', 'Void this market? Every position is refunded at cost; this cannot be undone.')}` : '';
}

function marketRow(m: Market): string {
  const id = esc(m.marketId);
  const actions = marketActions(m);
  const won = m.outcomes.find((o) => o.outcomeId === m.winningOutcomeId);
  return `<tr><td><a href="/admin/markets/${id}" style="color:var(--text)">${esc(m.title)}</a><div class="dim mono" style="font-size:11px">${id}${m.categories?.[0] ? ` · ${esc(m.categories[0])}` : ''}</div></td><td><span class="pill ${esc(m.status)}">${esc((m as Market & { voided?: boolean }).voided ? 'voided' : m.status)}</span>${won ? `<div class="dim" style="font-size:12px">won: ${esc(won.title)}</div>` : ''}</td><td class="r num">${esc(satsCompact(m.volumeSats))}</td><td><div class="row">${actions}<a class="btn ghost sm" href="/admin/markets/${id}">Edit</a><a class="btn ghost sm" href="/markets/${id}">View</a></div></td></tr>`;
}

export function adminMarket(m: Market, trades: unknown, preview: unknown): string {
  const days = m.endTime ? Math.max(1, Math.round((new Date(m.endTime).getTime() - Date.now()) / 86_400_000)) : 7;
  const tradeList = ((trades as { trades?: Json[] } | null)?.trades ?? null) as Json[] | null;
  return `<div class="page-h"><h1 style="font-size:22px">${esc(m.title)}</h1><a class="more" href="/admin/markets">← Markets</a></div>
<div class="two">
  <section class="card pad2 sec"><div class="label">Edit (client.markets.update)</div>
    <form method="post" action="/admin/markets/${esc(m.marketId)}" class="stack">
      <input name="title" value="${esc(m.title)}" maxlength="200" aria-label="Title">
      <input name="description" value="${esc(m.description ?? '')}" placeholder="How it resolves" maxlength="1000" aria-label="Description">
      <div class="row"><input name="category" value="${esc(m.categories?.[0] ?? '')}" placeholder="category" size="16" aria-label="Category"><label class="muted">Ends in <input name="days" value="${days}" size="4" inputmode="numeric" aria-label="Days"> days</label><button class="btn">Save</button></div>
    </form>
    <table><tr><td class="muted">Status</td><td><span class="pill ${esc(m.status)}">${esc(m.status)}</span></td></tr><tr><td class="muted">Ends</td><td class="num">${esc(when(m.endTime))}</td></tr><tr><td class="muted">Volume</td><td class="num">${esc(satsShort(m.volumeSats))}</td></tr><tr><td class="muted">Traders</td><td class="num">${esc(m.traderCount)}</td></tr></table>
    <div class="row">${marketActions(m)}<a class="btn ghost sm" href="/markets/${esc(m.marketId)}">View on site</a></div></section>
  <section class="card pad2 sec"><div class="label">Settlement preview (client.markets.settlementPreview)</div>${panel(preview)}</section>
</div>
<section class="sec"><div class="sec-h"><h2>Recent trades</h2><span class="sub">client.markets.trades</span></div><div class="card">${
    tradeList
      ? tradeList.length
        ? `<div class="tbl"><table><tr><th>When</th><th>Side</th><th>Outcome</th><th class="r">Shares</th><th class="r">Price</th><th class="r">Amount</th></tr>${tradeList
            .map((t) => `<tr><td class="num dim">${esc(when(String(t.at ?? t.createdAt ?? '')))}</td><td class="${t.side === 'sell' ? 'neg' : 'pos'}">${esc(t.side)}</td><td>${esc(outcomeTitle(m, String(t.outcomeId ?? '')))}</td><td class="r num">${esc(fmtShares(Number(t.shares)))}</td><td class="r num">${esc(cents(Number(t.price)))}</td><td class="r num">${esc(satsShort(String(t.amountSats ?? '')))}</td></tr>`)
            .join('')}</table></div>`
        : '<p class="muted pad">No trades yet.</p>'
      : `<div class="pad">${panel(trades)}</div>`
  }</div></section>`;
}

export function adminEvents(d: { hook: { url: string | null; enabled: boolean } | null; deliveries: unknown; events: Array<{ occurredAt: string; type: string; via: string; data: unknown }>; cursor: string; refused: number; lastError: string | null; defaultUrl: string }): string {
  return `<div class="page-h"><h1>Events</h1><form method="post" action="/admin/events/poll" class="more"><button class="btn ghost">Read new events now</button></form></div>
<p class="muted" style="margin:0">Handled once by id, whichever way they came: feed (<code>client.events.iterate</code>), webhook (<code>verifyWebhook</code>) or live stream (<code>openEventStream</code>). Cursor <code>${esc(d.cursor)}</code> · refused webhooks (bad signature): ${d.refused}${d.lastError ? ` · <span class="neg">last error: ${esc(d.lastError)}</span>` : ''}</p>
<div class="two">
  <section class="card pad2 sec"><div class="label">Webhook (client.webhook.set)</div>
    <form method="post" action="/admin/webhook" class="row"><input name="url" value="${esc(d.hook?.url ?? d.defaultUrl)}" style="flex:1;min-width:240px" aria-label="Webhook URL"><select name="enabled" aria-label="Enabled"><option value="true">enabled</option><option value="false"${d.hook && !d.hook.enabled ? ' selected' : ''}>paused</option></select><button class="btn">Save</button></form>
    ${d.hook ? jsonBlock(d.hook) : '<p class="dim" style="margin:0">Not available.</p>'}</section>
  <section class="card pad2 sec"><div class="label">Deliveries, Predyx side (client.webhook.deliveries)</div>${d.deliveries ? jsonBlock(d.deliveries) : '<p class="dim" style="margin:0">Not available.</p>'}</section>
</div>
<section class="card"><div class="tbl"><table><tr><th>When</th><th>Type</th><th>Via</th><th>Data</th></tr>${d.events
    .map((e) => `<tr><td class="num dim" style="white-space:nowrap">${esc(when(e.occurredAt))}</td><td>${esc(e.type)}</td><td><span class="pill">${esc(e.via)}</span></td><td><code style="color:var(--text2)">${esc(JSON.stringify(e.data).slice(0, 220))}</code></td></tr>`)
    .join('') || '<tr><td colspan="4" class="muted">No events handled yet.</td></tr>'}</table></div></section>`;
}

// ------------------------------------------------------------------ small pages

export const notFound = () => `<section class="card empty"><h2>Not found</h2><p>That page or market does not exist.</p><a class="btn" href="/">Home</a></section>`;
export const back = () => `<p><a class="btn ghost" href="/" data-back>Back</a></p>`;

export { sats };
