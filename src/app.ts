import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { PredyxApiError, PredyxNetworkError, type Market, type Middleware } from '@predyx/partner-sdk';
import type { DemoConfig } from './config.ts';
import { EventSync } from './events.ts';
import { HttpError, json, readBody, readForm, redirect, send } from './http.ts';
import { esc, jsonBlock, layout, loginPage, sats, stat } from './pages.ts';
import type { Predyx } from './predyx.ts';
import { Sessions } from './session.ts';
import type { DemoStore } from './store.ts';

type Req = IncomingMessage & { demoUser?: string | null };

/**
 * The demo partner site. Every Predyx call is one SDK method on `predyx.client`; search this
 * file for `client.` to see the whole integration.
 */
export class DemoApp {
  readonly events: EventSync;
  private readonly cfg: DemoConfig;
  private readonly predyx: Predyx;
  private readonly store: DemoStore;
  private readonly sessions: Sessions;
  private readonly uiKit: Middleware<Req>;

  constructor(cfg: DemoConfig, predyx: Predyx, store: DemoStore) {
    this.cfg = cfg;
    this.predyx = predyx;
    this.store = store;
    this.sessions = new Sessions(cfg.sessionSecret, cfg.publicUrl.startsWith('https://'));
    this.events = new EventSync(predyx.client, store);
    // UI kit backend: the browser widget talks to /predyx/*, this middleware signs the calls
    // and only ever acts for the logged-in user.
    this.uiKit = predyx.client.handler<Req>({ getUserId: (req) => req.demoUser ?? null });
  }

  server(): Server {
    return createServer((req, res) => {
      void this.route(req as Req, res).catch((err) => this.fail(res, err));
    });
  }

  private get client() {
    return this.predyx.client;
  }

  // ------------------------------------------------------------------ routing

  private async route(req: Req, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://demo.local');
    const path = url.pathname;
    const method = req.method ?? 'GET';
    const q = { msg: url.searchParams.get('msg'), err: url.searchParams.get('err') };
    req.demoUser = this.sessions.userId(req.headers.cookie);

    if (path === '/health') return json(res, 200, { ok: true, mode: this.cfg.mode, events: { cursor: this.store.eventCursor, lastError: this.events.lastError } });
    if (path === '/webhooks/predyx' && method === 'POST') return this.webhook(req, res);
    if (path.startsWith('/predyx/')) return this.uiKit(req, res, () => json(res, 404, { error: 'not_found' }));

    if (method === 'POST') this.checkOrigin(req);

    if (path === '/' && method === 'GET') return req.demoUser ? redirect(res, '/app') : this.page(res, { title: 'Log in' }, loginPage());
    if (path === '/login' && method === 'POST') return this.login(req, res);
    if (path === '/logout' && method === 'POST') return redirect(res, '/', { 'set-cookie': this.sessions.clear() });

    if (path.startsWith('/app')) {
      if (!req.demoUser) return redirect(res, '/');
      const user = req.demoUser;
      if (path === '/app' && method === 'GET') return this.marketsPage(res, user, q);
      if (path === '/app/portfolio' && method === 'GET') return this.portfolioPage(res, user, q);
      const m = /^\/app\/markets\/([^/]+)$/.exec(path);
      if (m && method === 'GET') return this.marketPage(res, user, decodeURIComponent(m[1]!), q);
      if (path === '/app/trade' && method === 'POST') return this.trade(req, res, user);
      if (path === '/app/order' && method === 'POST') return this.order(req, res, user);
      const c = /^\/app\/orders\/([^/]+)\/cancel$/.exec(path);
      if (c && method === 'POST') return this.cancelOrder(req, res, user, decodeURIComponent(c[1]!));
    }

    if (path.startsWith('/admin')) {
      if (!this.isAdmin(req)) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="partner demo admin", charset="UTF-8"' });
        return void res.end('admin password required');
      }
      return this.admin(req, res, path, method, q);
    }

