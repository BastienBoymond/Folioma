# Répartition dashboard

Répartition uses the entire available content area on web. Four compact summary cards sit above four simultaneously visible breakdowns (asset categories, sectors, countries and quotation currencies). The lower section contains all holdings and the five largest positions. Layout responds to the content container, including when the positions sidebar opens, rather than only the browser viewport. Small screens stack the sections; mobile uses native position cards with the same fields as the table.

## Classification

`EnrichedStock.assetCategory` is an optional presentation field: `stock`, `fund`, `commodity`, `crypto` or `unknown`. `enrichStock` populates it for all newly enriched quotes. The existing `assetType` (`stock` / `crypto`) continues to route quotes and persists unchanged; no API endpoint, stored-holding change or database migration is required.

The shared resolver checks crypto routing first, then a verified commodity ISIN, then provider stock/fund metadata. It preserves the existing fund fallback for quotes with no provider type. Missing classification remains “Non classé”; absent or blank sectors and countries become “Non renseigné”. Older enriched objects retain compatible fallbacks for known ISINs, crypto and fund/sector metadata.

iShares Physical Gold (`IE00B4ND3602`) is a commodity with physical metal structure according to the [issuer's product page](https://www.ishares.com/uk/individual/en/products/258441/ishares-physical-gold-etc-fund). It displays as “Matières premières”, with sector “Or”, even when Boursorama calls it `stock`. The quote's ISIN takes precedence; the holding's ISIN is used when quote metadata has no ISIN. This instrument is excluded from equity-sector requests. There is deliberately no “gold” name heuristic: mining equities and unrecognised instruments must not become physical gold. Additional commodity instruments require verified identifiers before extending the resolver.

Country groups use existing ISIN-derived information for equities. Funds, crypto and commodities appear in their own groups, so gold does not look like Irish geographic exposure. The UI explains that this is not an analysis of underlying fund holdings. “Devises de cotation” describes quote currencies, not the instruments' underlying monetary exposure.

## Values, coverage and selection

`buildAllocationSummary` accepts raw holdings, enriched holdings, the shared currency state and the active asset filter. It applies that filter to the raw holdings first and joins enrichment by holding ID. This makes missing quotes visible and keeps coverage, summary cards and every chart on the same scope across all three platforms.

- Each position's market value is converted once into the display currency before summation. Purchase costs and purchase FX do not affect allocation weights.
- Portfolio weight is a fraction of the known, converted total. Group weight is a fraction of the selected group's converted total. A gold position worth 2 in a portfolio worth 1,000 displays **0,2 % du portefeuille** and **100,0 % du groupe** when it is the only position in its group.
- Missing quotes or unavailable conversions keep the position in the unfiltered detail list with unavailable value and weight. A selected group also retains unvalued members when their group membership is known. They are excluded from chart totals and trigger a partial-valuation notice. Totals are unavailable when no held position can be valued.
- Stale quotes remain in the known total. Notices identify stale quotes and FX, and the detail shows the last successful quote timestamp.
- Zero positions contribute no chart segment; empty, zero-total and wholly unavailable portfolios produce no manufactured percentages. Small positive weights below 0.1% are labelled “< 0,1 %”.
- Rankings use converted market values in descending order. The five-position concentration uses up to five positive-valued positions over the same known total. It describes concentration without assigning a risk score.

`selectAllocationDetails` only filters the detail list and computes group weights. It never reweights the overview or top-five summary. Clicking or pressing a group selects it persistently; selecting another replaces it, and clicking it again or using “Toutes les positions” clears it. Web legends are keyboard-operable buttons with selected state. Mobile uses accessible native press controls. Changing the portfolio or active asset filter remounts the view and clears selection; a disappearing group also clears it.

## Validation

Allocation regression tests live in `tests/allocation.test.mts` and run with `npm test`. They cover provider misclassification, ISIN fallback, mining equities, funds/crypto, unknown metadata, sector-request exclusions, stable colours, all four breakdowns, currency conversion, selection denominators, concentration, partial/stale data, empty/zero states and active-filter scope.

Validation completed in this workspace:

- 37 repository unit/data checks passed, including 15 allocation checks. The separate disposable-local-PostgreSQL integration run passed all 10 checks; no production database was accessed.
- 31 dividend regressions passed. Shared libraries, backend, web static export and extension built, and web/mobile/extension TypeScript checks passed.
- The actual web dashboard was exercised with intercepted synthetic API responses at 1440×900, 1920×1080, 2560×1440 and 390×844, including the positions sidebar. No horizontal dashboard overflow or runtime errors were observed. Keyboard/touch selection, persistence after pointer exit, reset, filter/portfolio changes, single-gold, partial and empty states passed.
- A loaded Chrome extension passed popup sizing, gold display, keyboard selection and reset checks without runtime errors.
- The React Native component passed render, press-selection, reset, filter remount and unavailable-value smoke checks using mocked native host controls. A native simulator was unavailable, so device layout and native accessibility remain unverified.

The dashboard uses existing data. Target allocations, rebalancing and analysis of underlying ETF holdings are outside this change. Publishing the new builds is a separate release step.

The portfolio treemap also offers [category and sector views](treemap-views.md) with one tile per group and navigation into its positions. Its category mode separates stocks by country; the Répartition charts keep the classifications described above.

Premium also includes [planning the next contribution](contribution-plan.md): target weights, a deposit budget and a before/after preview, with saved settings and a free interactive demo. This uses a separate tab and the entire selected portfolio in EUR.
