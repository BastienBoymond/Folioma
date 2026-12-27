# Treemap views

The treemap offers **Par position**, **Par catégorie** and **Par secteur** on the web dashboard and shared portfolios, and on the mobile treemap screen. The position view remains the default. Private app screens remember the grouping locally; a shared public portfolio starts with individual positions and does not read or overwrite that preference.

## Classification and navigation

Category tiles combine Fonds / ETF, stocks separated by their existing ISIN-derived country (Actions US, Actions France, etc.), Crypto, Matières premières and Non classé. Stocks without a country appear under Actions — pays non renseigné. This country identifies the instrument using the existing metadata; it does not estimate revenue exposure or infer geography from the trading currency.

Sector tiles reuse the existing sector labels: Industrie, Technologie, Or, ETF, crypto categories and Non renseigné where metadata is missing. Funds remain in one ETF group. Gold uses the existing verified commodity classification; mining equities keep their equity sector. No fund look-through or new classification source is introduced.

Clicking or pressing a group opens its individual-position treemap. The heading shows the group and a summary; Retour aux catégories or Retour aux secteurs returns to the overview. Position selection retains its existing detail action. Portfolio, filter and grouping changes clear the selected group; refreshes preserve it while it exists. Currency and Jour/P&L changes update the group in place.

## Values and coverage

Shared types and the pure helpers in `@folioma/core` supply all three renderers. Group tiles have their own typed membership, values, weight and performance; they are not synthetic holdings. The existing position treemap and native widget data contract remain compatible.

- Rectangle area is the sum of members' positive, finite EUR market values, as in the existing treemap. Groups are ordered by value, with a stable label tie-breaker. Zero or wholly unvalued groups have no rectangle.
- Display values are converted and summed independently of purchase prices and performance availability. Group weight uses the active filtered portfolio's known EUR value. Drill-down does not change the portfolio header or that weight denominator.
- Daily performance uses the existing portfolio calculation over the group's available references. P&L uses aggregate current and purchase values in the selected currency. Neither mode averages individual percentages.
- Missing prices, conversion rates, stale daily data or missing references retain existing partial/unavailable semantics. Known unvalued members remain in group counts and coverage. Unavailable performance never becomes a fabricated zero. Small tiles expose the complete group description through accessible labels and tooltips; the selected-group summary is also available on mobile.

All labels and navigation are French. Controls work with keyboard and touch; web tiles have accessible names and keyboard activation. Layout responds to the available canvas, including narrow shared pages.

## Optional second currency

**Devise secondaire**, next to the main currency control, offers **Aucune** (the default) and the other supported currencies. It applies to position prices and values, category/sector values, group summaries, hover details and the existing monetary fields in asset details on web and mobile. The main amount stays first; the secondary equivalent appears below it in smaller text with its currency code. Daily and P&L amounts get equivalents wherever those monetary amounts already appear. PRU retains its recorded purchase currency and precision.

Private apps remember one secondary currency across portfolios using their existing device-local preferences. Selecting that currency as the main currency clears the secondary choice. Invalid saved choices are treated as disabled. Public shared portfolios start with EUR and no secondary currency; viewer changes last for that page only and never read or overwrite private display preferences.

Both currencies use the same exchange-rate snapshot. Secondary P&L converts market value and purchase cost independently into the secondary currency before subtracting them. Group equivalents use the existing EUR valuation base. Missing rates show **Indisponible** for the affected equivalent; existing stale-rate and partial-coverage notices remain. Percentages, tile geometry and colors are unaffected. Small tiles omit secondary labels that cannot fit; full equivalents remain available in accessible descriptions and hover/tap details. Existing native-price references are not repeated when they match the main or secondary currency.

Portfolio headers, tables, charts, dividend displays and native home-screen widgets keep their existing main-currency presentation. There is no server preference, account synchronization or database migration.

## Checks

`tests/treemap-groups.test.mts` covers classification, country boundaries, gold/miners, currencies, aggregate returns, partial data, empty states, labels and drill-down membership. Run it through `npm test` after building the shared libraries.

`tests/browser/treemap.spec.ts` exercises the real web components with synthetic API responses. The browser fixtures do not require a production account.

`tests/secondary-currency.test.mts` covers conversions, P&L across purchase currencies, missing/stale rates, compact labels and unchanged group calculations. `tests/browser/secondary-currency.spec.ts` covers selectors, persistence, details, rate recovery and narrow public shares.

Build shared libraries before apps. Check the web build and the web and mobile TypeScript projects. Mobile component smoke checks can validate native press handlers and state using mocked native hosts; they do not replace device layout or VoiceOver/TalkBack testing.

Secondary-currency validation: 137 unit/data tests passed, with the disposable PostgreSQL integration test skipped because no test database was configured. All 23 browser scenarios passed across the initial run and focused reruns, including the loaded extension and touch interaction on a narrow shared page. Shared libraries and both browser apps built, and web, extension and mobile TypeScript checks passed. Mobile component checks exercised the actual preference store, pickers, restored settings, detail selection, group drill-down, rate recovery and clearing a duplicate currency using mocked native hosts. No native simulator was available; these checks do not validate native layout. Desktop, phone-width shared-page and extension screenshots are saved in the workspace `.context` directory.

No backend route, stored-holding change or migration is needed. Native home-screen widgets retain their position-based presentation.
