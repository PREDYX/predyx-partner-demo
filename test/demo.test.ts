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
  const trade = await post('/app/trade', { marketId: market.marketId, outcomeId: market.outcomes[0]!.outcomeId, side: 'buy', amount: '400' }, { cookie });
  assert.equal(trade.status, 303);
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
  for (const p of ['/app', '/app/portfolio', `/app/markets/${market.marketId}`]) assert.equal((await fetch(base + p, { headers: { cookie } })).status, 200, p);
  for (const p of ['/admin', '/admin/users', '/admin/markets', '/admin/events']) assert.equal((await fetch(base + p, { headers: admin })).status, 200, p);
});
