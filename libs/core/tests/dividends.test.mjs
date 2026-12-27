import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDividendDashboard as buildCashDashboard, summarizeDividendDashboard, dividendForecastPattern, dividendDateLabel, convertDividendAmount, dividendCompaniesForMonth } from '../dist/index.js';

// Cash-only fixtures explicitly declare a verified absence of share distributions.
const buildDividendDashboard = (holdings, asOf) => {
  const data = buildCashDashboard(holdings, asOf);
  return { ...data, shareDistributions: [], shareDistributionCoverage: data.coverage.map(item => ({ ...item, forecastSupported: true })) };
};
const asOf = '2026-09-17';
const dividend = (exDate, amount = 1, currency = 'EUR') => ({ code: 'TTE', exDate, fiscalYear: Number(exDate.slice(0, 4)), payDate: null, amount, currency });
const quarters = year => [3, 6, 9, 12].map(month => dividend(`${year}-${String(month).padStart(2, '0')}-20`));
const history = [2022, 2023, 2024, 2025].flatMap(quarters).concat(quarters(2026).slice(0, 2));
const holding = (overrides = {}) => ({ code: 'TTE', name: 'TotalEnergies', shares: 10, history,
  coverage: { status: 'complete', fromDate: '2022-01-01', throughDate: asOf, updatedAt: `${asOf}T12:00:00Z` }, ...overrides });
const sum = (items, field = 'total') => items.reduce((n, item) => n + item[field], 0);

test('all six years contain twelve months and reconcile to company and detail totals', () => {
  const dashboard = buildDividendDashboard([holding()], asOf);
  assert.deepEqual(dashboard.years, [2022, 2023, 2024, 2025, 2026, 2027]);
  const summaries = summarizeDividendDashboard(dashboard, 'EUR', { EUR: 1 });
  for (const year of summaries) {
    assert.equal(year.months.length, 12);
    assert.equal(year.total, 40);
    assert.equal(year.monthlyAverage, 40 / 12);
    assert.equal(sum(year.months), year.total);
    assert.equal(sum(year.companies), year.total);
    assert.equal(sum(year.entries, 'displayAmount'), year.total);
    assert.equal(year.companies[0].contribution, 100);
    assert.equal(year.complete, true);
    if (year.year > 2022) assert.equal(year.changePercent, 0);
  }
  assert.equal(summaries[0].changePercent, null);
  assert.ok(dashboard.entries.filter(e => e.status === 'forecast').every(e => e.exDate > asOf && e.exDate <= '2027-12-31'));
  assert.ok(dashboard.entries.filter(e => e.exDate < '2026-01-01').every(e => e.status === 'historical'));
});

test('announced dividends replace nearby forecasts without altering other periods', () => {
  const dashboard = buildDividendDashboard([holding({ history: [...history, dividend('2026-09-24', 1.2), dividend('2027-03-18', 1.3)] })], asOf);
  const september = dashboard.entries.filter(e => e.exDate.startsWith('2026-09'));
  assert.equal(september.length, 1);
  assert.equal(september[0].status, 'announced');
  assert.equal(september[0].totalAmount, 12);
  assert.equal(dashboard.entries.filter(e => e.exDate.startsWith('2027-03')).length, 1);
  assert.equal(dashboard.entries.filter(e => e.exDate.startsWith('2027-12')).length, 1);
});

test('duplicate lots and source events count once with the combined fractional quantity', () => {
  const dashboard = buildDividendDashboard([holding({ shares: 1.5, history: [...history, ...history] }), holding({ shares: 2.25 })], asOf);
  assert.equal(dashboard.coverage.length, 1);
  const year = summarizeDividendDashboard(dashboard, 'EUR', {}).find(y => y.year === 2026);
  assert.equal(year.payerCount, 1);
  assert.equal(year.entries.length, 4);
  assert.equal(year.total, 15);
  assert.ok(year.entries.every(e => e.shares === 3.75));
});

