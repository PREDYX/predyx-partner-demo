# Predyx partner demo

A small but complete prediction-market site built only on `@predyx/partner-sdk` and the partner UI kit. Every user page is made of the kit's web components, which load their data from this site's `/predyx/*` (the SDK handler); the site adds its own login, header and back office. Read `src/app.ts`: every server-side Predyx call is one `client.` line (`src/views.ts` only places components and renders the admin forms). Nothing on the pages is hard-coded: markets, prices, balances and positions all come from the SDK.

![Home](docs/screenshots/home.jpg)

| Page | Made of | SDK calls (through the handler unless noted) |
| --- | --- | --- |
| Log in | The site's own form; Predyx gets only the id you choose for the user | `users.create` (server) |
| Header | `<predyx-balance>` (cash, or a sign-in button) | `users.get` |
| Home | `<predyx-markets card="featured">`, `<predyx-portfolio-summary>`, `<predyx-markets layout="strip" card="quick">`, `<predyx-markets card="spark">`, `<predyx-categories>`; prices in ¢ per share, kept live | `markets.list`, `markets.get`, `markets.prices`, `markets.chart`, `users.get`, `users.positions` |
| Markets | `<predyx-markets>` with search, sort, status and category filters | `markets.list`, `markets.prices` |
| Market | `<predyx-market>` (chart, order book, recent trades, trade panel: market, limit, stop orders), `<predyx-orders>` (your orders, cancel) | `markets.*`, `trades.create`, `orders.create`, `orders.cancel`, `users.orders` |
| Portfolio | `<predyx-portfolio>` (balance, positions with P&L, open orders), `<predyx-transactions>` | `users.get`, `users.positions`, `users.orders`, `users.transactions` (a route this site adds: `/predyx/me/transactions`) |
| Admin → Treasury | Treasury, deposits (Lightning invoice), withdrawals (read only), reconciliation, fees | `balance`, `deposits.create`, `deposits.get`, `withdrawals.list`, `reconciliation`, `fees.get`, `fees.platform` |
| Admin → Users | Give balance to a user and take it back; create users in bulk | `users.list`, `users.allocate`, `users.takeBack`, `users.createMany` |
| Admin → Markets | Create, edit, pause, resume, resolve, void; settlement preview, recent trades | `markets.create`, `markets.update`, `markets.pause`, `markets.resume`, `markets.resolve`, `markets.void`, `markets.settlementPreview`, `markets.trades` |
| Admin → Events | Events handled once whether they came by feed, webhook or live stream; webhook settings and deliveries | `events.iterate`, `verifyWebhook`, `openEventStream`, `webhook.*` |

Withdrawals are not in the API: they are requested in the partner panel with a second factor.

## Run in 2 minutes (no account needed)

Node 22.18 or newer.

```sh
npm install
cp .env.example .env        # PREDYX_MODE=test: the SDK's in-memory bridge
npm start                   # http://127.0.0.1:3200, admin password "admin" locally
```

Log in as anyone, open Admin (footer) → Users → give yourself some sats, then trade. Test mode starts with a few example markets (made through `client.markets.create` at start; `DEMO_SEED_MARKETS=false` turns that off).

### Test mode

`PREDYX_MODE=test` runs on the SDK's in-memory test bridge (`createTestBridge`), wrapped by `src/sim.ts`, a market simulator for what the test bridge does not do: prices that move with trades, the chart history, limit and stop orders, the order book, pause / resume / update / resolve / void with payouts, transactions, deposits that never settle, reconciliation. `DEMO_SIM_ACTIVITY` adds simulated other traders (default 0.2, `0` turns them off). It is a demo stand-in, not how Predyx prices markets. The e2e suite in test mode runs on the plain SDK test bridge.

### The UI kit

Every user page is built from the partner UI kit's web components (see the kit's component book, `docs/book/index.html` in the kit repo). The browser loads `vendor/predyx-ui-kit.bundle.js` (served at `/assets/predyx-ui-kit.js`); after changing the kit, build it there (`npm run build`) and copy it in with `npm run ui-kit:sync` (or `npm run ui-kit:sync -- <path to the kit>`). The kit talks only to this site's `/predyx/*` (the SDK handler: the API key stays on the server, the session decides the user). Prices are polled every few seconds; with `PREDYX_PUBLISHABLE_KEY` set they come live from Predyx's public stream. The theme is plain CSS custom properties in `src/pages.ts` (`--predyx-*`).

Screenshots: [home](docs/screenshots/home.jpg), [markets](docs/screenshots/markets.jpg), [market](docs/screenshots/market.jpg), [portfolio](docs/screenshots/portfolio.jpg), [admin treasury](docs/screenshots/admin-treasury.jpg), [admin markets](docs/screenshots/admin-markets.jpg).

## Against a real bridge

1. Make a key pair: `npm run keygen`. Keep the private key on your server only; paste the public key into the partner panel (Developers → API keys) together with your server's address.
2. In `.env`: `PREDYX_MODE=live`, `PREDYX_BASE_URL`, `PREDYX_KEY_ID`, `PREDYX_PRIVATE_KEY_FILE`.
3. For webhooks: `PREDYX_WEBHOOK_PUBLIC_KEY_FILE`, and set the address in Admin → Events to `<DEMO_PUBLIC_URL>/webhooks/predyx` (it must be https and reachable from the internet).
4. `npm start`.

Errors from Predyx are shown as they come (status, code, request id): that is what your code will need to handle, and the request id is what Predyx support asks for.

## Tests

```sh
npm test                    # unit tests, no network
npm run e2e                 # e2e suite in test mode
npm run e2e -- E2E-04 SEC   # some scenarios (ids or prefixes)
```

The same suite runs on three levels (`E2E_LEVEL`): `test` (in-memory), `stub` (the Docker bridge in `bridge-auth/deploy/docker` with its stub core), `full` (a real bridge and services). Scenario ids follow the partner test plan. `E2E_JUNIT=results/e2e.xml` also writes JUnit XML.

Load: `LOAD_RPS=50 LOAD_SECONDS=60 npm run load` (never against prod). See `.env.example` for the knobs.

## Deploy

[deploy/README.md](deploy/README.md): server, reverse proxy, settings from CircleCI and Infisical.

## Notes for your own integration

- Keep the private key in a secret store, not in the repo or the image.
- Choose a stable `externalUserId` per user (your own user id). It is exact and case-sensitive.
- Send an `Idempotency-Key` on every money move; the SDK makes one, pass your own to retry safely across restarts.
- Store the event cursor once an event is handled; restart the feed from it. Treat webhooks as a faster path to the same events, not as the only record.
- Amounts are whole sats as strings. Do not use floating point for money.
