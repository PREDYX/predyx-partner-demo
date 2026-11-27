import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { PredyxApiError, PredyxNetworkError, type Market, type Middleware, type PartnerEvent } from '@predyx/partner-sdk';
import type { DemoConfig } from './config.ts';
import { EventSync } from './events.ts';
import { HttpError, json, readBody, readForm, redirect, send } from './http.ts';
import { layout, loginPage, type LayoutOpts } from './pages.ts';
import type { Predyx } from './predyx.ts';
import { Sessions } from './session.ts';
import type { DemoStore } from './store.ts';
import * as v from './views.ts';

type Req = IncomingMessage & { demoUser?: string | null };
type Flash = { msg: string | null; err: string | null };
type Me = { externalUserId: string; displayName?: string | null; availableSats?: string; lockedSats?: string };

/**
 * The demo partner site. Every Predyx call is one SDK method on `predyx.client`; search this
 * file for `client.` to see the whole integration. src/views.ts only turns the answers into HTML.
 */
export class DemoApp {
  readonly events: EventSync;
  private readonly cfg: DemoConfig;
  private readonly predyx: Predyx;
  private readonly store: DemoStore;
  private readonly sessions: Sessions;
  private readonly uiKit: Middleware<Req>;
  private readonly assets: Map<string, { body: Buffer | string; type: string }>;
  /** Browsers listening on /predyx/events (server-sent events), with the user they are for. */
  private readonly listeners = new Set<{ user: string | null; res: ServerResponse }>();
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(cfg: DemoConfig, predyx: Predyx, store: DemoStore) {
    this.cfg = cfg;
    this.predyx = predyx;
    this.store = store;
    this.sessions = new Sessions(cfg.sessionSecret, cfg.publicUrl.startsWith('https://'));
    this.events = new EventSync(predyx.client, store);
    // Whatever way an event arrives (feed, webhook, live stream), pass it on to the browsers it concerns.
    this.events.onEvent((e) => this.relay(e));
    // UI kit backend: the browser components talk to /predyx/*, this middleware signs the calls
    // and only ever acts for the logged-in user. The API key never reaches the browser.
    this.uiKit = predyx.client.handler<Req>({ getUserId: (req) => req.demoUser ?? null, stripPrefix: '/predyx' });
    this.assets = loadAssets(cfg);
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
    const q: Flash = { msg: url.searchParams.get('msg'), err: url.searchParams.get('err') };
    req.demoUser = this.sessions.userId(req.headers.cookie);
    const user = req.demoUser;

    if (path === '/health') return json(res, 200, { ok: true, mode: this.cfg.mode, events: { cursor: this.store.eventCursor, lastError: this.events.lastError } });
    if (path === '/webhooks/predyx' && method === 'POST') return this.webhook(req, res);
    // Routes the SDK handler does not have yet, for the UI kit: the user's transactions, a
    // market's recent trades, and live account / market events.
    if (path === '/predyx/me/transactions' && method === 'GET') return this.transactions(res, user, url);
    const tr = /^\/predyx\/markets\/([0-9a-f-]{36})\/trades$/i.exec(path);
    if (tr && method === 'GET') return this.marketTrades(res, tr[1]!, url);
    if (path === '/predyx/events' && method === 'GET') return this.eventsStream(req, res, user);
    if (path.startsWith('/predyx/')) return this.uiKit(req, res, () => json(res, 404, { error: 'not_found' }));
    if (path.startsWith('/assets/') && method === 'GET') return this.asset(res, path);

    if (method === 'POST') this.checkOrigin(req);

    // Pages: the UI kit's components, which load their data from /predyx/*. Markets are public;
    // trading and the portfolio need a login.
    if (path === '/' && method === 'GET') return this.userPage(res, user, { title: 'Prediction markets', active: 'home', ...q }, v.home());
    if (path === '/markets' && method === 'GET') {
      const status = url.searchParams.get('status') === 'resolved' ? 'resolved' : 'open';
      const query = (url.searchParams.get('q') ?? '').trim();
      return this.userPage(res, user, { title: 'Markets', active: 'markets', query, ...q }, v.markets({ category: url.searchParams.get('category') ?? '', query, status, sort: url.searchParams.get('sort') ?? '' }));
    }
    // The visitor's watchlist (kept in the browser by the UI kit).
    if (path === '/watchlist' && method === 'GET') return this.userPage(res, user, { title: 'Watchlist', active: 'watchlist', ...q }, v.markets({ category: '', query: '', status: 'open', sort: '', watchlist: true }));
    const mk = /^\/markets\/([^/]+)$/.exec(path);
    if (mk && method === 'GET') return this.marketPage(res, user, decodeURIComponent(mk[1]!), url.searchParams.get('outcome'), q);

    if (path === '/login' && method === 'GET') return user ? redirect(res, safeNext(url.searchParams.get('next'))) : this.page(res, { title: 'Log in', narrow: true, ...q }, loginPage(safeNext(url.searchParams.get('next'))));
    if (path === '/login' && method === 'POST') return this.login(req, res);
    if (path === '/logout' && method === 'POST') return redirect(res, '/', { 'set-cookie': this.sessions.clear() });

    // Old addresses of the first demo.
    if (path === '/app' && method === 'GET') return redirect(res, '/');
    if (path === '/app/portfolio' && method === 'GET') return redirect(res, '/portfolio');
    const old = /^\/app\/markets\/([^/]+)$/.exec(path);
    if (old && method === 'GET') return redirect(res, `/markets/${old[1]}`);

    if (path === '/portfolio' && method === 'GET') {
      if (!user) return redirect(res, `/login?next=${encodeURIComponent(path)}`);
      return this.userPage(res, user, { title: 'Portfolio', active: 'portfolio', ...q }, v.portfolio());
    }

    if (path === '/admin' || path.startsWith('/admin/')) {
      if (!this.isAdmin(req)) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="partner demo admin", charset="UTF-8"' });
        return void res.end('admin password required');
      }
      return this.admin(req, res, path, method, q);
    }

