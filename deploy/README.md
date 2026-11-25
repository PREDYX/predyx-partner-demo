# Running the demo on a server

The demo is one Node process behind a reverse proxy. Nobody reaches the Node port directly: the proxy terminates TLS on 443 and forwards to `127.0.0.1:3200`.

## Settings

| Kind | Where | Values |
| --- | --- | --- |
| Plain | CircleCI context `predyx-partner-demo-<env>` → written into `.env` on deploy | `PREDYX_MODE=live`, `PREDYX_BASE_URL`, `PREDYX_KEY_ID`, `HOST=127.0.0.1`, `PORT`, `DEMO_PUBLIC_URL`, `DEPLOY_ENV`, `DEMO_EVENT_POLL_MS`, `DEMO_LIVE_EVENTS`, `PREDYX_WEBHOOK_PUBLIC_KEY` |
| Secret | Infisical, folder `/partner-demo` (environment `dev` for test, `prod` for prod) | `PREDYX_PRIVATE_KEY` (PEM, `\n` for newlines), `DEMO_SESSION_SECRET`, `DEMO_ADMIN_PASSWORD`, optionally `E2E_OTHER_PRIVATE_KEY` |
| Infisical access | CircleCI context `predyx-<env>-infisical-secrets` → `.env` | `SECRETS_PROVIDER=infisical`, `INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`, `INFISICAL_PROJECT_ID` |

At start the app reads `.env`, then Infisical (values already set win), checks everything and stops with the missing names. It never prints secrets.

## Process

`ecosystem.config.cjs` (pm2): one instance, restarts on crash, logs to pm2.

```sh
npm ci --omit=dev
pm2 start ecosystem.config.cjs && pm2 save
```

## Reverse proxy (nginx)

```nginx
server {
  listen 443 ssl http2;
  server_name demo-partner.example.com;
  # ssl_certificate ... ;
  client_max_body_size 256k;
  location / {
    proxy_pass http://127.0.0.1:3200;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 60s;
  }
}
```

The webhook address to register is `https://<host>/webhooks/predyx`. The server's outgoing address must be approved for the API key (partner panel → Server addresses).

## Checks after deploy

```sh
curl -s https://<host>/health                     # {"ok":true,"mode":"live",...}
E2E_LEVEL=full npm run e2e                        # on the server, same settings (test env only)
```

On prod the e2e suite refuses to run (it moves money) unless `E2E_ALLOW_PROD=yes`; that is only for the manual smoke test.
