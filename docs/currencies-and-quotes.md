# Purchase currencies and quote continuity

A holding stores the original `costBasis` and `costBasisCurrency`. An omitted currency remains EUR for compatibility; the migration does not guess currencies from tickers or relabel Sony positions. Users can correct the currency in the create/edit dialogs on web and mobile, including when a holding has no quote. CSV/PDF imports retain explicit currencies and require a choice for ambiguous entries (a bare `$` is ambiguous). Mobile supports pasted CSV through the portfolio import screen; native PDF/file picking was not previously available and remains outside that screen.

The return compares the quote and purchase cost in the same currency using current rates. Both monetary amounts then use the same rates for display. For 50 Sony shares at a 23.419 USD PRU and 23.815 USD price: cost 1170.95 USD, value 1190.75 USD, gain 19.80 USD, return 1.6909347111%. EUR display converts the gain and retains that percentage. This does not model historical FX gains or fees. PRU storage, editing and display retain precision beyond two decimals.

Treemap areas and widget values use EUR to make different quote currencies comparable. A position without a quote stays in the holdings list with “Cours indisponible”; totals are marked partial. Missing FX produces an unavailable conversion rather than an assumed 1:1 rate. All app consumers, including the dividend dashboard, subscribe to a shared rate store; backend dividend and portfolio conversions share the same validated rates. Validated previous rates survive refresh failures and are marked stale with their original timestamp.

## Quote retrieval

`@folioma/market-data` is shared by the backend and mobile. Boursorama's price-header currency is read alongside metadata from the same page. GOLD/ISHARES PHY (`IE00B4ND3602`, `1uIGLN.L`) is USD. Only explicit GBX quotes are divided by 100, once. Original quotes, including currency and fetch time, remain in the market cache.

Successful quotes last five minutes. Listing resolution is cached in memory and persistent storage; page metadata is reused for 24 hours in a running process. Requests are coalesced by holding/provider symbol, with three active requests per provider, ten-second timeouts including body reads, and one retry for transient transport/5xx failures. HTTP 429 and 403 trigger a cooldown honoring `Retry-After` (60 seconds when absent). Logs include provider, resolved symbol, HTTP status/failure category and cache usage. Rate limiting was not confirmed as the original cause.

`POST /api/quotes` still returns an ordered `{ quotes: (StockQuote | null)[] }`. Quotes add `currency`, `fetchedAt` (last successful retrieval) and `status` (`fresh`/`stale`). Failed requests retain the previous quote; clients show “Dernier cours connu” and its original timestamp. Platform adapters persist successful data and provide fallback during API outages. Cached values returned after failure do not count as fresh snapshots.

## Snapshots and synchronization

The **Jour** view now uses [price changes since the viewer's local midnight](daily-performance.md), independently of provider session changes. Missing daily references keep the current valuation visible but make the daily total unavailable.

New backend snapshots use `calculationVersion: 2`; every stored snapshot monetary value is EUR. Original quote values remain separate in `market_data_cache` and the backend’s daily `quote_cache` archive. Older history is left in place without recalculation. Incomplete/stale quotes or stale/unavailable FX skip snapshot creation. Local history and shared price uploads reject a version downgrade. Replacement uploads validate corrected dates and holding snapshots before any deletion; the replacement is transactional. Legacy edits/sync retain an existing purchase currency; a legacy client changing a non-EUR PRU without its currency must update first.

## Release order

1. Back up the Folioma database and apply `apps/backend/drizzle/0015_purchase_currency_and_market_cache.sql` manually with the account allowed to change the schema, after the existing `0014_dividend_dashboard.sql` migration. It is repeatable, grants table access and needs no runtime sequence privileges.
2. Build libraries and backend, restart the API, verify health and quote currency/status fields. Apply the migration before deploying.
3. Publish web and mobile builds. Older clients retain API compatibility, but only updated clients render the new currency/availability behavior. Do not run history backfills.

## Validation

```sh
npm test
npm run test:dividends
npm run build:backend
npm run build:web
npx tsc --noEmit -p apps/web/tsconfig.json
npx tsc --noEmit -p apps/mobile/tsconfig.json
```

Backend integration tests require a disposable **local** database named `folioma_test`, initialized with the current Drizzle schema. They truncate fixtures and exercise migration twice, owner-scoped edits, API/client currency round-trips, legacy sync preservation, replacement rejection before deletion, version protection, EUR snapshots, missing/stale quotes and EUR contributions:

```sh
DATABASE_URL='postgresql://<local-user>@127.0.0.1:55482/folioma_test' npm run db:push -w @folioma/backend -- --force
FOLIOMA_TEST_DATABASE_URL='postgresql://<local-user>@127.0.0.1:55482/folioma_test' npm test
```

Without `FOLIOMA_TEST_DATABASE_URL`, the integration suite is explicitly skipped. Never point it at production. Tests refuse remote hosts and database names other than `folioma_test`.

## Local verification — 17 September 2026

- 63 automated checks passed: 32 currency/quote checks with the disposable PostgreSQL integration suite enabled and 31 dividend regressions after rebasing on the dividend dashboard; the migration was applied twice.
- Libraries, backend, web static export and Chrome extension built successfully. Separate web/extension/mobile TypeScript checks passed. Next emitted its existing optional SWC lockfile-patching warning; it still completed the static export.
- Browser checks verified positive Sony P&L/color in USD and EUR, precise original PRU, visible GOLD, stale/missing labels, required import currency, delayed quote responses and rapid portfolio switches. A loaded Chrome extension also showed equal tile areas for equal EUR values quoted in different currencies.
- A small live Boursorama check returned fresh USD quotes for Sony (`SONY`) and GOLD (`1uIGLN.L`), both HTTP 200. This does not establish the provider status of the production server.