    send(res, 404, this.view({ title: 'Not found' }, v.notFound()), undefined, this.headers());
  }

  // ------------------------------------------------------------------ user side

  private async login(req: Req, res: ServerResponse): Promise<void> {
    const f = await readForm(req);
    const name = f.name ?? '';
    const next = safeNext(f.next);
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(name)) return redirect(res, `/login?next=${encodeURIComponent(next)}&err=${encodeURIComponent('Use letters, digits, dot, dash or underscore')}`);
    // The partner picks the externalUserId (its own user id); creating twice returns the same user.
    const externalUserId = `demo-${name.toLowerCase()}`;
    const created = await this.client.users.create({ externalUserId, displayName: name });
    if (!this.store.user(externalUserId)) this.store.addUser({ externalUserId, displayName: name, createdAt: created.createdAt ?? new Date().toISOString() });
    redirect(res, next, { 'set-cookie': this.sessions.cookie(externalUserId) });
  }

  /** A page of kit components inside the site's header: the header needs the user and the categories. */
  private async userPage(res: ServerResponse, user: string | null | undefined, o: Omit<LayoutOpts, 'mode' | 'brand'>, body: string): Promise<void> {
    const [me, open] = await Promise.all([user ? this.me(user) : null, this.openMarkets()]);
    this.page(res, { ...o, user: me, categories: v.categoriesOf(open) }, body);
  }

  private async marketPage(res: ServerResponse, user: string | null | undefined, marketId: string, outcomeId: string | null, q: Flash): Promise<void> {
    const m = await this.client.markets.get(marketId);
    const outcome = m.outcomes.some((o) => o.outcomeId === outcomeId || o.noOutcomeId === outcomeId) ? outcomeId : null;
    return this.userPage(res, user, { title: m.title, active: 'markets', ...q }, v.market({ m, outcomeId: outcome }));
  }

  /** GET /predyx/markets/:id/trades for the UI kit: a market's recent public trades. */
  private async marketTrades(res: ServerResponse, marketId: string, url: URL): Promise<void> {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 30));
    try {
      json(res, 200, await this.client.markets.trades(marketId, { limit }));
    } catch (err) {
      if (err instanceof PredyxApiError) return json(res, err.status, { error: err.code ?? 'error', message: null });
      json(res, 502, { error: 'upstream_unavailable' });
    }
  }

  /** GET /predyx/me/transactions for the UI kit, for the logged-in user only. */
  private async transactions(res: ServerResponse, user: string | null | undefined, url: URL): Promise<void> {
    if (!user) return json(res, 401, { error: 'not_signed_in' });
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
    try {
      json(res, 200, await this.client.users.transactions(user, { limit }));
    } catch (err) {
      if (err instanceof PredyxApiError) return json(res, err.status, { error: err.code ?? 'error', message: null });
      json(res, 502, { error: 'upstream_unavailable' });
    }
  }

  // ------------------------------------------------------------------ admin (the partner's back office)

  private async admin(req: Req, res: ServerResponse, path: string, method: string, q: Flash): Promise<void> {
    const section = path.startsWith('/admin/users') ? 'users' : path.startsWith('/admin/markets') ? 'markets' : path.startsWith('/admin/events') ? 'events' : 'treasury';
    const page = (title: string, body: string) => this.page(res, { title, admin: true, adminSection: section, ...q }, body);
    if (path === '/admin' && method === 'GET') {
      const [b, rec, withdrawals, fees, platform] = await Promise.all([
        this.client.balance(),
        this.client.reconciliation().catch(unavailable),
        this.client.withdrawals.list({ limit: 10 }).catch(unavailable),
        this.client.fees.get().catch(unavailable),
        this.client.fees.platform().catch(unavailable),
      ]);
      return page('Treasury', v.adminTreasury({ b, rec, withdrawals, fees, platform }));
    }
    if (path === '/admin/deposit' && method === 'POST') {
      const f = await readForm(req);
      const d = await this.client.deposits.create({ amountSats: wholeSats(f.amountSats ?? '') });
      return page('Deposit', v.adminDeposit(d));
    }
    const dep = /^\/admin\/deposits\/([^/]+)$/.exec(path);
    if (dep && method === 'GET') return page('Deposit', v.adminDeposit(await this.client.deposits.get(decodeURIComponent(dep[1]!))));
    if (path === '/admin/users' && method === 'GET') {
      const list = await this.client.users.list({ sort: 'created_desc', limit: 100 });
      return page('Users', v.adminUsers(list.users as Array<Record<string, unknown>>));
    }
    if (path === '/admin/allocate' && method === 'POST') {
      const f = await readForm(req);
      const amountSats = wholeSats(f.amountSats ?? '');
      if (f.direction === 'takeBack') await this.client.users.takeBack(f.externalUserId!, { amountSats });
      else await this.client.users.allocate(f.externalUserId!, { amountSats });
      return redirect(res, `/admin/users?msg=${encodeURIComponent(`${f.direction === 'takeBack' ? 'Took back' : 'Gave'} ${amountSats} sats ${f.direction === 'takeBack' ? 'from' : 'to'} ${f.externalUserId}`)}`);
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
      return page('Markets', v.adminMarkets(list.markets));
    }
    if (path === '/admin/markets' && method === 'POST') {
      const f = await readForm(req);
      const lines = (f.outcomes ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
      const days = Math.min(365, Math.max(1, Number(f.days) || 7));
      const category = (f.category ?? '').trim().toLowerCase();
      const m = await this.client.markets.create({
        title: f.title!,
        ...(f.description ? { description: f.description } : {}),
        ...(category ? { categories: [category] } : {}),
        type: lines.length > 2 ? 'multiple' : 'binary',
        outcomes: (lines.length >= 2 ? lines : ['Yes', 'No']).map((title) => ({ title })),
        endTime: new Date(Date.now() + days * 86_400_000).toISOString(),
        ...(f.liquiditySats ? { liquiditySats: wholeSats(f.liquiditySats) } : {}),
      });
      this.broadcast({ type: 'market.updated', data: { marketId: m.marketId, change: 'created' } });
      return redirect(res, `/admin/markets?msg=${encodeURIComponent(`Created: ${m.title}`)}`);
    }
    const edit = /^\/admin\/markets\/([^/]+)$/.exec(path);
    if (edit) {
      const marketId = decodeURIComponent(edit[1]!);
      if (method === 'GET') {
        const [m, trades, preview] = await Promise.all([this.client.markets.get(marketId), this.client.markets.trades(marketId, { limit: 20 }).catch(unavailable), this.client.markets.settlementPreview(marketId).catch(unavailable)]);
        return page(m.title, v.adminMarket(m, trades, preview));
      }
      if (method === 'POST') {
        const f = await readForm(req);
        const days = f.days ? Math.min(365, Math.max(1, Number(f.days) || 0)) : 0;
        await this.client.markets.update(marketId, {
          ...(f.title ? { title: f.title } : {}),
          ...(f.description !== undefined ? { description: f.description } : {}),
          ...(f.category ? { categories: [f.category.toLowerCase()] } : {}),
          ...(days ? { endTime: new Date(Date.now() + days * 86_400_000).toISOString() } : {}),
        });
        this.broadcast({ type: 'market.updated', data: { marketId, change: 'updated' } });
        return redirect(res, `/admin/markets/${encodeURIComponent(marketId)}?msg=Saved`);
      }
    }
    const act = /^\/admin\/markets\/([^/]+)\/(pause|resume|void|resolve)$/.exec(path);
    if (act && method === 'POST') {
      const [, id, action] = act as unknown as [string, string, string];
      const marketId = decodeURIComponent(id);
      if (action === 'pause') await this.client.markets.pause(marketId);
      if (action === 'resume') await this.client.markets.resume(marketId);
      if (action === 'void') await this.client.markets.void(marketId);
      if (action === 'resolve') await this.client.markets.resolve(marketId, (await readForm(req)).winningOutcomeId ?? '');
      // Resolve and void also come back as partner events; pause and resume have none, so the site says so itself.
      if (action === 'pause' || action === 'resume') this.broadcast({ type: 'market.updated', data: { marketId, change: action === 'pause' ? 'paused' : 'resumed' } });
      return redirect(res, `/admin/markets?msg=${encodeURIComponent(`${action}: done`)}`);
    }
    if (path === '/admin/events' && method === 'GET') {
      const [hook, deliveries] = await Promise.all([this.client.webhook.get().catch(() => null), this.client.webhook.deliveries({ limit: 20 }).catch(() => null)]);
      return page('Events', v.adminEvents({ hook, deliveries, events: this.store.events(100), cursor: this.store.eventCursor, refused: this.store.webhookRefused, lastError: this.events.lastError, defaultUrl: `${this.cfg.publicUrl}/webhooks/predyx` }));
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
    send(res, 404, this.view({ title: 'Not found', admin: true }, v.notFound()), undefined, this.headers());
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

  // ------------------------------------------------------------------ live updates for the browser

  /**
   * GET /predyx/events: server-sent events for the UI kit (`configure({ events: true })`). Each
   * browser gets its own user's events (balance moves, fills, payouts) and every market's lifecycle
   * events (resolved, voided, updated), never other users' events. The source is the SDK's event
   * stream / feed / webhooks (src/events.ts).
   */
  private eventsStream(req: Req, res: ServerResponse, user: string | null | undefined): void {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write(': connected\n\n');
    const entry = { user: user ?? null, res };
    this.listeners.add(entry);
    req.on('close', () => this.listeners.delete(entry));
    if (!this.heartbeat) {
      this.heartbeat = setInterval(() => {
        for (const l of this.listeners) l.res.write(': keep-alive\n\n');
      }, 25_000);
      this.heartbeat.unref();
    }
  }

  private relay(e: PartnerEvent): void {
    const data = (e.data ?? {}) as { externalUserId?: unknown };
    const owner = typeof data.externalUserId === 'string' ? data.externalUserId : null;
    if (!owner && !e.type.startsWith('market.')) return;
    const msg = `event: predyx\ndata: ${JSON.stringify({ type: e.type, occurredAt: e.occurredAt, data: e.data })}\n\n`;
    for (const l of this.listeners) if (owner ? l.user === owner : true) l.res.write(msg);
  }

  /** A change the site made itself (admin actions with no partner event of their own). */
  private broadcast(e: { type: string; data: Record<string, unknown> }): void {
    const msg = `event: predyx\ndata: ${JSON.stringify({ ...e, occurredAt: new Date().toISOString() })}\n\n`;
    for (const l of this.listeners) l.res.write(msg);
  }

  /** Ends every open event stream (shutdown). */
  closeStreams(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const l of this.listeners) l.res.end();
    this.listeners.clear();
  }

  // ------------------------------------------------------------------ webhooks

  private async webhook(req: Req, res: ServerResponse): Promise<void> {
    if (!this.cfg.webhookPublicKeyPem) return json(res, 503, { error: 'webhook verification is not configured (PREDYX_WEBHOOK_PUBLIC_KEY)' });
    const raw = await readBody(req);
    const sig = req.headers['predyx-signature'];
    const out = this.events.webhook(raw, Array.isArray(sig) ? sig[0] : sig, this.cfg.webhookPublicKeyPem);
    json(res, out.status, out.body);
  }

  // ------------------------------------------------------------------ data helpers

  private openMarkets = async (): Promise<Market[]> => (await this.client.markets.list({ status: 'open', limit: 100 })).markets;

  private async me(user: string): Promise<NonNullable<LayoutOpts['user']> & { raw: Me }> {
    let me: Me;
    try {
      me = (await this.client.users.get(user)) as Me;
    } catch (err) {
      // Our login says the user exists but Predyx does not know it (e.g. test mode restarted):
      // create it again; users.create returns the same user when it already exists.
      if (!(err instanceof PredyxApiError && err.status === 404)) throw err;
      const name = this.store.user(user)?.displayName ?? user.replace(/^demo-/, '');
      me = (await this.client.users.create({ externalUserId: user, displayName: name })) as Me;
    }
    return { id: user, name: me.displayName || user.replace(/^demo-/, ''), raw: me };
  }

  // ------------------------------------------------------------------ plumbing

  private asset(res: ServerResponse, path: string): void {
    const a = this.assets.get(path);
    if (!a) return json(res, 404, { error: 'not_found' });
    res.writeHead(200, { 'content-type': a.type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(a.body);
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

  /** Fonts from Google Fonts; the live price stream (if a publishable key is set) on its own origin. */
  private headers(): Record<string, string> {
    // The price stream on its own origin (live); in test mode it is this server ('self' covers it).
    const stream = this.cfg.publishableKey && this.cfg.streamUrl ? ` ${new URL(this.cfg.streamUrl).origin} ${new URL(this.cfg.streamUrl).origin.replace(/^http/, 'ws')}` : '';
    return {
      'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'${stream}; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    };
  }

  private view(o: Omit<LayoutOpts, 'mode' | 'brand'>, body: string): string {
    const data: Record<string, string> = {};
    if (this.cfg.publishableKey) {
      data['stream-key'] = this.cfg.publishableKey;
      if (this.cfg.streamUrl) data['stream-url'] = this.cfg.streamUrl;
    }
    return layout({ ...o, mode: this.cfg.mode, brand: this.cfg.brandName, data }, body);
  }

  private page(res: ServerResponse, o: Omit<LayoutOpts, 'mode' | 'brand'>, body: string): void {
    send(res, 200, this.view(o, body), undefined, this.headers());
  }

  /** Predyx errors are shown as they come (status, code, request id), so a partner sees what to handle. */
  private fail(res: ServerResponse, err: unknown): void {
    if (res.headersSent) return void res.end();
    const h = this.headers();
    if (err instanceof HttpError) return send(res, err.status, this.view({ title: 'Error', err: err.message }, v.back()), undefined, h);
    if (err instanceof PredyxApiError) {
      const text = `Predyx said ${err.status}${err.code ? ` ${err.code}` : ''}: ${err.message}${err.requestId ? ` (request ${err.requestId})` : ''}`;
      return send(res, err.status === 404 ? 404 : 400, this.view({ title: 'Predyx error', err: text }, v.back()), undefined, h);
    }
    if (err instanceof PredyxNetworkError) return send(res, 502, this.view({ title: 'Predyx unreachable', err: `Could not reach Predyx: ${err.message}` }, v.back()), undefined, h);
    console.error('demo: unexpected error', err);
    send(res, 500, this.view({ title: 'Error', err: 'Unexpected error, see the server log' }, v.back()), undefined, h);
  }
}

/** The browser files: the site script, the UI kit bundle and (for the live stream) socket.io. */
function loadAssets(cfg: DemoConfig): Map<string, { body: Buffer | string; type: string }> {
  const js = 'text/javascript; charset=utf-8';
  const out = new Map<string, { body: Buffer | string; type: string }>();
  out.set('/assets/site.js', { body: readFileSync(new URL('./site.js', import.meta.url)), type: js });
  try {
    out.set('/assets/predyx-ui-kit.js', { body: readFileSync(cfg.uiKitBundle), type: js });
  } catch {
    console.error(`partner-demo: UI kit bundle not found at ${cfg.uiKitBundle} (npm run ui-kit:sync); market page and portfolio will not load their components`);
  }
  try {
    // The package's "exports" hide dist/, so find its folder from the main entry.
    const main = createRequire(import.meta.url).resolve('socket.io-client');
    const root = main.slice(0, main.lastIndexOf('socket.io-client') + 'socket.io-client'.length);
    out.set('/assets/socket.io.js', { body: readFileSync(join(root, 'dist', 'socket.io.esm.min.js')), type: js });
  } catch (err) {
    console.error(`partner-demo: socket.io-client browser build not found (${(err as Error).message}); the UI kit polls prices`);
  }
  return out;
}

/** Only paths on this site after login (no open redirect). */
function safeNext(next: string | null | undefined): string {
  return next && /^\/(?!\/)[\w\-./?=&%]*$/.test(next) ? next : '/';
}

function wholeSats(s: string): string {
  if (!/^[1-9]\d{0,15}$/.test(s.replace(/[,_\s]/g, ''))) throw new HttpError(400, 'Amount must be a whole number of sats');
  return s.replace(/[,_\s]/g, '');
}

/** For read-only panels: show why a call failed instead of failing the whole page. */
const unavailable = (err: unknown) => ({ unavailable: err instanceof PredyxApiError ? `${err.status} ${err.code ?? ''}`.trim() : String((err as Error).message) });

