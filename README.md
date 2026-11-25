# Predyx partner demo

A small but complete partner site built only on `@predyx/partner-sdk`. Run it, click through it, then read `src/app.ts`: every Predyx call is one `client.` line.

| Page | What it shows | SDK calls |
| --- | --- | --- |
| Log in | Your own login; Predyx gets only the id you choose for the user | `users.create` |
| Markets, market | Open markets with prices; buy with sats, sell shares, limit and stop orders | `markets.list`, `markets.get`, `markets.prices`, `trades.create`, `orders.create`, `orders.cancel`, `users.orders` |
| Portfolio | The user's balance, positions, transactions | `users.get`, `users.positions`, `users.transactions` |
| Admin → Treasury | Your treasury, deposits (Lightning invoice), reconciliation | `balance`, `deposits.create`, `reconciliation` |
| Admin → Users | Give balance to a user and take it back; create users in bulk | `users.list`, `users.allocate`, `users.takeBack` |
| Admin → Markets | Create, pause, resume, resolve, void | `markets.create`, `markets.pause`, `markets.resume`, `markets.resolve`, `markets.void` |
| Admin → Events | Events handled once whether they came by feed, webhook or live stream; webhook settings and deliveries | `events.iterate`, `verifyWebhook`, `openEventStream`, `webhook.*` |

Withdrawals are not in the API: they are requested in the partner panel with a second factor.

## Run in 2 minutes (no account needed)

Node 22.18 or newer.

```sh
npm install
cp .env.example .env        # PREDYX_MODE=test: the SDK's in-memory bridge
npm start                   # http://127.0.0.1:3200, admin password "admin" locally
```

Log in as anyone, open Admin (top right) → Markets → create one, Admin → Users → give yourself some sats, then trade.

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

The same suite runs on three levels (`E2E_LEVEL`): `test` (in-memory), `stub` (the Docker bridge in `bridge-auth/deploy/docker` with its stub core), `full` (a real bridge and services). Scenario ids follow the test plan (`partner-gecis/06-test-plani.md`). `E2E_JUNIT=results/e2e.xml` also writes JUnit XML.

Load: `LOAD_RPS=50 LOAD_SECONDS=60 npm run load` (never against prod). See `.env.example` for the knobs.

## Deploy

[deploy/README.md](deploy/README.md): server, reverse proxy, settings from CircleCI and Infisical.

## Notes for your own integration

- Keep the private key in a secret store, not in the repo or the image.
- Choose a stable `externalUserId` per user (your own user id). It is exact and case-sensitive.
- Send an `Idempotency-Key` on every money move; the SDK makes one, pass your own to retry safely across restarts.
- Store the event cursor once an event is handled; restart the feed from it. Treat webhooks as a faster path to the same events, not as the only record.
- Amounts are whole sats as strings. Do not use floating point for money.
