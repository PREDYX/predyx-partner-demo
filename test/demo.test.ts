import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { DemoApp } from '../src/app.ts';
import { ConfigError, loadConfig } from '../src/config.ts';
import { EventSync } from '../src/events.ts';
import { createPredyx } from '../src/predyx.ts';
import { Sessions } from '../src/session.ts';
import { DemoStore } from '../src/store.ts';

const cfgFrom = (env: Record<string, string>) => loadConfig({ ...env } as NodeJS.ProcessEnv, { envFile: null });

test('config: test mode needs nothing; live mode names what is missing', async () => {
  const c = await cfgFrom({});
  assert.equal(c.mode, 'test');
  await assert.rejects(cfgFrom({ PREDYX_MODE: 'live' }), (e: Error) => e instanceof ConfigError && /PREDYX_KEY_ID/.test(e.message) && /PREDYX_PRIVATE_KEY/.test(e.message));
});

test('config: on a server, weak session secret and admin password are refused', async () => {
  await assert.rejects(cfgFrom({ DEPLOY_ENV: 'test', DEMO_SESSION_SECRET: 'short', DEMO_ADMIN_PASSWORD: 'x'.repeat(16) }), /DEMO_SESSION_SECRET/);
  await assert.rejects(cfgFrom({ DEPLOY_ENV: 'test', DEMO_SESSION_SECRET: 's'.repeat(40) }), /DEMO_ADMIN_PASSWORD/);
});

test('config: PEM given inline with \\n is restored', async () => {
  const pem = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const c = await cfgFrom({ PREDYX_MODE: 'live', PREDYX_KEY_ID: 'pk_' + 'a'.repeat(24), PREDYX_PRIVATE_KEY: pem.replace(/\n/g, '\\n') });
  assert.equal(c.privateKeyPem, pem);
});

test('session: signed cookie round-trips; a changed one is refused', () => {
  const s = new Sessions('k'.repeat(40), false);
  const cookie = s.cookie('demo-alice').split(';')[0]!;
  assert.equal(s.userId(cookie), 'demo-alice');
  assert.equal(s.userId(cookie.replace('alice', 'mallory')), null);
  assert.equal(new Sessions('other'.repeat(8), false).userId(cookie), null);
});

test('events: the same event from feed and webhook is handled once; bad signatures are counted', async () => {
  const store = new DemoStore(null);
  const { client } = createPredyx(await cfgFrom({}));
  const sync = new EventSync(client, store);
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const body = Buffer.from(JSON.stringify({ id: 'evt_1', type: 'balance.allocated', occurredAt: new Date().toISOString(), cursor: '7', data: { amountSats: '5' } }));
  const t = Math.floor(Date.now() / 1000);
  const header = `t=${t},v1=${sign(null, Buffer.concat([Buffer.from(`${t}.`), body]), privateKey).toString('base64')}`;
  const pub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.deepEqual(sync.webhook(body, header, pub), { status: 200, body: { ok: true, duplicate: false } });
  assert.deepEqual(sync.webhook(body, header, pub), { status: 200, body: { ok: true, duplicate: true } });
  assert.equal(store.eventCursor, '7');
  assert.equal(sync.webhook(Buffer.from(body.toString().replace('5', '6')), header, pub).status, 400);
  assert.equal(store.webhookRefused, 1);
});

