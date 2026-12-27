# Daily performance since local midnight

**Jour** means “Depuis minuit, heure locale”: price movement since midnight on the viewer's device. A Sunday portfolio with €50 of Friday stock gains and €20 of Sunday crypto gains shows **+€20 / +1%** when its midnight value is €2,000. Closed stocks still count toward the portfolio value and percentage denominator, contributing €0 / 0% for the day. Today's stock gains remain visible after the market closes until the viewer's midnight.

This is a price-return measure using current holdings and current exchange rates on both sides of the comparison. It excludes historical FX attribution, fees and cash flows. P&L and historical snapshots keep their existing calculation and storage formats.

## API and quote contract

- `POST /api/quotes`: optional `dayStartAt` alongside `stocks` in the request body.
- `GET /api/share/:token`: optional `dayStartAt` query parameter for the visitor, independent of the owner's timezone.
- `@folioma/api-client` supplies device-local midnight by default for both requests. Backend/provider callers omitting it use UTC midnight. ISO timestamps are normalized to UTC, must be on a minute boundary and cannot be in the future or more than 26 hours old (including a 25-hour DST day).
- A quote preserves provider session `change` for existing clients. `quotedAt` is the market observation time, distinct from successful retrieval time `fetchedAt`. Stock `sessionDate` dates the separate “Dernière séance” display.
- Optional `daily` metadata contains `dayStartAt`, `referencePrice`, `referenceAt`, `status` (`available` or `unavailable`), and per-unit `value` / `percent`. Unavailable references and changes are JSON `null`. A verified dated session close has `referenceSessionDate` and a null `referenceAt`: its exact time is not invented. Enriched holdings carry the same metadata, scaled once for GBX, and a separate `lastSession`.

For each holding, the reference is the latest completed observation at or before the midnight boundary. The amount is `shares × (currentPrice − referencePrice)`. Portfolio percentage divides the sum of those changes by `sum(shares × referencePrice)`, converting all amounts using the same current rates. Holdings without purchase-cost FX can still have a calculable daily return.

## Provider references and missing data

Stocks use Boursorama intraday `GetTicksEOD` history with `period=-1` and five days of observations. Requests include the XMLHttpRequest header; server-side calls also send a Boursorama Referer. Dates are encoded as `YYMMDD` plus four digits of **minutes since Paris midnight**, not HHMM. For example, `2609180930` is 18 September 2026 at 15:30 Paris time. Parsing accounts for Paris DST and rejects ambiguous or nonexistent times. Completed one-minute bars establish references; the current bar is excluded when it overlaps the boundary. Quote observation times have the provider's minute precision.

When the five-day series cannot establish a reference, the provider requests one session. This covers listings such as iShares Physical Gold (`1uIGLN.L`), whose five-day feed can be empty while its one-session feed works. Completed intraday prices still take priority, including a local midnight during foreign trading. If midnight precedes that session's opening, the paired previous close (`qv`) can establish the reference: its price must agree with the current quote's previous close, its session date must have fully ended in Paris before the boundary, and the current-session date and opening observation must match the quote and feed. Dates on `qv`/`qd` are epoch days, unlike intraday timestamps. Inconsistent or truncated session metadata is rejected. A date-only reference is cached per asset and exact viewer boundary with its date precision preserved.

This fallback produces the ordinary **Jour** calculation, including its contribution to portfolio totals; it does not substitute an undated session variation. A fresh last quote preceding midnight still yields zero, including weekends and pre-open periods. When the preceding session's date straddles the viewer's midnight and there is no usable intraday price, its close alone remains insufficient. The dated “Dernière séance” is still available in stock details.

