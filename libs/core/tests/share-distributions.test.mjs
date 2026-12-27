import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDividendDashboard, buildShareDistributions, buildSecurityDistributions, summarizeDividendDashboard, shareDistributionPattern, distributionEntryDetails, shareDistributionCoverageLabel, shareDistributionApplicabilityLabel, distributionDate } from '../dist/index.js';

const asOf = '2026-09-18';
const event = (date, newShares = 1, existingShares = 10) => ({ id: `FR0000120073:XPAR:${date}`, isin: 'FR0000120073', market: 'XPAR', exDate: date, allocationDate: null,
  ratio: newShares === null ? null : { newShares, existingShares }, sources: ['https://live.euronext.com/en/product/equities/FR0000120073-XPAR'] });
const biennial = [event('2022-06-06'), event('2024-06-10'), event('2026-06-08')];
const annual = [event('2023-06-08'), event('2024-06-10'), event('2025-06-09')];
const holding = (overrides = {}) => ({ code: 'AI', name: 'Air Liquide', shares: 20, events: biennial,
  coverage: { status: 'complete', fromDate: '2020-01-01', throughDate: asOf, updatedAt: `${asOf}T12:00:00Z`, announcementsAvailable: true },
  quote: { price: 150, currency: 'EUR', asOf: `${asOf}T12:00:00Z`, status: 'fresh' }, ...overrides });
const dashboard = (holdings = [holding()], now = asOf, cash = []) => ({
  ...buildDividendDashboard(holdings.map(h => ({ code: h.code, name: h.name, shares: h.shares, history: cash, coverage: h.coverage })), now),
  ...buildShareDistributions(holdings, now),
});
const summary = (data, year = 2026, currency = 'EUR', rates = {}) => summarizeDividendDashboard(data, currency, rates).find(item => item.year === year);

const spinOff = { id: 'jpm:835699307:43849', type: 'spin_off', revision: 13,
  heldSecurity: { isin: 'US8356993076', symbol: 'SONY', name: 'Sony', market: 'XNYS' },
  receivedSecurity: { isin: null, symbol: 'SFGYY', name: 'Sony Financial Group Inc.', market: 'OTC' },
  exDate: null, allocationDate: '2025-10-06', ratio: { newShares: 1, existingShares: 5 }, sources: ['https://www.adr.com/drprofile/835699307'] };
const sonyHolding = (overrides = {}) => holding({ code: 'SONY', name: 'Sony', events: [], securityEvents: [spinOff],
  securityCoverage: { ...holding().coverage, applicability: 'applicable' },
  recipientQuotes: { SFGYY: { price: 5, currency: 'USD', asOf, status: 'fresh' } }, ...overrides });
const extended = (holdings, now = asOf) => ({ ...dashboard(holdings, now), ...buildSecurityDistributions(holdings, now) });

test('20 Sony ADRs yield 4 SFGYY ADRs using the recipient quote and the labelled allocation month', () => {
  const data = extended([sonyHolding()]), result = summary(data, 2025, 'USD');
  assert.equal(result.total, 20); assert.equal(result.shareTotal, 20); assert.equal(result.months[9].total, 20);
  const entry = result.entries[0];
  assert.equal(entry.quantity, 4); assert.equal(entry.quote.price, 5); assert.equal(entry.exDate, null);
  assert.equal(distributionDate(entry), '2025-10-06');
  const details = distributionEntryDetails(entry, 'USD');
  assert.equal(details.dateLabel, 'Attribution'); assert.equal(details.type, 'Distribution de titres — scission');
  assert.match(details.recipient, /Sony Financial Group Inc\. \(SFGYY\)/);
  assert.equal(data.securityDistributions.filter(item => item.status === 'forecast').length, 0);
  assert.equal(data.securityDistributionCoverage[0].forecastSupported, true, 'a one-off event is not a missing recurring forecast');
  assert.equal(shareDistributionCoverageLabel(data, 2026), null);
});

test('spin-off fractions and duplicate holdings reconcile in the display currency without a parent-price fallback', () => {
  const lots = [sonyHolding({ shares: 11.5 }), sonyHolding({ shares: 11.5 })];
  const original = structuredClone(lots);
  const result = summary(extended(lots), 2025, 'EUR', { USD: 2 });
  assert.equal(result.total, 11.5); assert.equal(result.companies[0].total, 11.5);
  assert.equal(result.entries[0].wholeShares, 4); assert.equal(result.entries[0].fractionalShares, 0.6);
  assert.deepEqual(lots, original);
  const missing = summary(extended([sonyHolding({ recipientQuotes: { SFGYY: null } })]), 2025, 'USD');
  assert.equal(missing.entries[0].displayAmount, null); assert.equal(missing.entries[0].quantity, 4);
  assert.equal(missing.complete, false); assert.equal(missing.total, 0);
});

test('new arrays replace legacy share arrays exactly once and preserve Air Liquide forecasts and historical totals', () => {
  const old = dashboard(), current = extended([holding()]);
  for (const year of old.years) {
    assert.equal(summary(current, year).total, summary(old, year).total);
  }
  assert.equal(summary(current, 2026).total, 300);
  assert.equal(buildSecurityDistributions([holding()], '2027-01-01').securityDistributions.find(entry => entry.status === 'forecast').date, '2028-06-08');
  current.securityDistributions = [];
  assert.equal(summary(current, 2026).total, 0, 'a present empty new array is authoritative');
});

