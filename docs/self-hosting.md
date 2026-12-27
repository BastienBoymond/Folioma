# Self-hosting Folioma

The Docker setup in [`deploy/docker`](../deploy/docker) runs Folioma as three containers:

- `db`: PostgreSQL 17. It creates the schema on first start.
- `api`: the Express API on Node.js 22.
- `web`: Caddy. It serves the static web app and proxies the API paths on the same origin, with automatic HTTPS when you give it a domain name.

Every feature is available to every account: the Stripe billing that the hosted version used is off unless you turn it on.

## Requirements

- Docker with Compose v2: Docker Desktop, or Docker Engine on Linux.
- Outbound internet access. Quotes and market data come from public sources: Boursorama, Binance, Yahoo Finance, Euronext and open.er-api.com.

## Quick start

```sh
git clone https://github.com/BastienBoymond/Folioma.git
cd Folioma/deploy/docker
cp .env.example .env
# Set POSTGRES_PASSWORD and JWT_SECRET in .env, for example with: openssl rand -hex 32
docker compose up -d --build
```

The first build takes a few minutes. Then open <http://localhost:8080> and create an account.

## On a server with a domain name

1. Point a DNS record for your domain at the server.
2. In `deploy/docker/.env`, set:

   ```sh
   FOLIOMA_URL=https://folioma.example.com
   FOLIOMA_SITE_ADDRESS=folioma.example.com
   HTTP_PORT=80
   HTTPS_PORT=443
   ```

3. Run `docker compose up -d --build` again. Caddy gets the certificate and renews it on its own.

The web app is built with `FOLIOMA_URL`. After changing it, rebuild with `docker compose up -d --build`.

## Configuration

All settings live in `deploy/docker/.env`. [`.env.example`](../deploy/docker/.env.example) describes each of them.

| Variable | Required | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | yes | Password of the database. |
| `JWT_SECRET` | yes | Signs the session tokens. |
| `FOLIOMA_URL` | yes | Public URL of the instance, without a trailing slash. |
| `HTTP_PORT`, `HTTPS_PORT` | no | Host ports, 8080 and 8443 by default. |
| `FOLIOMA_SITE_ADDRESS` | no | Domain name served by Caddy. Turns on HTTPS. |
| `FOLIOMA_TIMEZONE` | no | Time zone shared by the database and the API, `Europe/Paris` by default. |
| `ANTHROPIC_API_KEY` | no | AI summaries of the news about each holding. |
| `ADMIN_EMAILS` | no | Accounts allowed on the admin pages. |
| `GOOGLE_CLIENT_ID` | no | Google sign-in: an OAuth web client ID that allows `FOLIOMA_URL` as a JavaScript origin. Rebuild after changing it. |
| `OAUTH_JWKS`, `OAUTH_COOKIE_KEYS` | no | OAuth for AI assistants. Needs HTTPS. |
| `BILLING_ENABLED` and `STRIPE_*` | no | Paid plan through Stripe. |

### AI assistants

Folioma exposes an MCP server at `FOLIOMA_URL/mcp` and a REST API at `FOLIOMA_URL/api/v1`. Users create API keys from the **API et assistants IA** page of the app. Connecting Claude or ChatGPT through OAuth also needs `OAUTH_JWKS` and `OAUTH_COOKIE_KEYS`. Generate both with:

```sh
node scripts/generate-integration-secrets.mjs /tmp/folioma-oauth.env
```

Then append that file to `deploy/docker/.env`. [`docs/integrations.md`](integrations.md) (in French) has the details.

### Paid plan

With `BILLING_ENABLED=true`, only paid accounts get the Premium features and the app shows the pricing page. Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRICE_ID`, and send the Stripe webhooks to `FOLIOMA_URL/api/stripe/webhook`.

## Updating

```sh
git pull
cd deploy/docker
./backup.sh
docker compose up -d --build
```

The schema is only created on a fresh database. When an update adds migrations to [`apps/backend/migrations.txt`](../apps/backend/migrations.txt), apply each new file in order. The `db` image contains them under `/folioma`:

```sh
docker compose exec -T db psql -U folioma -d folioma -v ON_ERROR_STOP=1 -f /folioma/drizzle/0022_example.sql
```

Never replay migrations that are already applied: some early ones drop tables.

## Backups

[`backup.sh`](../deploy/docker/backup.sh) dumps the database to `~/backups` and keeps 14 days of dumps. To also copy each dump off-site, copy [`backup.env.example`](../deploy/docker/backup.env.example) to `deploy/docker/.env.backup` and fill in any [rclone](https://rclone.org) remote. Schedule it with cron:

```sh
15 3 * * * /path/to/Folioma/deploy/docker/backup.sh >> $HOME/backups/backup.log 2>&1
```

To restore a dump, run the command below. It asks you to type `REPLACE` before it replaces the database.

```sh
deploy/docker/restore-db.sh ~/backups/folioma-20270101-0315.dump
```

## Portfolio history

The API records quotes and a snapshot of every portfolio each night. History charts fill up from the day the instance starts, so keep the `api` container running.

## Mobile app

The React Native app in `apps/mobile` calls `https://api.folioma.com/api`, set in `apps/mobile/src/services/api.ts`. Point `BASE_URL` at `FOLIOMA_URL/api` before building it for your instance, and replace the Google `webClientId` in `apps/mobile/src/screens/auth/LoginScreen.tsx` with yours.

## Without Docker

You need Node.js 22 and PostgreSQL.

1. Create the schema by running the files listed in `apps/backend/migrations.txt` in order with `psql`. Create the `folioma_app` role first, as [`initdb.sh`](../deploy/docker/initdb.sh) does.
2. Build: `npm ci`, `npm run build`, then `NEXT_PUBLIC_API_URL=https://folioma.example.com/api npm run build:web`.
3. Start the API with `node apps/backend/dist/index.js`. [`apps/backend/.env.example`](../apps/backend/.env.example) lists its environment variables.
4. Serve `apps/web/out` as static files, and proxy the API paths to port 3000 as the [`Caddyfile`](../deploy/docker/Caddyfile) does.
