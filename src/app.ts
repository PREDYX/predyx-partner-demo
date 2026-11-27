import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { PredyxApiError, PredyxNetworkError, type Market, type Middleware } from '@predyx/partner-sdk';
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

  constructor(cfg: DemoConfig, predyx: Predyx, store: DemoStore) {
    this.cfg = cfg;
    this.predyx = predyx;
    this.store = store;
    this.sessions = new Sessions(cfg.sessionSecret, cfg.publicUrl.startsWith('https://'));
    this.events = new EventSync(predyx.client, store);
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
    if (path.startsWith('/predyx/')) return this.uiKit(req, res, () => json(res, 404, { error: 'not_found' }));
    if (path.startsWith('/assets/') && method === 'GET') return this.asset(res, path);

    if (method === 'POST') this.checkOrigin(req);

    // Public pages (markets are public; trading needs a login).
    if (path === '/' && method === 'GET') return this.home(res, user, q);
    if (path === '/markets' && method === 'GET') return this.marketsPage(res, user, url, q);
    const mk = /^\/markets\/([^/]+)$/.exec(path);
    if (mk && method === 'GET') return this.marketPage(res, user, decodeURIComponent(mk[1]!), url.searchParams.get('outcome'), q);
    const frag = /^\/markets\/([^/]+)\/orders$/.exec(path);
    if (frag && method === 'GET') return this.ordersFragment(res, user, decodeURIComponent(frag[1]!));

    if (path === '/login' && method === 'GET') return user ? redirect(res, safeNext(url.searchParams.get('next'))) : this.page(res, { title: 'Log in', narrow: true, ...q }, loginPage(safeNext(url.searchParams.get('next'))));
    if (path === '/login' && method === 'POST') return this.login(req, res);
    if (path === '/logout' && method === 'POST') return redirect(res, '/', { 'set-cookie': this.sessions.clear() });

    // Old addresses of the first demo.
    if (path === '/app' && method === 'GET') return redirect(res, '/');
    if (path === '/app/portfolio' && method === 'GET') return redirect(res, '/portfolio');
    const old = /^\/app\/markets\/([^/]+)$/.exec(path);
    if (old && method === 'GET') return redirect(res, `/markets/${old[1]}`);

    if (path === '/portfolio' || path.startsWith('/app/')) {
      if (!user) return method === 'GET' ? redirect(res, `/login?next=${encodeURIComponent(path)}`) : redirect(res, '/login');
      if (path === '/portfolio' && method === 'GET') return this.portfolioPage(res, user, q);
      // Forms without JavaScript; the UI kit trade panel does the same through /predyx/*.
      if (path === '/app/trade' && method === 'POST') return this.trade(req, res, user);
      if (path === '/app/order' && method === 'POST') return this.order(req, res, user);
      const c = /^\/app\/orders\/([^/]+)\/cancel$/.exec(path);
      if (c && method === 'POST') return this.cancelOrder(req, res, user, decodeURIComponent(c[1]!));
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

  private async home(res: ServerResponse, user: string | null | undefined, q: Flash): Promise<void> {
    const [open, me, positions] = await Promise.all([this.openMarkets(), user ? this.me(user) : null, user ? this.client.users.positions(user, { status: 'open', limit: 50 }).catch(() => null) : null]);
    const prices = await this.pricesFor(open);
    // Trending binary markets get a sparkline from the last day of the price chart.
    const ranked = [...open].sort((a, b) => cmpSats(b.volumeSats, a.volumeSats));
    const sparks = new Map<string, number[]>();
    await Promise.all(
      ranked
        .slice(1, 7)
        .filter((m) => m.type === 'binary')
        .map(async (m) => {
          const chart = (await this.client.markets.chart(m.marketId, '1d').catch(() => null)) as { points?: Array<{ outcomeId: string; price: number; close?: number }> } | null;
          const yes = m.outcomes[0]?.outcomeId;
          sparks.set(m.marketId, (chart?.points ?? []).filter((p) => p.outcomeId === yes).map((p) => p.close ?? p.price));
        }),
    );
    const held = await this.marketsById(v.positionList(positions).map((p) => p.marketId), open);
    const body = v.home({ open: ranked, prices, sparks, me, positions: v.positionList(positions), held, heldPrices: await this.pricesFor([...held.values()]) });
    this.page(res, { title: 'Prediction markets', active: 'home', user: me, categories: v.categoriesOf(open), ...q }, body);
  }

  private async marketsPage(res: ServerResponse, user: string | null | undefined, url: URL, q: Flash): Promise<void> {
    const status = url.searchParams.get('status') === 'resolved' ? 'resolved' : 'open';
    const [list, me] = await Promise.all([this.client.markets.list({ status, limit: 100 }), user ? this.me(user) : null]);
    const prices = await this.pricesFor(list.markets);
    const category = url.searchParams.get('category') ?? '';
    const query = (url.searchParams.get('q') ?? '').trim();
    const body = v.markets({ list: list.markets, prices, category, query, status });
    this.page(res, { title: 'Markets', active: 'markets', user: me, categories: v.categoriesOf(list.markets), query, ...q }, body);
  }

  private async marketPage(res: ServerResponse, user: string | null | undefined, marketId: string, outcomeId: string | null, q: Flash): Promise<void> {
    const [m, me, open] = await Promise.all([this.client.markets.get(marketId), user ? this.me(user) : null, this.openMarkets()]);
    const orders = user ? await this.client.users.orders(user, marketId).catch(() => null) : null;
    const body = v.market({ m, outcomeId: m.outcomes.some((o) => o.outcomeId === outcomeId || o.noOutcomeId === outcomeId) ? outcomeId : null, signedIn: !!user, orders: v.orderList(orders) });
    this.page(res, { title: m.title, active: 'markets', user: me, categories: v.categoriesOf(open), ...q }, body);
  }

  /** The "your orders" box on the market page; the browser reloads it after an order. */
  private async ordersFragment(res: ServerResponse, user: string | null | undefined, marketId: string): Promise<void> {
    const orders = user ? await this.client.users.orders(user, marketId).catch(() => null) : null;
    send(res, 200, v.ordersBox(marketId, !!user, v.orderList(orders)), undefined, this.headers());
  }

  private async portfolioPage(res: ServerResponse, user: string, q: Flash): Promise<void> {
    const [me, positions, tx, open] = await Promise.all([
      this.me(user),
      this.client.users.positions(user, { status: 'all', limit: 100 }).catch(unavailable),
      this.client.users.transactions(user, { limit: 50 }).catch(unavailable),
      this.openMarkets(),
    ]);
    const list = v.positionList(positions);
    const held = await this.marketsById(list.map((p) => p.marketId), open);
    const body = v.portfolio({ me, positions: list, positionsError: v.errorOf(positions), held, prices: await this.pricesFor([...held.values()]), tx, all: held });
    this.page(res, { title: 'Portfolio', active: 'portfolio', user: me, categories: v.categoriesOf(open), narrow: false, ...q }, body);
  }

  private async trade(req: Req, res: ServerResponse, user: string): Promise<void> {
    const f = await readForm(req);
    const back = `/markets/${encodeURIComponent(f.marketId ?? '')}`;
    const amount = f.amount ?? '';
    const result =
      f.side === 'sell'
        ? await this.client.trades.create({ externalUserId: user, marketId: f.marketId!, outcomeId: f.outcomeId!, side: 'sell', shares: Number(amount) })
        : await this.client.trades.create({ externalUserId: user, marketId: f.marketId!, outcomeId: f.outcomeId!, side: 'buy', amountSats: wholeSats(amount) });
    redirect(res, `${back}?msg=${encodeURIComponent(`Trade accepted: ${short(result)}`)}`);
  }

  private async order(req: Req, res: ServerResponse, user: string): Promise<void> {
    const f = await readForm(req);
    const num = (s: string | undefined) => (s ? Number(s) : undefined);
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
    redirect(res, `/markets/${encodeURIComponent(f.marketId ?? '')}?msg=${encodeURIComponent(`Order placed: ${short(result)}`)}`);
  }

  private async cancelOrder(req: Req, res: ServerResponse, user: string, orderId: string): Promise<void> {
    const f = await readForm(req);
    await this.client.orders.cancel(orderId, user);
    redirect(res, f.marketId ? `/markets/${encodeURIComponent(f.marketId)}?msg=Order+cancelled` : '/portfolio?msg=Order+cancelled');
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
    return { id: user, name: me.displayName || user.replace(/^demo-/, ''), availableSats: me.availableSats ?? null, raw: me };
  }

  /** Current prices of each market, by outcome id (yes and no sides). */
  private async pricesFor(markets: Market[]): Promise<Map<string, Map<string, number>>> {
    const out = new Map<string, Map<string, number>>();
    await Promise.all(
      markets.slice(0, 100).map(async (m) => {
        try {
          const p = (await this.client.markets.prices(m.marketId)) as { outcomes?: Array<{ outcomeId: string; price: number | null; noOutcomeId?: string; noPrice?: number | null }> };
          const map = new Map<string, number>();
          for (const o of p.outcomes ?? []) {
            if (o.price !== null && o.price !== undefined) map.set(o.outcomeId, Number(o.price));
            if (o.noOutcomeId && o.noPrice !== null && o.noPrice !== undefined) map.set(o.noOutcomeId, Number(o.noPrice));
          }
          out.set(m.marketId, map);
        } catch {
          out.set(m.marketId, new Map());
        }
      }),
    );
    return out;
  }

  /** Markets for the given ids: from the open list when there, else one `markets.get` each. */
  private async marketsById(ids: string[], known: Market[]): Promise<Map<string, Market>> {
    const out = new Map(known.filter((m) => ids.includes(m.marketId)).map((m) => [m.marketId, m] as const));
    await Promise.all([...new Set(ids)].filter((id) => !out.has(id)).map(async (id) => {
      const m = await this.client.markets.get(id).catch(() => null);
      if (m) out.set(id, m);
    }));
    return out;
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
    const stream = this.cfg.publishableKey ? ` ${new URL(this.cfg.streamUrl).origin} ${new URL(this.cfg.streamUrl).origin.replace(/^http/, 'ws')}` : '';
    return {
      'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'${stream}; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    };
  }

  private view(o: Omit<LayoutOpts, 'mode' | 'brand'>, body: string): string {
    const data: Record<string, string> = {};
    if (this.cfg.publishableKey) {
      data['stream-key'] = this.cfg.publishableKey;
      data['stream-url'] = this.cfg.streamUrl;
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
    const require = createRequire(import.meta.url);
    out.set('/assets/socket.io.js', { body: readFileSync(require.resolve('socket.io-client/dist/socket.io.esm.min.js')), type: js });
  } catch {
    // Without socket.io-client the UI kit polls prices.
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

const cmpSats = (a: string, b: string) => (BigInt(a || '0') > BigInt(b || '0') ? 1 : BigInt(a || '0') < BigInt(b || '0') ? -1 : 0);

/** For read-only panels: show why a call failed instead of failing the whole page. */
const unavailable = (err: unknown) => ({ unavailable: err instanceof PredyxApiError ? `${err.status} ${err.code ?? ''}`.trim() : String((err as Error).message) });

const short = (x: unknown) => JSON.stringify(x).slice(0, 220);