test('gold non-applicability removes only its share coverage penalty, while incomplete history remains visible', () => {
  const gold = holding({ code: 'GOLD', name: 'GOLD/ISHARES PHY', events: [], securityEvents: [],
    securityCoverage: { applicability: 'not_applicable', status: 'complete', fromDate: null, throughDate: null, updatedAt: asOf, announcementsAvailable: true } });
  const data = extended([gold]);
  data.shareDistributionCoverage[0] = { ...data.shareDistributionCoverage[0], status: 'unavailable', reason: 'unsupported_market' };
  assert.equal(summary(data).complete, true); assert.equal(summary(data).shareTotal, 0);
  assert.equal(shareDistributionCoverageLabel(data, 2026), null);
  assert.match(shareDistributionApplicabilityLabel(data), /Non applicable : GOLD\/ISHARES PHY/);
  data.coverage[0].status = 'unavailable';
  assert.equal(summary(data).complete, false, 'share non-applicability does not hide unrelated cash-source failures');
  const nvidia = extended([holding({ code: 'NVDA', name: 'NVIDIA', events: [], securityEvents: [],
    securityCoverage: { ...holding().coverage, applicability: 'applicable', fromDate: '2024-06-07' } })]);
  assert.equal(summary(nvidia, 2023).complete, false); assert.equal(summary(nvidia, 2024).complete, false);
  assert.equal(summary(nvidia, 2025).complete, true);
  assert.match(shareDistributionCoverageLabel(nvidia, 2023), /Historique partiel : NVIDIA \(du 07\/06\/2024 au 18\/09\/2026\)/);
});

test('20 shares, a 1-for-10 bonus and a 150 EUR quote add 300 EUR to cash on the same day', () => {
  const cash = [{ code: 'AI', exDate: '2026-06-08', payDate: '2026-06-10', fiscalYear: 2026, amount: 3.7, currency: 'EUR' }];
  const data = dashboard([holding()], asOf, cash), year = summary(data);
  assert.equal(data.entries.length, 1, 'legacy entries remain cash-only');
  assert.equal(year.cashTotal, 74); assert.equal(year.shareTotal, 300); assert.equal(year.total, 374);
  assert.equal(year.monthlyAverage, 374 / 12); assert.equal(year.payerCount, 1);
  assert.equal(year.entries.length, 2); assert.equal(new Set(year.entries.map(e => e.id)).size, 2);
  assert.equal(year.months[5].total, 374); assert.equal(year.companies[0].total, 374);
  assert.equal(year.companies[0].monthlyAmounts[5], 374);
  const shares = year.entries.find(e => e.kind === 'shares');
  assert.equal(shares.quantity, 2); assert.equal(shares.wholeShares, 2); assert.equal(shares.fractionalShares, 0);
  assert.equal(distributionEntryDetails(shares, 'EUR').basis, '1 pour 10');
});

test('fractions, repeated lots and duplicate events use a single combined entitlement', () => {
  const input = holding({ shares: 17.5, events: [...biennial, ...biennial] });
  const original = structuredClone(input);
  const data = dashboard([input, holding({ shares: 17.5 })]);
  const entry = summary(data).entries[0];
  assert.equal(entry.quantity, 3.5); assert.equal(entry.wholeShares, 3); assert.equal(entry.fractionalShares, .5);
  assert.equal(summary(data).total, 525); assert.equal(data.shareDistributions.length, 3);
  assert.deepEqual(input, original, 'estimates must not mutate portfolio quantities');
  assert.match(distributionEntryDetails(entry, 'EUR').quantity, /3 actions \+ 0,5 rompu/);
});

test('current quotes revalue past years and conversions reconcile across every view', () => {
  const data = dashboard([holding({ quote: { price: 150, currency: 'USD', asOf, status: 'fresh' } })]);
  for (const year of [2022, 2024, 2026]) {
    const result = summary(data, year, 'EUR', { USD: 1.2 });
    assert.equal(result.total, 250);
    assert.equal(result.months.reduce((sum, item) => sum + item.total, 0), result.total);
    assert.equal(result.entries.reduce((sum, item) => sum + item.displayAmount, 0), result.total);
  }
  assert.equal(summary(data, 2026, 'USD', { USD: 1.2 }).total, 300);
  assert.equal(summary(dashboard([holding({ quote: { price: 180, currency: 'EUR', asOf, status: 'fresh' } })]), 2022).total, 360);
});