    send(res, 404, this.view({ title: 'Not found' }, '<h1>Not found</h1>'));
  }

  // ------------------------------------------------------------------ user side

  private async login(req: Req, res: ServerResponse): Promise<void> {
    const name = (await readForm(req)).name ?? '';
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(name)) return redirect(res, '/?err=' + encodeURIComponent('Use letters, digits, dot, dash or underscore'));
    // The partner picks the externalUserId (its own user id); creating twice returns the same user.
    const externalUserId = `demo-${name.toLowerCase()}`;
    const created = await this.client.users.create({ externalUserId, displayName: name });
    if (!this.store.user(externalUserId)) this.store.addUser({ externalUserId, displayName: name, createdAt: created.createdAt ?? new Date().toISOString() });
    redirect(res, '/app', { 'set-cookie': this.sessions.cookie(externalUserId) });
  }

  private async marketsPage(res: ServerResponse, user: string, q: Flash): Promise<void> {
    const [me, list] = await Promise.all([this.client.users.get(user), this.client.markets.list({ status: 'open', limit: 50 })]);
    const rows = await Promise.all(list.markets.map(async (m) => ({ m, prices: await this.prices(m) })));
    const body = `<h1>Markets</h1>
<div class="grid">${stat('Your balance', sats(me.availableSats))}${stat('Locked in orders', sats(me.lockedSats))}</div>
<h2>Open markets</h2>
${rows.length ? `<table><tr><th>Market</th><th>Outcomes</th><th>Ends</th></tr>${rows
      .map(({ m, prices }) => `<tr><td><a href="/app/markets/${esc(m.marketId)}">${esc(m.title)}</a></td><td>${m.outcomes.map((o) => `${esc(o.title)} <b>${pct(prices.get(o.outcomeId))}</b>`).join(' · ')}</td><td class="muted">${esc(day(m.endTime))}</td></tr>`)
      .join('')}</table>` : '<p class="muted">No open markets yet. Create one in Admin → Markets.</p>'}
<p class="muted">If your balance is 0, give yourself some in Admin → Users (the partner's treasury allocates to its users).</p>`;
    this.page(res, { title: 'Markets', user, ...q }, body);
  }

  private async marketPage(res: ServerResponse, user: string, marketId: string, q: Flash): Promise<void> {
    const [m, me] = await Promise.all([this.client.markets.get(marketId), this.client.users.get(user)]);
    const prices = await this.prices(m);
    const orders = await this.client.users.orders(user, marketId).catch(() => null);
    const options = m.outcomes.map((o) => `<option value="${esc(o.outcomeId)}">${esc(o.title)} (${pct(prices.get(o.outcomeId))})</option>`).join('');
    const body = `<h1>${esc(m.title)}</h1>
<p class="muted">${esc(m.description ?? '')} <span class="pill">${esc(m.status)}</span> ends ${esc(day(m.endTime))}</p>
<div class="grid">${m.outcomes.map((o) => stat(o.title, pct(prices.get(o.outcomeId)))).join('')}${stat('Your balance', sats(me.availableSats))}</div>
<h2>Buy (amount in sats) or sell (shares) at the market price</h2>
<form method="post" action="/app/trade" class="inline card">
  <input type="hidden" name="marketId" value="${esc(m.marketId)}">
  <select name="outcomeId">${options}</select>
  <select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select>
  <input name="amount" placeholder="sats to spend / shares to sell" required inputmode="numeric">
  <button>Place trade</button>
</form>
<h2>Limit or stop order</h2>
<form method="post" action="/app/order" class="inline card">
  <input type="hidden" name="marketId" value="${esc(m.marketId)}">
  <select name="outcomeId">${options}</select>
  <select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select>
  <select name="type"><option value="limit">Limit</option><option value="stop">Stop</option></select>
  <input name="shares" placeholder="shares" required inputmode="decimal" size="8">
  <input name="price" placeholder="price 0.01–0.99" inputmode="decimal" size="10">
  <input name="stopPrice" placeholder="stop price (stop only)" inputmode="decimal" size="14">
  <button>Place order</button>
</form>
<h2>Your orders here</h2>${orders ? ordersTable(orders, m.marketId) : '<p class="muted">Not available.</p>'}`;
    this.page(res, { title: m.title, user, ...q }, body);
  }

  private async portfolioPage(res: ServerResponse, user: string, q: Flash): Promise<void> {
    const [me, positions, tx] = await Promise.all([
      this.client.users.get(user),
      this.client.users.positions(user, { status: 'all', limit: 50 }).catch(unavailable),
      this.client.users.transactions(user, { limit: 25 }).catch(unavailable),
    ]);
    const body = `<h1>Portfolio</h1>
<div class="grid">${stat('Available', sats(me.availableSats))}${stat('Locked', sats(me.lockedSats))}</div>
<h2>Positions</h2>${jsonBlock(positions)}
<h2>Recent transactions</h2>${jsonBlock(tx)}`;
    this.page(res, { title: 'Portfolio', user, ...q }, body);
  }

  private async trade(req: Req, res: ServerResponse, user: string): Promise<void> {
    const f = await readForm(req);
    const back = `/app/markets/${encodeURIComponent(f.marketId ?? '')}`;
    const amount = f.amount ?? '';
    const result =
      f.side === 'sell'
        ? await this.client.trades.create({ externalUserId: user, marketId: f.marketId!, outcomeId: f.outcomeId!, side: 'sell', shares: Number(amount) })
        : await this.client.trades.create({ externalUserId: user, marketId: f.marketId!, outcomeId: f.outcomeId!, side: 'buy', amountSats: wholeSats(amount) });
    redirect(res, `${back}?msg=${encodeURIComponent(`Trade done: ${short(result)}`)}`);
  }

  private async order(req: Req, res: ServerResponse, user: string): Promise<void> {
    const f = await readForm(req);
    const num = (v: string | undefined) => (v ? Number(v) : undefined);
    const result = await this.client.orders.create({
      externalUserId: user,
      marketId: f.marketId!,
      outcomeId: f.outcomeId!,
      side: f.side === 'sell' ? 'sell' : 'buy',
      type: f.type === 'stop' ? 'stop' : 'limit',
      shares: Number(f.shares),
      price: num(f.price),
      stopPrice: num(f.stopPrice),
    });
    redirect(res, `/app/markets/${encodeURIComponent(f.marketId ?? '')}?msg=${encodeURIComponent(`Order placed: ${short(result)}`)}`);
  }

  private async cancelOrder(req: Req, res: ServerResponse, user: string, orderId: string): Promise<void> {
    const f = await readForm(req);
    await this.client.orders.cancel(orderId, user);
    redirect(res, `/app/markets/${encodeURIComponent(f.marketId ?? '')}?msg=Order+cancelled`);
  }

  // ------------------------------------------------------------------ admin (the partner's back office)

  private async admin(req: Req, res: ServerResponse, path: string, method: string, q: Flash): Promise<void> {
    const v = { title: 'Admin', admin: true, ...q };
    if (path === '/admin' && method === 'GET') {
      const [b, rec] = await Promise.all([this.client.balance(), this.client.reconciliation().catch((e) => ({ unavailable: String((e as Error).message) }))]);
      const body = `<h1>Treasury</h1>
<div class="grid">${stat('Treasury available', sats(b.availableSats))}${stat('Given to users', sats(b.allocatedAvailableSats))}${stat('In markets', sats(b.marketsSats))}${stat('Total', sats(b.totalSats))}${stat('Users', esc(b.subUserCount))}</div>
<h2>Deposit (Lightning invoice to the treasury)</h2>
<form method="post" action="/admin/deposit" class="inline card"><input name="amountSats" placeholder="sats" required inputmode="numeric"><button>Create invoice</button></form>
<p class="muted">Withdrawals are requested in the partner panel (partners.predyx.com) with a second factor; the API only lists them.</p>
<h2>Reconciliation</h2>${jsonBlock(rec)}`;
      return this.page(res, v, body);
    }
    if (path === '/admin/deposit' && method === 'POST') {
      const f = await readForm(req);
      const d = await this.client.deposits.create({ amountSats: wholeSats(f.amountSats ?? '') });
      return this.page(res, v, `<h1>Deposit created</h1><p class="muted">Pay the invoice with any Lightning wallet; the treasury balance moves when it settles.</p>${jsonBlock(d)}<p><a href="/admin">Back</a></p>`);
    }
    if (path === '/admin/users' && method === 'GET') {
      const list = await this.client.users.list({ sort: 'created_desc', limit: 100 });
      const body = `<h1>Users</h1>
<h2>Give or take back balance</h2>
<form method="post" action="/admin/allocate" class="inline card">
  <select name="externalUserId">${list.users.map((u) => `<option>${esc(u.externalUserId)}</option>`).join('')}</select>
  <input name="amountSats" placeholder="sats" required inputmode="numeric">
  <select name="direction"><option value="allocate">Give (treasury → user)</option><option value="takeBack">Take back (user → treasury)</option></select>
  <button>Move</button>
</form>
<h2>Create users in bulk (one id per line)</h2>
<form method="post" action="/admin/users/bulk" class="card"><textarea name="ids" placeholder="demo-user-2&#10;demo-user-3"></textarea><p><button>Create</button></p></form>
<h2>All users</h2>
<table><tr><th>externalUserId</th><th>Available</th><th>Locked</th><th>Status</th></tr>${list.users
        .map((u) => `<tr><td>${esc(u.externalUserId)}</td><td>${sats(u.availableSats)}</td><td>${sats(u.lockedSats)}</td><td>${esc(u.status)}</td></tr>`)
        .join('')}</table>`;
      return this.page(res, v, body);
    }
    if (path === '/admin/allocate' && method === 'POST') {
      const f = await readForm(req);
      const amountSats = wholeSats(f.amountSats ?? '');
      if (f.direction === 'takeBack') await this.client.users.takeBack(f.externalUserId!, { amountSats });
      else await this.client.users.allocate(f.externalUserId!, { amountSats });
      return redirect(res, `/admin/users?msg=${encodeURIComponent(`${f.direction === 'takeBack' ? 'Took back' : 'Gave'} ${amountSats} sat ${f.direction === 'takeBack' ? 'from' : 'to'} ${f.externalUserId}`)}`);
    }
    if (path === '/admin/users/bulk' && method === 'POST') {
      const ids = [...new Set(((await readForm(req)).ids ?? '').split(/\s+/).filter(Boolean))].slice(0, 100);
      if (!ids.length) return redirect(res, '/admin/users?err=Enter+at+least+one+id');
      const { created, failed } = await this.createUsers(ids);
      const msg = `${created} new of ${ids.length}${failed.length ? `; refused: ${failed.join(', ')}` : ''}`;
      return redirect(res, `/admin/users?${failed.length ? 'err' : 'msg'}=${encodeURIComponent(msg)}`);
    }
    if (path === '/admin/markets' && method === 'GET') {
      const list = await this.client.markets.list({ status: 'all', limit: 100 });
      const body = `<h1>Markets</h1>
<h2>New market</h2>
<form method="post" action="/admin/markets" class="card">
  <p><input name="title" placeholder="Question, e.g. Will it rain in Istanbul tomorrow?" required maxlength="200" style="width:100%"></p>
  <p><textarea name="outcomes" placeholder="One outcome per line (leave empty for Yes / No)"></textarea></p>
  <p class="inline" style="display:flex;gap:8px;flex-wrap:wrap"><input name="days" value="7" size="4" inputmode="numeric"> days &nbsp; <input name="liquiditySats" placeholder="liquidity sats" inputmode="numeric"> <button>Create</button></p>
</form>
<h2>All markets</h2>
<table><tr><th>Market</th><th>Status</th><th>Actions</th></tr>${list.markets.map((m) => marketRow(m)).join('')}</table>`;
      return this.page(res, v, body);
    }
    if (path === '/admin/markets' && method === 'POST') {
      const f = await readForm(req);
      const lines = (f.outcomes ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
      const days = Math.min(365, Math.max(1, Number(f.days) || 7));
      const m = await this.client.markets.create({
        title: f.title!,
        type: lines.length > 2 ? 'multiple' : 'binary',
        outcomes: (lines.length >= 2 ? lines : ['Yes', 'No']).map((title) => ({ title })),
        endTime: new Date(Date.now() + days * 86_400_000).toISOString(),
        ...(f.liquiditySats ? { liquiditySats: wholeSats(f.liquiditySats) } : {}),
      });
      return redirect(res, `/admin/markets?msg=${encodeURIComponent(`Created ${m.title}`)}`);
    }
    const act = /^\/admin\/markets\/([^/]+)\/(pause|resume|void|resolve)$/.exec(path);
    if (act && method === 'POST') {
      const [, id, action] = act as unknown as [string, string, string];
      const marketId = decodeURIComponent(id);
      if (action === 'pause') await this.client.markets.pause(marketId);
      if (action === 'resume') await this.client.markets.resume(marketId);
      if (action === 'void') await this.client.markets.void(marketId);
      if (action === 'resolve') await this.client.markets.resolve(marketId, (await readForm(req)).winningOutcomeId ?? '');
      return redirect(res, `/admin/markets?msg=${encodeURIComponent(`${action}: done`)}`);
    }
    if (path === '/admin/events' && method === 'GET') {
      const [hook, deliveries] = await Promise.all([this.client.webhook.get().catch(() => null), this.client.webhook.deliveries({ limit: 20 }).catch(() => null)]);
      const body = `<h1>Events</h1>
<p class="muted">Handled once by id, whichever way they came: feed (<code>client.events.iterate</code>), webhook, or live stream. Cursor <code>${esc(this.store.eventCursor)}</code>. Refused webhooks (bad signature): ${this.store.webhookRefused}. ${this.events.lastError ? `<span style="color:var(--bad)">Last error: ${esc(this.events.lastError)}</span>` : ''}</p>
<form method="post" action="/admin/events/poll" class="inline"><button class="ghost">Read new events now</button></form>
<h2>Webhook</h2>
<form method="post" action="/admin/webhook" class="inline card"><input name="url" value="${esc(hook?.url ?? `${this.cfg.publicUrl}/webhooks/predyx`)}" size="50"><select name="enabled"><option value="true">enabled</option><option value="false"${hook && !hook.enabled ? ' selected' : ''}>paused</option></select><button>Save</button></form>
${hook ? jsonBlock(hook) : ''}
<h2>Last handled events</h2>
<table><tr><th>When</th><th>Type</th><th>Via</th><th>Data</th></tr>${this.store
        .events(100)
        .map((e) => `<tr><td class="muted">${esc(e.occurredAt)}</td><td>${esc(e.type)}</td><td><span class="pill">${esc(e.via)}</span></td><td><code>${esc(JSON.stringify(e.data)).slice(0, 300)}</code></td></tr>`)
        .join('')}</table>
<h2>Webhook deliveries (Predyx side)</h2>${deliveries ? jsonBlock(deliveries) : '<p class="muted">Not available.</p>'}`;
      return this.page(res, v, body);
    }
    if (path === '/admin/events/poll' && method === 'POST') {
      const n = await this.events.poll();
      return redirect(res, `/admin/events?msg=${n}+new+events`);
    }
    if (path === '/admin/webhook' && method === 'POST') {
      const f = await readForm(req);
      await this.client.webhook.set({ url: f.url, enabled: f.enabled !== 'false' });
      return redirect(res, '/admin/events?msg=Webhook+saved');
    }
    send(res, 404, this.view(v, '<h1>Not found</h1>'));
  }

  /**
   * Up to 100 users in one call (`users.createMany`). Existing users come back with
   * created=false; a refused user (e.g. the sub-user limit) is its own row, the rest still go in.
   * Returns how many were new and the refusals.
   */
  async createUsers(ids: string[]): Promise<{ created: number; failed: string[] }> {
    const r = await this.client.users.createMany(ids.map((externalUserId) => ({ externalUserId })));
    const failed: string[] = [];
    for (const row of r.users) {
      if (!row.ok) {
        failed.push(`${row.externalUserId}: ${row.error.code ?? row.error.status}`);
        continue;
      }
      if (!this.store.user(row.externalUserId)) this.store.addUser({ externalUserId: row.externalUserId, displayName: row.displayName ?? row.externalUserId, createdAt: row.createdAt });
    }
    return { created: r.created, failed };
  }

  // ------------------------------------------------------------------ webhooks

  private async webhook(req: Req, res: ServerResponse): Promise<void> {
    if (!this.cfg.webhookPublicKeyPem) return json(res, 503, { error: 'webhook verification is not configured (PREDYX_WEBHOOK_PUBLIC_KEY)' });
    const raw = await readBody(req);
    const sig = req.headers['predyx-signature'];
    const out = this.events.webhook(raw, Array.isArray(sig) ? sig[0] : sig, this.cfg.webhookPublicKeyPem);
    json(res, out.status, out.body);
  }

  // ------------------------------------------------------------------ helpers

  private async prices(m: Market): Promise<Map<string, number>> {
    try {
      const p = (await this.client.markets.prices(m.marketId)) as { outcomes?: Array<{ outcomeId: string; price: number }> };
      return new Map((p.outcomes ?? []).map((o) => [o.outcomeId, Number(o.price)]));
    } catch {
      return new Map();
    }
  }

  private isAdmin(req: Req): boolean {
    const h = req.headers.authorization ?? '';
    if (!h.startsWith('Basic ')) return false;
    const pass = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':').slice(1).join(':');
    const a = Buffer.from(pass);
    const b = Buffer.from(this.cfg.adminPassword);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /**
   * Forms post back to this site only (the admin uses basic auth, which a browser would send
   * cross-site). Same site = the Origin is DEMO_PUBLIC_URL, or the address the browser used for this
   * very request (Host), so 127.0.0.1 and localhost both work; another site's Origin never matches.
   */
  private checkOrigin(req: Req): void {
    const origin = req.headers.origin;
    if (!origin || origin === 'null') {
      if (origin === 'null') throw new HttpError(403, 'cross-site form post refused');
      return;
    }
    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      throw new HttpError(403, 'cross-site form post refused');
    }
    if (origin === new URL(this.cfg.publicUrl).origin) return;
    if (req.headers.host && host === req.headers.host) return;
    throw new HttpError(403, 'cross-site form post refused');
  }

  private view(o: Omit<Parameters<typeof layout>[0], 'mode'>, body: string): string {
    return layout({ ...o, mode: this.cfg.mode }, body);
  }

  private page(res: ServerResponse, o: Omit<Parameters<typeof layout>[0], 'mode'>, body: string): void {
    send(res, 200, this.view(o, body));
  }

  /** Predyx errors are shown as they come (status, code, request id), so a partner sees what to handle. */
  private fail(res: ServerResponse, err: unknown): void {
    if (res.headersSent) return void res.end();
    if (err instanceof HttpError) return send(res, err.status, this.view({ title: 'Error', err: err.message }, ''));
    if (err instanceof PredyxApiError) {
      const text = `Predyx said ${err.status}${err.code ? ` ${err.code}` : ''}: ${err.message}${err.requestId ? ` (request ${err.requestId})` : ''}`;
      return send(res, err.status === 404 ? 404 : 400, this.view({ title: 'Predyx error', err: text }, '<p><a href="javascript:history.back()">Back</a></p>'));
    }
    if (err instanceof PredyxNetworkError) return send(res, 502, this.view({ title: 'Predyx unreachable', err: `Could not reach Predyx: ${err.message}` }, ''));
    console.error('demo: unexpected error', err);
    send(res, 500, this.view({ title: 'Error', err: 'Unexpected error, see the server log' }, ''));
  }
}

