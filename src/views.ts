import type { Market } from '@predyxcom/partner-sdk';
import { cents, esc, jsonBlock, label, satsCompact, satsShort, stat, when } from './pages.ts';

/**
 * HTML for each page. The user pages are made of the partner UI kit's components only (they load
 * their data through the SDK handler at /predyx/*); this file only places them. The admin pages
 * are the partner's back office: server-side forms over the SDK, which the kit (an end-user
 * toolkit whose handler never exposes admin operations) does not cover.
 */

type Json = Record<string, unknown>;

export const errorOf = (r: unknown): string | null => ((r as { unavailable?: string } | null)?.unavailable ? String((r as { unavailable: string }).unavailable) : null);

/** Categories of the given markets, most markets first (for the header links). */
export function categoriesOf(markets: Market[]): string[] {
  const n = new Map<string, number>();
  for (const m of markets) for (const c of m.categories ?? []) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

const outcomeTitle = (m: Market | undefined, outcomeId: string | null): string => {
  if (!m || !outcomeId) return '–';
  const direct = m.outcomes.find((o) => o.outcomeId === outcomeId);
  if (direct) return direct.title;
  const no = m.outcomes.find((o) => o.noOutcomeId === outcomeId);
  return no ? `${no.title}: No` : '–';
};

const fmtShares = (n: number | null) => (n === null || Number.isNaN(n) ? '–' : n.toLocaleString('en', { maximumFractionDigits: 2 }));

// ------------------------------------------------------------------ user pages (UI kit)

const MARKET_HREF = '/markets/{id}';
/** Every market list and card opens the trade panel in place on Yes / No (like the Predyx client). */
const LIST = `href="${MARKET_HREF}" quick-trade`;

/**
 * Home, in the order of the Predyx client's home page: featured markets (a carousel) next to the
 * portfolio, the category strip, one-tap picks ending soonest, then the trending markets 20 at a
 * time with infinite scroll; the categories again as tiles at the end.
 */
export function home(): string {
  return `<section class="hero">
  <predyx-markets layout="carousel" card="featured" sort="volume" max="5" no-header no-search no-filters ${LIST}></predyx-markets>
  <predyx-portfolio-summary href="/portfolio" market-href="${MARKET_HREF}" sign-in-href="/login"></predyx-portfolio-summary>
</section>
<predyx-categories layout="chips" no-header href="/markets?category={category}" all-href="/markets"></predyx-categories>
<predyx-markets heading="Quick predict" layout="strip" card="quick" type="binary" sort="ending" max="10" no-search no-filters more-href="/markets?sort=ending" ${LIST}></predyx-markets>
<predyx-markets heading="Trending" card="spark" sort="trending" limit="20" infinite no-search no-filters more-href="/markets" ${LIST}></predyx-markets>
<predyx-categories href="/markets?category={category}"></predyx-categories>`;
}

/** All markets: search, sorts, status, category, end date, type, volume and watchlist filters; grid or table; infinite scroll. */
export function markets(d: { category: string; query: string; status: 'open' | 'resolved'; sort: string; watchlist?: boolean }): string {
  const attrs = [
    d.category ? ` category="${esc(d.category)}"` : '',
    d.query ? ` q="${esc(d.query)}"` : '',
    d.status !== 'open' ? ` status="${d.status}"` : '',
    ['trending', 'newest', 'ending', 'volume'].includes(d.sort) ? ` sort="${d.sort}"` : '',
    d.watchlist ? ' watchlist' : '',
  ].join('');
  const heading = d.watchlist ? 'Watchlist' : d.category ? esc(label(d.category)) : 'Markets';
  return `<predyx-markets heading="${heading}"${attrs} limit="30" infinite ${LIST}></predyx-markets>`;
}

/** One market: header, chart, order book, recent trades, trade panel; the user's orders; more in its category. */
export function market(d: { m: Market; outcomeId: string | null }): string {
  const m = d.m;
  const cat = m.categories?.[0];
  return `<div class="crumbs"><a href="/markets">Markets</a>${cat ? `<span>/</span><a href="/markets?category=${encodeURIComponent(cat)}">${esc(label(cat))}</a>` : ''}</div>
<predyx-market market-id="${esc(m.marketId)}"${d.outcomeId ? ` outcome-id="${esc(d.outcomeId)}"` : ''}></predyx-market>
<predyx-orders class="card pad2" market-id="${esc(m.marketId)}"></predyx-orders>
<predyx-markets heading="${cat ? `More in ${esc(label(cat))}` : 'More markets'}"${cat ? ` category="${esc(cat)}"` : ''} exclude="${esc(m.marketId)}" card="spark" max="3" hide-empty no-search no-filters more-href="/markets${cat ? `?category=${encodeURIComponent(cat)}` : ''}" ${LIST}></predyx-markets>`;
}

/** Balance, positions (open / settled / all) with P&L, open orders; transactions. */
export function portfolio(): string {
  return `<predyx-portfolio market-href="${MARKET_HREF}"></predyx-portfolio>
<predyx-transactions market-href="${MARKET_HREF}"></predyx-transactions>`;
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