test('missing ratios, prices, FX and stale quotes are visible and suppress completeness', () => {
  for (const overrides of [{ events: [event('2026-06-08', null)] }, { quote: null }, { quote: { price: 150, currency: 'USD', asOf, status: 'fresh' } }]) {
    const year = summary(dashboard([holding(overrides)]));
    assert.equal(year.entries.length, 1); assert.equal(year.entries[0].displayAmount, null);
    assert.equal(year.total, 0); assert.equal(year.shareAvailable, false); assert.equal(year.complete, false);
  }
  const old = summary(dashboard([holding({ quote: { price: 150, currency: 'EUR', asOf: '2026-08-01', status: 'stale' } })]));
  assert.equal(old.total, 300); assert.equal(old.complete, false); assert.equal(old.changePercent, null);
  assert.match(distributionEntryDetails(old.entries[0], 'EUR').note, /cours ancien/);
});

test('Air Liquide has no 2027 bonus forecast and its next theoretical occurrence is in 2028', () => {
  const current = dashboard();
  assert.equal(current.shareDistributions.filter(e => e.exDate.startsWith('2027')).length, 0);
  const next = buildShareDistributions([holding()], '2027-01-01');
  assert.deepEqual(next.shareDistributions.filter(e => e.status === 'forecast').map(e => e.exDate), ['2028-06-08']);
});

test('annual projections require three past operations and never train on announcements', () => {
  const now = '2026-01-01';
  const result = buildShareDistributions([holding({ events: annual })], now);
  assert.deepEqual(result.shareDistributions.filter(e => e.status === 'forecast').map(e => e.exDate), ['2026-06-09', '2027-06-09']);
  assert.equal(shareDistributionPattern([annual[1], annual[2], event('2026-06-09')], now), null);
  assert.equal(shareDistributionPattern([event('2023-01-01'), ...annual.slice(1)], now), null);
  assert.equal(shareDistributionPattern(annual, '2026-08-01'), null, 'missed cycle stops projections');
});

test('confirmed announcements, including missing ratios, replace only nearby share forecasts', () => {
  for (const numerator of [1, null]) {
    const data = buildShareDistributions([holding({ events: [...annual, event('2026-06-18', numerator)] })], '2026-01-01');
    const entries = data.shareDistributions.filter(e => e.exDate.startsWith('2026'));
    assert.equal(entries.length, 1); assert.equal(entries[0].status, 'announced');
    assert.equal(entries[0].totalAmount, numerator === null ? null : 300);
    assert.equal(data.shareDistributions.filter(e => e.exDate.startsWith('2027')).length, 1);
  }
});

test('Interparfums changing to 1-for-20 is valued at that ratio and stops an older pattern', () => {
  const data = dashboard([holding({ code: 'ITP', name: 'Interparfums', events: [...annual, event('2026-07-08', 1, 20)] })]);
  assert.equal(summary(data).shareTotal, 150);
  assert.equal(data.shareDistributions.filter(e => e.status === 'forecast').length, 0);
  assert.equal(summary(data).complete, false);
});

test('a verified 1-for-1 bonus is valid, outages stop forecasts, and unknown coverage is not zero', () => {
  assert.equal(summary(dashboard([holding({ events: [event('2026-06-08', 1, 1)] })])).shareTotal, 3000);
  const data = dashboard([holding({ events: annual, coverage: { status: 'partial', fromDate: null, throughDate: asOf, updatedAt: asOf, announcementsAvailable: false } })], '2026-01-01');
  assert.equal(data.shareDistributions.filter(e => e.status === 'forecast').length, 0);
  const unsupported = summary(dashboard([holding({ events: [], coverage: { status: 'unavailable', fromDate: null, throughDate: null, updatedAt: null } })]));
  assert.equal(unsupported.shareAvailable, false); assert.equal(unsupported.complete, false);
  const absent = summary(dashboard([holding({ events: [] })]));
  assert.equal(absent.shareTotal, 0); assert.equal(absent.shareAvailable, true); assert.equal(absent.complete, true);
  const legacy = buildDividendDashboard([{ code: 'AI', name: 'Air Liquide', shares: 20, history: [], coverage: holding().coverage }], asOf);
  assert.equal(summary(legacy).complete, false, 'older servers do not establish absence of free shares');
});

test('coverage labels distinguish unsupported markets, source outages and incomplete history', () => {
  for (const [reason, expected] of [['unsupported_market', /Marchés non couverts/], ['source_unavailable', /Sources indisponibles/]]) {
    const data = dashboard([holding({ events: [], coverage: { ...holding().coverage, status: 'unavailable', reason } })]);
    assert.match(shareDistributionCoverageLabel(data, 2026), expected);
  }
  const incomplete = dashboard([holding({ coverage: { ...holding().coverage, throughDate: '2025-01-01' } })]);
  assert.match(shareDistributionCoverageLabel(incomplete, 2026), /Historique partiel/);
  const noForecast = dashboard([holding({ events: holding().events.slice(0, 1) })]);
  assert.match(shareDistributionCoverageLabel(noForecast, 2026), /Prévisions non disponibles/);
  assert.doesNotMatch(shareDistributionCoverageLabel(noForecast, 2026), /Historique partiel/);
  assert.equal(shareDistributionCoverageLabel(noForecast, 2024), null);
  assert.equal(shareDistributionCoverageLabel(dashboard([holding({ events: [] })]), 2026), null);
  const missing = dashboard(); missing.shareDistributionCoverage = [];
  assert.match(shareDistributionCoverageLabel(missing, 2026), /Données indisponibles/);
});