type Flash = { msg: string | null; err: string | null };

function wholeSats(v: string): string {
  if (!/^[1-9]\d{0,15}$/.test(v.replace(/[,_\s]/g, ''))) throw new HttpError(400, 'Amount must be a whole number of sats');
  return v.replace(/[,_\s]/g, '');
}

/** For read-only panels: show why a call failed instead of failing the whole page. */
const unavailable = (err: unknown) => ({ unavailable: err instanceof PredyxApiError ? `${err.status} ${err.code ?? ''}`.trim() : String((err as Error).message) });

const pct = (p: number | undefined) => (p === undefined || Number.isNaN(p) ? '–' : `${Math.round(p * 100)}%`);
const day = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : '–');
const short = (v: unknown) => JSON.stringify(v).slice(0, 220);

function marketRow(m: Market): string {
  const id = esc(m.marketId);
  const btn = (action: string, label: string) => `<form method="post" action="/admin/markets/${id}/${action}"><button class="ghost">${label}</button></form>`;
  const resolve = `<form method="post" action="/admin/markets/${id}/resolve" class="inline"><select name="winningOutcomeId">${m.outcomes.map((o) => `<option value="${esc(o.outcomeId)}">${esc(o.title)}</option>`).join('')}</select><button>Resolve</button></form>`;
  const open = m.status === 'open' || m.status === 'paused';
  return `<tr><td><a href="/app/markets/${id}">${esc(m.title)}</a><div class="muted">${id}</div></td><td><span class="pill">${esc(m.status)}</span></td><td class="inline" style="display:flex;gap:6px;flex-wrap:wrap">${open ? (m.status === 'paused' ? btn('resume', 'Resume') : btn('pause', 'Pause')) + resolve + btn('void', 'Void') : ''}</td></tr>`;
}

function ordersTable(orders: unknown, marketId: string): string {
  const list = (Array.isArray(orders) ? orders : ((orders as { orders?: unknown[] })?.orders ?? [])) as Array<Record<string, unknown>>;
  if (!list.length) return '<p class="muted">No orders.</p>';
  return `<table><tr><th>Order</th><th>Side</th><th>Shares</th><th>Price</th><th>Status</th><th></th></tr>${list
    .map((o) => {
      const id = String(o.orderId ?? o.id ?? '');
      return `<tr><td class="muted">${esc(id)}</td><td>${esc(o.side)}</td><td>${esc(o.shares ?? o.remainingShares)}</td><td>${esc(o.price ?? o.stopPrice)}</td><td>${esc(o.status)}</td><td>${
        id ? `<form method="post" action="/app/orders/${esc(id)}/cancel"><input type="hidden" name="marketId" value="${esc(marketId)}"><button class="ghost">Cancel</button></form>` : ''
      }</td></tr>`;
    })
    .join('')}</table>`;
}
