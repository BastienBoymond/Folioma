<p align="center">
  <img src="apps/web/public/logo.png" alt="" width="96">
</p>

<h1 align="center">Folioma</h1>

<p align="center">
  <strong>Your whole portfolio at a glance.</strong><br>
  Stocks, ETFs, crypto and savings in one interactive treemap, on the web, on your phone and in your AI assistant.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-e94560"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-0f3460">
  <img alt="Next.js, React Native, Express, PostgreSQL" src="https://img.shields.io/badge/Next.js%20%C2%B7%20React%20Native%20%C2%B7%20Express%20%C2%B7%20PostgreSQL-16213e">
  <a href="docs/self-hosting.md"><img alt="Self-host with Docker" src="https://img.shields.io/badge/self--host-Docker-1a1a2e"></a>
</p>

![Folioma dashboard: treemap of the holdings, history and dividends](docs/screenshots/overview.png)

Folioma started in 2026 as a hosted portfolio tracker for French investors (PEA, brokerage account, crypto). It is now open source under the AGPL-3.0: run your own instance with Docker in a few minutes. The interface is in French.

## Features

- **Treemap of your holdings.** Tile size is the value you hold; colour is the move of the day or your gain since purchase. Group tiles by holding, asset class or sector.
- **Stocks, ETFs and crypto** from the major exchanges, with quotes refreshed automatically, purchase prices kept in their original currency, and display in EUR or another currency.
- **Wealth overview.** Portfolios, savings accounts (Livret A, LDDS…), life insurance, retirement plans, property and cash in one total.
- **Allocation.** Breakdown by asset class, sector, country and quote currency, with the weight of your top holdings.
- **History.** A nightly snapshot of every portfolio, charted over time, per holding, and against a market index.
- **Dividends.** Calendar of past and expected payouts, by month and by company, including stock distributions.
- **Simulation.** Capital projection from your monthly contributions and expected returns, and month-by-month tracking of what you actually invested.
- **Deeper analysis.** Company exposure through your ETFs, ETF fees, and a plan for your next contribution.
- **Import and sharing.** Import broker statements (CSV or PDF) and share a read-only link to a portfolio.
- **AI assistants.** News summaries for each holding, an MCP server with OAuth for Claude and ChatGPT, and a versioned REST API with personal API keys.

## Screenshots

| | |
| --- | --- |
| ![Wealth overview](docs/screenshots/wealth.png) **Wealth:** portfolios and savings in one total | ![Allocation](docs/screenshots/allocation.png) **Allocation:** asset classes, sectors, countries, currencies |
| ![History](docs/screenshots/history.png) **History:** daily value of the portfolio and of each holding | ![Dividends](docs/screenshots/dividends.png) **Dividends:** past and expected payouts |
| ![Simulation](docs/screenshots/simulation.png) **Simulation:** capital projection | ![Marketing site](docs/screenshots/marketing-site.jpg) **Marketing site:** French and English, prerendered |

![The web app on a phone: treemap, wealth and dividends](docs/screenshots/mobile.png)

The screenshots show a demo account with an illustrative history.

## Self-hosting

```sh
git clone https://github.com/BastienBoymond/Folioma.git
cd Folioma/deploy/docker
cp .env.example .env   # set POSTGRES_PASSWORD and JWT_SECRET
docker compose up -d --build
```

Open <http://localhost:8080> and create an account. Every feature is available to every account: Stripe billing stays off unless you turn it on. [docs/self-hosting.md](docs/self-hosting.md) covers HTTPS on your own domain, configuration, updates and backups.

## Architecture

Folioma is a TypeScript monorepo built on npm workspaces. Apps only render and handle platform glue; the business logic lives in shared libraries, so the web app, the mobile app and the API compute the same numbers.

```
apps/
  backend/        Express 5 API, PostgreSQL with Drizzle, nightly jobs, MCP server and OAuth
  web/            Next.js 14 web app, exported as static files
  mobile/         React Native app
  site-vitrine/   Marketing site in French and English (Vite, prerendered)
  shared/         Code shared by the web app and the marketing site
libs/
  shared-types/   Types shared by the apps and the API
  core/           Business logic: squarified treemap, valuation, currencies, dividends
  api-client/     Typed client for the backend API
  market-data/    Quote providers
  crypto-crawler/ Crypto quotes from Binance
  bank-sync/      Broker statement import (CSV, PDF)
  portfolio-manager/, history-manager/   Portfolio and history state
deploy/docker/    Docker Compose setup for self-hosting
docs/             Feature notes (mostly in French) and screenshots
```

Market data comes from public sources: Boursorama for stocks and ETFs, Binance for crypto, Yahoo Finance and Euronext for dividends, open.er-api.com for exchange rates. News summaries use the Claude API when `ANTHROPIC_API_KEY` is set.

## Development

Requirements: Node.js 22 and PostgreSQL.

```sh
npm ci
npm run build:libs                                 # libraries first, apps depend on their build
cp apps/backend/.env.example apps/backend/.env     # set DATABASE_URL and JWT_SECRET
npm run dev:backend                                # API on http://localhost:3000
npm run dev:web                                    # web app on http://localhost:3100
npm run dev:vitrine                                # marketing site
```

Create the database schema by applying the files of [`apps/backend/migrations.txt`](apps/backend/migrations.txt) in order, after creating the `folioma_app` role as [`deploy/docker/initdb.sh`](deploy/docker/initdb.sh) does.

Checks:

```sh
npm run typecheck
export FOLIOMA_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/folioma_test
npm run test:db:prepare -- --reset      # recreates the disposable folioma_test database
npm test                                # unit and API integration tests
npx playwright install chromium webkit  # once, for the browser tests
npm run test:web                        # Playwright tests of the web app, API mocked
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Folioma is licensed under the [GNU Affero General Public License v3.0](LICENSE). If you run a modified version as a network service, you must offer its source code to its users.

Folioma is not a broker or an investment adviser. It tracks the data you enter and never places orders.