test('source currencies are converted before aggregation and recomputed on currency changes', () => {
  const dollarHistory = history.map(div => ({ ...div, code: 'US', amount: 2, currency: 'USD' }));
  const data = buildDividendDashboard([holding(), holding({ code: 'US', name: 'US Company', history: dollarHistory })], asOf);
  const eur = summarizeDividendDashboard(data, 'EUR', { EUR: 1, USD: 2 }).find(y => y.year === 2026);
  const usd = summarizeDividendDashboard(data, 'USD', { EUR: 1, USD: 2 }).find(y => y.year === 2026);
  assert.equal(eur.total, 80);
  assert.equal(usd.total, 160);
  assert.deepEqual(eur.companies.map(c => c.contribution), [50, 50]);
  assert.equal(convertDividendAmount(100, 'GBX', 'EUR', { GBP: 0.8 }), 1.25);
});

test('missing FX never defaults to parity and fallback FX suppresses comparisons', () => {
  const data = buildDividendDashboard([holding({ history: history.map(d => ({ ...d, currency: 'USD' })) })], asOf);
  const missing = summarizeDividendDashboard(data, 'EUR', {}).find(y => y.year === 2026);
  assert.equal(missing.total, 0);
  assert.equal(missing.complete, false);
  assert.equal(missing.changePercent, null);
  assert.ok(missing.entries.every(e => e.displayAmount === null));
  assert.equal(convertDividendAmount(1, 'USD', 'EUR', { USD: 0 }), null);
  assert.equal(summarizeDividendDashboard(data, 'EUR', { USD: 2 }, false)[4].changePercent, null);
});

test('unknown history, partial data and incomplete prior years suppress comparisons', () => {
  for (const status of ['partial', 'unavailable']) {
    const data = buildDividendDashboard([holding({ history: [], coverage: { status, fromDate: null, throughDate: null, updatedAt: null } })], asOf);
    const summaries = summarizeDividendDashboard(data, 'EUR', {});
    assert.ok(summaries.every(y => !y.complete && y.changePercent === null));
    assert.equal(summaries[4].available, status !== 'unavailable');
  }
  const data = buildDividendDashboard([holding({ coverage: { status: 'complete', fromDate: '2025-06-01', throughDate: asOf, updatedAt: null } })], asOf);
  assert.equal(summarizeDividendDashboard(data, 'EUR', {})[4].changePercent, null);
});

test('empty portfolios and known non-payers show zero, never infinite growth', () => {
  for (const holdings of [[], [holding({ history: [] })], [holding({ shares: 0 })]]) {
    const summaries = summarizeDividendDashboard(buildDividendDashboard(holdings, asOf), 'EUR', {});
    assert.ok(summaries.every(y => y.available && y.total === 0 && y.months.length === 12 && y.changePercent === null));
  }
});

test('forecasts do not invent irregular, suspended or insufficient payment patterns', () => {
  assert.deepEqual(dividendForecastPattern([dividend('2025-05-01')], asOf), []);
  assert.deepEqual(dividendForecastPattern([dividend('2025-01-01'), dividend('2025-02-01')], asOf), []);
  assert.deepEqual(dividendForecastPattern(quarters(2025), asOf), []);
  assert.deepEqual(dividendForecastPattern([...quarters(2025), dividend('2025-07-12')], asOf), []);
});

test('seasonal amounts are preserved, future announcements cannot train predictions', () => {
  const seasonal = [dividend('2024-05-20', 1), dividend('2024-11-20', 2), dividend('2025-05-20', 1), dividend('2025-11-20', 2), dividend('2026-05-20', 1.1), dividend('2027-05-20', 99)];
  const data = buildDividendDashboard([holding({ history: seasonal })], asOf);
  assert.equal(data.entries.find(e => e.exDate === '2026-11-20').amountPerShare, 2);
  assert.equal(data.entries.find(e => e.exDate === '2027-11-20').amountPerShare, 2);
  assert.equal(data.entries.find(e => e.exDate === '2027-05-20').status, 'announced');
});