test('site: login creates the Predyx user; admin gives balance; user trades; guards hold', async (t) => {
  const cfg = await cfgFrom({});
  const predyx = createPredyx(cfg);
  const app = new DemoApp(cfg, predyx, new DemoStore(null));
  const server = app.server().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = { authorization: `Basic ${Buffer.from('x:admin').toString('base64')}` };
  const form = (o: Record<string, string>) => ({ 'content-type': 'application/x-www-form-urlencoded', body: new URLSearchParams(o).toString() });
  const post = (path: string, o: Record<string, string>, headers: Record<string, string> = {}) => {
    const f = form(o);
    return fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'content-type': f['content-type'], ...headers }, body: f.body });
  };

  const login = await post('/login', { name: 'alice' });
  assert.equal(login.status, 303);
  const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  assert.equal((await predyx.client.users.get('demo-alice')).externalUserId, 'demo-alice');

  assert.equal((await fetch(`${base}/admin`)).status, 401);
  assert.equal((await post('/admin/markets', { title: 'Rain tomorrow?' }, admin)).status, 303);
  assert.equal((await post('/admin/allocate', { externalUserId: 'demo-alice', amountSats: '1000', direction: 'allocate' }, admin)).status, 303);
  const market = (await predyx.client.markets.list()).markets[0]!;
  // The UI kit trades through the SDK handler at /predyx/*, for the session's user.
  const trade = await fetch(base + '/predyx/trades', { method: 'POST', headers: { cookie, 'content-type': 'application/json', 'idempotency-key': 'test-trade-0001' }, body: JSON.stringify({ marketId: market.marketId, outcomeId: market.outcomes[0]!.outcomeId, side: 'buy', amountSats: '400' }) });
  assert.equal(trade.status, 202);
  assert.equal(String((await predyx.client.users.get('demo-alice')).availableSats), '600');

  assert.equal((await post('/admin/allocate', { externalUserId: 'demo-alice', amountSats: '1', direction: 'allocate' }, { ...admin, origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/admin/allocate', { externalUserId: 'demo-alice', amountSats: '1', direction: 'allocate' }, { ...admin, origin: 'null' })).status, 403);
  // Same site under another name for this machine (localhost vs 127.0.0.1): the browser's Origin matches its Host.
  const port = new URL(base).port;
  const viaLocalhost = await fetch(`http://localhost:${port}/admin/allocate`, { method: 'POST', redirect: 'manual', headers: { ...admin, ...{ 'content-type': 'application/x-www-form-urlencoded' }, origin: `http://localhost:${port}` }, body: new URLSearchParams({ externalUserId: 'demo-alice', amountSats: '1', direction: 'allocate' }).toString() }).catch(() => null);
  if (viaLocalhost) assert.equal(viaLocalhost.status, 303);
  const tooBig = await post('/admin/allocate', { externalUserId: 'demo-alice', amountSats: '9999999', direction: 'allocate' }, admin);
  assert.equal(tooBig.status, 400);
  assert.match(await tooBig.text(), /PARTNER_LIMIT_MAX_ALLOCATE_SATS/);
  for (const p of ['/', '/markets', '/portfolio', `/markets/${market.marketId}`]) assert.equal((await fetch(base + p, { headers: { cookie } })).status, 200, p);
  for (const p of ['/admin', '/admin/users', '/admin/markets', `/admin/markets/${market.marketId}`, '/admin/events']) assert.equal((await fetch(base + p, { headers: admin })).status, 200, p);
  // Old addresses still lead somewhere.
  for (const [from, to] of [['/app', '/'], ['/app/portfolio', '/portfolio'], [`/app/markets/${market.marketId}`, `/markets/${market.marketId}`]]) {
    const r = await fetch(base + from!, { headers: { cookie }, redirect: 'manual' });
    assert.equal(r.headers.get('location'), to, from);
  }
});

test('site: pages show SDK data; guests browse, the portfolio needs a login; no open redirect', async (t) => {
  const cfg = await cfgFrom({});
  const predyx = createPredyx(cfg);
  const app = new DemoApp(cfg, predyx, new DemoStore(null));
  const server = app.server().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const m = await predyx.client.markets.create({ title: 'Will the bridge open in May?', categories: ['city'], outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: new Date(Date.now() + 86_400_000).toISOString(), initialProbabilities: [0.62, 0.38] });
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy') ?? '', /script-src 'self'/);
  // Pages are made of UI kit components; the header's category links come from the SDK.
  const html = await home.text();
  for (const tag of [
    '<predyx-config base-url="/predyx"',
    '<predyx-markets layout="carousel" card="featured"',
    '<predyx-portfolio-summary',
    '<predyx-categories layout="chips"',
    '<predyx-markets heading="Quick predict"',
    '<predyx-markets heading="Trending" card="spark" sort="trending" limit="20" infinite',
    '<predyx-balance sign-in-href="/login">',
    '<predyx-notifications',
  ])
    assert.ok(html.includes(tag), tag);
  assert.match(html, /href="\/markets\?category=city">City</);
  assert.match(await (await fetch(`${base}/markets?category=city&sort=ending`)).text(), /<predyx-markets heading="City" category="city" sort="ending" limit="30" infinite/);
  assert.match(await (await fetch(`${base}/markets?q=%22%3E%3Cscript%3E`)).text(), /q="&quot;&gt;&lt;script&gt;"/);
  assert.match(await (await fetch(`${base}/watchlist`)).text(), /<predyx-markets heading="Watchlist" watchlist/);
  const page = await (await fetch(`${base}/markets/${m.marketId}`)).text();
  assert.match(page, new RegExp(`<predyx-market market-id="${m.marketId}"`));
  assert.match(page, new RegExp(`<predyx-orders class="card pad2" market-id="${m.marketId}"`));
  assert.match(page, new RegExp(`category="city" exclude="${m.marketId}"`));
  assert.equal((await fetch(`${base}/markets/00000000-0000-4000-8000-000000000000`)).status, 404);

  const portfolio = await fetch(base + '/portfolio', { redirect: 'manual' });
  assert.equal(portfolio.status, 303);
  assert.equal(portfolio.headers.get('location'), '/login?next=%2Fportfolio');
  const login = (next: string) => fetch(base + '/login', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ name: 'bob', next }).toString() });
  assert.equal((await login('/portfolio')).headers.get('location'), '/portfolio');
  assert.equal((await login('//evil.example/x')).headers.get('location'), '/');
  assert.equal((await login('https://evil.example')).headers.get('location'), '/');

  // A valid session for a user Predyx no longer knows (test mode restarted): the user is made again.
  const ghost = new Sessions(cfg.sessionSecret, false).cookie('demo-ghost').split(';')[0]!;
  assert.equal((await fetch(base + '/', { headers: { cookie: ghost } })).status, 200);
  assert.equal((await predyx.client.users.get('demo-ghost')).externalUserId, 'demo-ghost');

  for (const a of ['/assets/site.js', '/assets/predyx-ui-kit.js', '/assets/socket.io.js']) {
    const r = await fetch(base + a);
    assert.equal(r.status, 200, a);
    assert.match(r.headers.get('content-type') ?? '', /javascript/);
  }
});