Crypto uses Binance's completed one-minute candle immediately before `dayStartAt`, bounded by `startTime` and `endTime`. Both the current price and reference use the EUR/USDT rate captured with the current quote. Quotes, history and symbol search use Binance's dedicated public endpoint, `data-api.binance.vision`, as recommended in its [public market data documentation](https://github.com/binance/binance-spot-api-docs/blob/master/faqs/market_data_only.md). See also the [candle request format](https://developers.binance.com/en/docs/catalog/core-trading-spot-trading/api/rest-api/market).

A freshly retrieved quote whose last market observation is at or before midnight establishes zero movement without requiring history. This naturally covers weekends, holidays and pre-open periods without a fixed exchange calendar. Foreign trading that falls within the viewer's local day counts normally.

Provider and retrieval timestamps come from different clocks. A fresh quote can therefore have `quotedAt` up to **5,000 milliseconds ahead of `fetchedAt`** and still establish its daily change from a valid midnight reference. Both timestamps are preserved. A larger lead or an invalid timestamp remains unavailable. This tolerance applies only to the comparison between observation and retrieval times; it does not relax local-day boundaries, permit retrievals before midnight, admit incomplete reference candles, or turn missing references into zero gains.

Otherwise, missing history, an incomplete series, an invalid reference, a missing observation timestamp, or a stale/currently unavailable quote makes that holding's daily change unavailable. Some listings do not provide usable intraday history; their daily gain intentionally shows **—** until a reference can be established. Reference retrieval failures never discard a valid current price. A slow reference lookup stops holding up the quote response after 2.5 seconds and may warm the cache for the next refresh.

Both providers use separate bounded queues for current quotes and reference lookups (up to three current-data requests and three reference requests per provider). Slow current-quote requests cannot consume a reference deadline. Each queue retains HTTP timeout, retry and cooldown handling. Once a reference is verified, it is available in memory immediately; background persistence cannot delay its use or make the first response unavailable. An unavailable crypto variation indicates missing data, not a closed market; it must never fall back to zero or to a rolling 24-hour return.

Crypto categories come from a separate optional service on `www.binance.com`. Its request queue and HTTP cooldown are independent of the public price API. Concurrent quotes share a single category refresh, which runs in the background. Quotes use the categories already loaded, or the generic “Crypto” label until a later quote refresh. A denied, rate-limited, malformed or slow category response must never delay or invalidate prices and daily performance. Actual price and reference failures retain the unavailable-data rules above.

When at least one holding is calculable, the daily total sums **only calculable holdings**. Both use that same subset: the amount is `sum(current value − midnight reference value)` and the percentage is `100 × amount / sum(midnight reference value)`. The UI marks an incomplete daily total **“Partiel · X/Y positions”**, where Y is the number of selected holdings (including those with no current quote). Its explanation states that amount and percentage cover available positions only. Coverage follows the Tous / Actions / Crypto filter. A confirmed zero from a closed market is calculable and stays in the denominator; an unknown gain is never treated as zero.

For example, if a €1,000 stock position has no midnight reference and a crypto position has grown from €1,000 to €1,020, the daily summary shows **+€20 / +2%, Partiel · 1/2 positions**. Portfolio value still shows **€2,020**. Once the stock's zero movement is confirmed, the complete summary shows **+€20 / +1%**. Missing FX excludes only holdings that need that conversion. The valuation's `partial` flag and daily `dailyCoverage` metadata are independent.

The daily total remains **—** when none of the selected holdings can be calculated; known portfolio values and P&L remain visible. An empty portfolio has zero value and change. Zero changes are neutral; unavailable gains are never colored as losses. Tiles label unavailable daily performance explicitly, size their labels to their area, and keep long names readable. Details separate daily performance, its missing-data explanation, and dated provider performance under “Dernière séance”. The same calculation, coverage labels and explanations are used on web, public shares, mobile and Android widget payloads.

## Treemap presentation

Web, public shares and mobile use a shared dark palette and label layout. Positive and negative backgrounds are tinted from Folioma's surface, green and red colors; changes use a contrasting accent, while names and held values stay light. Zero and unavailable changes use a plain gray background (`#4b4b4b`), with gray borders and secondary text. An unavailable change retains a dashed outline and an explicit unavailable label. The Android widget and marketing demo use the same background palette; expired daily widget tiles are also gray.

Large tiles put the asset category and name at the top, with the selected performance and holding value in separate rows below. Smaller tiles reduce their content to what fits. The full name, per-unit price, holdings and daily reference explanation remain available in details. The legend explains the colors and that tile area represents holding value. No synthetic price charts or price observations are introduced by the presentation.

Short tiles that are at least 20px tall and sufficiently wide can display the name and percentage on the same line, so small positions do not lose their available daily variation. Labels still stay within the holding's proportional area; details retain the full figures when a tile is too small.

## Caching and refresh

Raw price quotes retain the five-minute cache. Midnight forces a new observation confirmation even inside that lifetime. Legacy crypto cache entries without a valid observation timestamp or EUR/USDT conversion rate also force a fresh quote instead of suppressing the daily return until expiry. References are cached independently by provider, asset symbol and exact boundary in memory and existing market storage. Crypto references are stored in USDT and converted on each read with the current quote's rate.

Remote clients only reuse daily results when the boundary matches and the quote and daily result are usable. Legacy caches, another timezone's result, and yesterday's result cannot satisfy today's request. Requests are coalesced per asset and boundary.

Web, public shares and mobile refresh at local midnight, when resumed, and when the device timezone changes. Rendering immediately rejects obsolete daily metadata; asynchronous results are also checked before updating state. Native date arithmetic handles fractional offsets and 23/25-hour days.

Sector labels are optional enrichment, independent of quote validity. A failed connection, malformed response or stalled sector request must not invalidate a successfully received quote or its daily gain. The shared API client returns the usable labels (or an empty map) and aborts stalled lookups after five seconds. Backend enrichment likewise preserves valid quotes if sector storage fails, including public shares. Genuine missing references, stale quotes and obsolete local-day data still make daily figures unavailable.

The Android widget stores the local start/end, timezone, nullable daily figures and a dated retrieval label. An explicit alarm schedules the next local midnight; clock/timezone broadcasts and the existing periodic widget update also trigger rendering. Every native render hides expired daily figures and neutralizes daily tiles until the app refreshes. Last known values and their date remain visible. P&L tiles keep their existing behavior. Android can delay an [inexact background alarm](https://developer.android.com/develop/background-work/services/alarms), so a dormant widget's bitmap is not guaranteed to change at precisely 00:00. Its figures always carry a retrieval date; opening the app refreshes immediately. No exact-alarm permission is requested.

## Validation and release

`tests/daily-performance.test.mts` covers the mixed weekend example, stock-only closure, post-close gains, pre-open/reopening, foreign sessions spanning midnight, Paris/Los Angeles/Tokyo/Kathmandu, DST, GBX/current FX, missing/malformed/slow references, cached legacy quotes, outages, rollover inside the quote TTL, widget payloads and public/private API propagation. Partial-total regressions cover gains, losses, confirmed zeros, missing quotes/FX/references, stale and legacy data, obsolete day/timezone metadata, filters, all-unavailable and empty portfolios. Crypto regressions cover a BTC reference blocked behind other quotes, immediate refresh of legacy timestamps/conversion rates, the public data endpoint, genuine reference outages, wrong or unfinished candles and recovery. `tests/refresh.test.mts` covers optional sector failures, invalid responses and timeout, public-share enrichment, stock reference queue contention, slow reference persistence and repeated refreshes with a cached reference.

`tests/crypto-availability.test.mts` reproduces BTC staying fresh while ETH/SOL fall back to stale prices after an optional category HTTP 403. It checks HTTP 403/429 isolation, one category request for a concurrent batch, stalled and malformed categories, matching daily portfolio totals, and a genuine ETH price outage that must remain unavailable.

Clock-skew regressions use the production leads of 505 ms for BTC, 477 ms for SOL and 262 ms for ETH. They verify newly fetched and cached quotes with previously unavailable daily metadata recover together with portfolio totals while preserving timestamps. Daily validation tests accept the 5,000 ms boundary and reject 5,001 ms, invalid timestamps, stale quotes and missing or invalid references. Existing local-midnight, rollover and closed-market tests continue to apply. Cached unavailable daily results already trigger a new API request, so deploying the rebuilt backend and refreshing the portfolio can recover without clearing caches or changing the quote API.

`tests/gold-daily.test.mts` covers the empty Gold five-day feed, a verified previous close for Paris/Los Angeles, Tokyo midnight during trading, zero after rollover and on weekends, currency conversion and portfolio coverage, cache reloads and timezone-specific references, inconsistent session data and Paris DST cutoffs. References retain their actual precision instead of inventing an observation time.

```sh
npm test
npm run test:dividends
npm run build:backend
npm run build:web
npx tsc --noEmit -p apps/web/tsconfig.json
npx tsc --noEmit -p apps/mobile/tsconfig.json
```

The database-backed integration suite requires the disposable local database described in [currencies and quotes](currencies-and-quotes.md); without it that suite is skipped. Android compilation additionally requires Java and the Android SDK. Check widget rollover on a device before publishing the native release.

Deploy the compatible backend first and verify dated quote metadata, a weekend zero, and an unavailable reference with its current price retained. Then publish web and mobile. Existing clients remain API-compatible but need the update for local-day display. **No new database migration or history backfill is required**; the existing market cache table is reused. Deploy through the normal Folioma server workflow.

## Initial daily correction verification — 17 September 2026

- 97 automated checks passed after rebasing on the current allocation and simulation dashboards, including 19 new daily-performance checks and the existing allocation, simulation, currency, quote and dividend regressions. The disposable database integration suite was skipped because no test database was configured.
- Libraries, backend, web, extension and marketing-site builds passed; web, extension and mobile TypeScript checks passed. Next's existing optional SWC lockfile-patching warning did not prevent the web static export.
- Browser checks against the production builds verified the mixed weekend example, neutral stocks, dated last-session performance, missing references and values retained after refresh failure. Public shares requested the correct boundary in Paris, Los Angeles, Tokyo and Kathmandu; the dashboard invalidated daily figures at midnight while a refresh was pending. The loaded Chrome extension displayed matching totals and unavailable-data behavior.
- A live Boursorama check returned a current Sony quote and intraday reference; a later viewer boundary correctly produced zero. Intraday history also returned successfully with only the XMLHttpRequest header, as browser clients cannot set all server-side headers.
- Native Android compilation/device checks remain pending: Java and the Android SDK are unavailable on this Mac. Production has not been deployed; the hosting-server deployment and client releases remain to be performed.

## Partial totals and presentation follow-up — 17 September 2026

- After integrating the portfolio-scoped wealth update, `npm test` passed 92 checks; the disposable database integration suite was skipped. Six additional regression tests cover partial daily totals and widget coverage, three cover crypto reference availability and recovery, and six cover refresh reliability.
- Library, backend, web, extension and marketing-site builds passed, alongside web, extension and mobile TypeScript checks. Native rendering was not exercised on a device; widget payloads are covered by the shared tests.
- Browser checks on the built apps verified the complete +€20 / +1% weekend example, partial +€20 / +2% when the stock reference is missing, filtered coverage, unchanged P&L, all-unavailable data, midnight invalidation and failed refreshes with value retained. Public shares were checked in Paris, Los Angeles, Tokyo and Kathmandu; the loaded extension matched.
- A separate 15-position fixture verified label bounds and long fund names at 1,800px and 1,024px web widths and in the 700px extension popup. Tooltip bounds, fund category badges and the extension summary's height and separation from controls were checked.
- A browser regression reproduced BTC turning gray after a sector-network failure even though its current quote was valid. After the fix, both web and the loaded extension updated the total from +€20 / +1% to +€40 / +2% while sector requests failed. A genuinely stale quote still removed the daily return, and a successful refresh restored it.
- A live check on the corrected provider returned available local-day references and changes for BTC, ETH and SOL. On this development network, the previous `api.binance.com` endpoint returned HTTP 451 while Binance's documented public data endpoint returned HTTP 200. The specific cause of the screenshot's missing BTC variation cannot be established without that response or server logs; the queue starvation and legacy-cache failures were reproduced independently before the fix.
- This follow-up changes shared calculations and presentation and hardens crypto retrieval in the backend and direct clients. The extension's host permission and published provider domain now match the public data endpoint. It does not change the quote API or require a database migration. Deploy the backend before clients; production publication remains separate from these local checks.