test('calendar boundaries, leap days and date labels do not depend on timezone', () => {
  const old = process.env.TZ;
  try {
    for (const tz of ['America/Los_Angeles', 'Europe/Paris', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      assert.equal(dividendDateLabel('2026-01-01'), '1 janvier 2026');
      const data = buildDividendDashboard([holding({ history: [dividend('2023-02-28'), dividend('2024-02-29')] })], '2025-01-01');
      assert.equal(data.entries.find(e => e.status === 'forecast').exDate, '2025-02-28');
      assert.ok(data.entries.every(e => Number(e.exDate.slice(0, 4)) <= 2026));
      const dec = buildDividendDashboard([holding({ history: [...history, ...quarters(2026)] })], '2026-12-31');
      assert.ok(dec.entries.filter(e => e.status === 'forecast').every(e => e.exDate.startsWith('2027')));
    }
  } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});


test('converted detail amounts reconcile at displayed cent precision', () => {
  const data = buildDividendDashboard([holding({ shares: 1.3, history: history.map(d => ({ ...d, amount: .01337, currency: 'USD' })) })], asOf);
  const year = summarizeDividendDashboard(data, 'EUR', { USD: 1.17 }).find(item => item.year === 2026);
  assert.equal(year.total, .04);
  assert.equal(sum(year.entries, 'displayAmount'), year.total);
  assert.equal(sum(year.months), year.total);
});

test('a monthly announcement replaces only its own forecast slot', () => {
  const monthly = Array.from({ length: 12 }, (_, i) => dividend(`2025-${String(i + 1).padStart(2, '0')}-15`));
  const data = buildDividendDashboard([holding({ history: [...monthly, dividend('2026-01-15'), dividend('2026-02-28')] })], '2026-02-01');
  assert.equal(data.entries.filter(e => e.exDate.startsWith('2026-02')).length, 1);
  assert.equal(data.entries.filter(e => e.exDate === '2026-03-15').length, 1);
  assert.equal(data.entries.filter(e => e.exDate === '2026-02-28')[0].status, 'announced');
});


test('company-by-month totals reconcile and month selection changes the company breakdown', () => {
  const data = buildDividendDashboard([holding(), holding({ code: 'ANNUAL', name: 'Annual payer', shares: 5,
    history: [dividend('2024-06-20', 2), dividend('2025-06-20', 2), dividend('2026-06-20', 2)] })], asOf);
  const year = summarizeDividendDashboard(data, 'EUR', {})[4];
  assert.equal(year.total, 50);
  for (let i = 0; i < 12; i++) assert.equal(year.companies.reduce((total, company) => total + company.monthlyAmounts[i], 0), year.months[i].total);
  for (const company of year.companies) assert.equal(company.monthlyAmounts.reduce((a, b) => a + b, 0), company.total);
  assert.equal(dividendCompaniesForMonth(year, 6).length, 2);
  assert.deepEqual(dividendCompaniesForMonth(year, 6).map(company => company.contribution), [50, 50]);
  assert.equal(dividendCompaniesForMonth(year, 9).length, 1);
  assert.equal(dividendCompaniesForMonth(year, 9)[0].contribution, 100);
  assert.deepEqual(dividendCompaniesForMonth(year, 1), []);
  assert.equal(dividendCompaniesForMonth(year, null).length, 2);
});

test('nearby confirmed dates replace forecasts with the announced amount, never merely because the date is near', () => {
  const known = [...history, dividend('2026-09-30', .90)];
  const data = buildDividendDashboard([holding({ shares: 25, history: known })], asOf);
  const september = data.entries.filter(entry => entry.exDate.startsWith('2026-09'));
  assert.equal(september.length, 1);
  assert.equal(september[0].status, 'announced');
  assert.equal(september[0].totalAmount, 22.5);
  const withoutAnnouncement = buildDividendDashboard([holding()], '2026-09-19');
  assert.equal(withoutAnnouncement.entries.find(entry => entry.exDate === '2026-09-20').status, 'forecast');
});


test('missing announcement feeds mark forecasts partial without discarding complete past years', () => {
  const data = buildDividendDashboard([holding({ coverage: { ...holding().coverage, announcementsAvailable: false } })], asOf);
  const summaries = summarizeDividendDashboard(data, 'EUR', {});
  assert.equal(summaries[3].complete, true);
  assert.equal(summaries[4].complete, false);
  assert.equal(summaries[4].changePercent, null);
  assert.ok(summaries[4].entries.some(entry => entry.status === 'forecast'));
});