test('site: the UI kit handler trades for the logged-in user only; orders, resolve and payout', async (t) => {
  const cfg = await cfgFrom({});
  const predyx = createPredyx(cfg);
  const app = new DemoApp(cfg, predyx, new DemoStore(null));
  const server = app.server().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const c = predyx.client;

  const m = await c.markets.create({ title: 'Snow on Sunday?', outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: new Date(Date.now() + 86_400_000).toISOString() });
  const yes = m.outcomes[0]!;
  const no = m.outcomes[1]!;
  const login = await fetch(base + '/login', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=carol' });
  const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  await c.users.allocate('demo-carol', { amountSats: 10_000 });

  // Without a session the handler refuses; with one it acts for that user, whatever the body says.
  assert.equal((await fetch(`${base}/predyx/me`)).status, 401);
  const kit = (path: string, init: RequestInit = {}) => fetch(base + '/predyx' + path, { ...init, headers: { cookie, 'content-type': 'application/json', 'idempotency-key': `test-${Math.random().toString(36).slice(2)}`, ...(init.headers ?? {}) } });
  assert.equal((await (await kit('/me')).json()).externalUserId, 'demo-carol');
  const buy = await kit('/trades', { method: 'POST', body: JSON.stringify({ marketId: m.marketId, outcomeId: yes.outcomeId, side: 'buy', amountSats: '2000', externalUserId: 'someone-else' }) });
  assert.equal(buy.status, 202);
  assert.equal(String((await c.users.get('demo-carol')).availableSats), '8000');
  const prices = (await (await kit(`/markets/${m.marketId}/prices`)).json()) as { outcomes: Array<{ outcomeId: string; price: number }> };
  assert.ok(prices.outcomes.find((o) => o.outcomeId === yes.outcomeId)!.price > 0.5, 'a buy moves the price up');

  // A resting limit order locks sats and can be cancelled.
  const order = await kit('/orders', { method: 'POST', body: JSON.stringify({ marketId: m.marketId, outcomeId: no.outcomeId, side: 'buy', type: 'limit', shares: 1000, price: 0.2 }) });
  assert.equal(order.status, 202);
  const placed = (await order.json()) as { order: { orderId: string; status: string } };
  assert.equal(placed.order.status, 'open');
  assert.equal(String((await c.users.get('demo-carol')).lockedSats), '200');
  assert.equal((await kit(`/orders/${placed.order.orderId}`, { method: 'DELETE' })).status, 200);
  assert.equal(String((await c.users.get('demo-carol')).availableSats), '8000');

  // Resolve: winning shares pay 1 sat each; the payout is in the event feed and the transactions.
  const shares = ((await c.users.positions('demo-carol')) as { positions: Array<{ shares: number }> }).positions[0]!.shares;
  await c.markets.resolve(m.marketId, yes.outcomeId);
  assert.equal(String((await c.users.get('demo-carol')).availableSats), String(8000 + Math.floor(shares)));
  const types: string[] = [];
  for await (const e of c.events.iterate()) types.push(e.type);
  assert.ok(types.includes('balance.allocated') && types.includes('trade.filled') && types.includes('payout.credited') && types.includes('market.resolved'), types.join(','));
  assert.ok(!types.includes('balance.deallocated'), 'internal balance moves stay out of the feed');
  const tx = (await c.users.transactions('demo-carol')) as { entries: Array<{ type: string }> };
  assert.deepEqual(tx.entries.map((x) => x.type).slice(0, 2), ['payout', 'order.refund']);
  // The one route the demo adds for the kit: /predyx/me/transactions, for the session's user only.
  assert.equal((await fetch(base + '/predyx/me/transactions')).status, 401);
  const mine = (await (await kit('/me/transactions?limit=5')).json()) as { transactions: Array<{ type: string }> };
  assert.equal(mine.transactions[0]!.type, 'payout');
  assert.match(await (await fetch(base + '/portfolio', { headers: { cookie } })).text(), /<predyx-transactions/);
});

test('live: /predyx/events sends each browser its own user\'s events and every market event; trades route', async (t) => {
  const cfg = await cfgFrom({});
  const predyx = createPredyx(cfg);
  const app = new DemoApp(cfg, predyx, new DemoStore(null));
  const server = app.server().listen(0, '127.0.0.1');
  t.after(() => {
    app.closeStreams();
    server.close();
  });
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const c = predyx.client;
  const login = async (name: string) => (await fetch(base + '/login', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `name=${name}` })).headers.get('set-cookie')!.split(';')[0]!;
  const dan = await login('dan');
  const eve = await login('eve');

  // Read each stream's events into an array.
  const listen = async (cookie: string) => {
    const got: string[] = [];
    const ctrl = new AbortController();
    const res = await fetch(base + '/predyx/events', { headers: { cookie }, signal: ctrl.signal });
    assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
    void (async () => {
      const dec = new TextDecoder();
      for await (const chunk of res.body!) for (const line of dec.decode(chunk).split('\n')) if (line.startsWith('data: ')) got.push((JSON.parse(line.slice(6)) as { type: string }).type);
    })().catch(() => {});
    return { got, stop: () => ctrl.abort() };
  };
  const danEvents = await listen(dan);
  const eveEvents = await listen(eve);
  t.after(() => {
    danEvents.stop();
    eveEvents.stop();
  });

  const m = await c.markets.create({ title: 'Sun tomorrow?', outcomes: [{ title: 'Yes' }, { title: 'No' }], endTime: new Date(Date.now() + 86_400_000).toISOString() });
  await c.users.allocate('demo-dan', { amountSats: 5_000 });
  await c.trades.create({ externalUserId: 'demo-dan', marketId: m.marketId, outcomeId: m.outcomes[0]!.outcomeId, side: 'buy', amountSats: 1_000 });
  await c.markets.resolve(m.marketId, m.outcomes[0]!.outcomeId);
  await app.events.poll();
  await new Promise((r) => setTimeout(r, 100));

  assert.deepEqual(danEvents.got, ['balance.allocated', 'trade.filled', 'payout.credited', 'market.resolved']);
  assert.deepEqual(eveEvents.got, ['market.resolved']);

  const trades = (await (await fetch(`${base}/predyx/markets/${m.marketId}/trades?limit=5`)).json()) as { trades: Array<{ side: string; trader: string }> };
  assert.equal(trades.trades[0]!.side, 'buy');
  assert.match(trades.trades[0]!.trader, /^(you|trader-[0-9a-f]{6})$/);
});
