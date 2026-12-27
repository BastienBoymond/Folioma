import { test, before, after, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { sonyProvider } from './fixtures/security-distributions.mjs';
process.env.JWT_SECRET = 'dividend-test-secret';
process.env.STRIPE_SECRET_KEY = 'test';
process.env.STRIPE_WEBHOOK_SECRET = 'test';
const { db } = await import('../src/db/index.ts');
const { marketStorage } = await import('../src/services/market-data.service.ts');
const { shareDistributionService, createShareDistributionService } = await import('../src/services/share-distribution.service.ts');
const { dividendRoutes } = await import('../src/routes/dividend.routes.ts');
const { createApiClient } = await import('../../../libs/api-client/dist/index.js');
let server, baseUrl;
const now = new Date().toISOString().slice(0, 10), year = Number(now.slice(0, 4));
const token = jwt.sign({ userId: '7', email: 'test@example.test', tier: 'free' }, process.env.JWT_SECRET);
const stock = { code: 'FR', shares: 2.5, assetType: 'stock' };
function seed({ owner = true, stocks = [] } = {}) {
  mock.method(shareDistributionService, 'getHolding', async stock => ({ ...stock, name: stock.name ?? stock.code, events: [], quote: null, coverage: { status: 'complete', fromDate: `${year - 4}-01-01`, throughDate: now, updatedAt: new Date().toISOString(), announcementsAvailable: true } }));
  mock.method(db, 'select', fields => ({ from: () => ({ where: () => fields ? { limit: async () => owner ? [{ id: 1 }] : [] } : Promise.resolve(stocks) }) }));
  mock.method(db.query.stockPrices, 'findFirst', async () => ({ name: 'Entreprise test' }));
  mock.method(db.query.dividendCacheMeta, 'findFirst', async () => ({ dataVersion: 2, lastScrapedAt: new Date(), hasData: true,
    coverage: { status: 'complete', fromDate: `${year - 4}-01-01`, throughDate: now, updatedAt: new Date().toISOString() } }));
  mock.method(db.query.dividends, 'findMany', async () => [year - 2, year - 1, year].map(y => ({ code: 'FR', fiscalYear: y, exDate: `${y}-01-01`, payDate: null, amount: 2, currency: 'EUR' })));
}
before(async () => {
  const app = express(); app.use('/api/dividends', dividendRoutes);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});
afterEach(() => mock.restoreAll());
after(() => new Promise(resolve => server.close(resolve)));
const get = path => fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
test('dashboard requires authentication before reading portfolio data', async () => {
  const res = await fetch(`${baseUrl}/dividends/dashboard/1`);
  assert.equal(res.status, 401);
});
test('dashboard refuses a portfolio the caller does not own', async () => {
  seed({ owner: false });
  assert.equal((await get('/dividends/dashboard/1')).status, 404);
});
test('empty and crypto-only portfolios return a valid six-year dashboard', async () => {
  for (const stocks of [[], [{ ...stock, assetType: 'crypto' }]]) {
    mock.restoreAll(); seed({ stocks });
    const res = await get('/dividends/dashboard/1');
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.years.length, 6); assert.equal(data.currentYear, year);
    assert.deepEqual(data.entries, []); assert.deepEqual(data.coverage, []);
  }
});
test('shared API client exposes native-currency dashboard and legacy calendar remains compatible', async () => {
  seed({ stocks: [stock, { ...stock, shares: 0.5 }] });
  const client = createApiClient({ baseUrl, deviceLabel: 'test', storage: {
    get: async () => ({ tokens: { accessToken: token, refreshToken: 'test', expiresAt: Date.now() + 3600000 }, user: { id: '7', email: 'test@example.test', tier: 'free' } }), set: async () => {}, clear: async () => {},
  } });
  const data = await client.getDividendDashboard('1');
  assert.equal(data.entries[0].shares, 3);
  assert.equal(data.entries[0].currency, 'EUR');
  assert.equal(data.entries[0].status, 'historical');
  assert.equal(data.coverage.length, 1);
  const legacy = await client.getDividendCalendar('1');
  assert.equal(legacy.totalAnnualIncome, 6);
  assert.ok(legacy.entries.every(e => typeof e.isPredicted === 'boolean' && typeof e.totalAmount === 'number'));
});

test('legacy EUR amounts and yields convert both dividend and quote currencies', async () => {
  seed({ stocks: [stock] });
  mock.method(db.query.dividends, 'findMany', async () => [year - 2, year - 1, year].map(y => ({ code: 'MIXED', fiscalYear: y, exDate: `${y}-01-01`, payDate: null, amount: 20, currency: 'MXN' })));
  mock.method(marketStorage, 'get', async () => undefined);
  mock.method(marketStorage, 'set', async () => {});
  const originalFetch = globalThis.fetch;
  mock.method(globalThis, 'fetch', async (input, init) => String(input).includes('open.er-api.com')
    ? Response.json({ result: 'success', base_code: 'EUR', time_last_update_unix: Date.now() / 1000, rates: { EUR: 1, USD: 2, MXN: 20 } }) : originalFetch(input, init));
  const client = createApiClient({ baseUrl, deviceLabel: 'test', storage: { get: async () => null, set: async () => {}, clear: async () => {} } });
  const info = await client.getDividendInfo('MIXED', 'Entreprise test', 100, 'USD');
  assert.equal(info.lastAmount, 1);
  assert.ok(info.history.every(div => div.currency === 'EUR' && div.amount === 1));
  assert.equal(info.annualYield, 2, '1 EUR annual dividend / 50 EUR share price');
  const oldClient = await client.getDividendInfo('MIXED', 'Entreprise test', 100);
  assert.equal(oldClient.lastAmount, 1);
  assert.equal(oldClient.annualYield, null, 'unknown quote units must not produce a guessed yield');
  const calendar = await (await get('/dividends/calendar/1')).json();
  assert.equal(calendar.totalAnnualIncome, 2.5);
  assert.ok(calendar.entries.every(entry => entry.amountPerShare === 1 && entry.totalAmount === 2.5));
});

test('the dashboard exposes valued shares additively while the legacy calendar keeps only cash', async () => {
  seed({ stocks: [{ ...stock, shares: 20 }] });
  const shares = mock.method(shareDistributionService, 'getHolding', async stock => ({ ...stock, name: 'Air Liquide',
    events: [year - 4, year - 2, year].map(y => ({ id: `FR0000120073:XPAR:${y}-01-01`, isin: 'FR0000120073', market: 'XPAR', exDate: `${y}-01-01`, allocationDate: null,
      ratio: { newShares: 1, existingShares: 10 }, sources: ['https://live.euronext.com'] })),
    coverage: { status: 'complete', fromDate: `${year - 6}-01-01`, throughDate: now, updatedAt: now, announcementsAvailable: true },
    quote: { price: 150, currency: 'EUR', asOf: now, status: 'fresh' },
  }));
  const data = await (await get('/dividends/dashboard/1')).json();
  assert.equal(data.shareDistributions.find(e => e.exDate === `${year}-01-01`).totalAmount, 300);
  assert.equal(data.shareDistributionCoverage[0].forecastSupported, true);
  assert.equal(data.securityDistributions.find(e => e.exDate === `${year}-01-01`).totalAmount, 300);
  assert.equal(data.securityDistributionCoverage[0].applicability, 'applicable');
  assert.ok(data.entries.every(e => e.amountPerShare === 2));
  const legacy = await (await get('/dividends/calendar/1')).json();
  assert.equal(legacy.totalAnnualIncome, 40);
  assert.equal(legacy.shareDistributions, undefined);
  assert.equal(legacy.securityDistributions, undefined);
  assert.equal(shares.mock.callCount(), 1, 'legacy requests do not fetch extra corporate actions or quotes');
});

test('Sony and gold pass through sources, cache and the dashboard without leaking spin-offs into legacy arrays', async () => {
  seed({ stocks: [{ code: 'US8356993076', shares: 20, assetType: 'stock' }, { code: 'IE00B4ND3602', shares: 1, assetType: 'stock' }] });
  mock.method(db.query.dividends, 'findMany', async () => []);
  const provider = sonyProvider(), saved = new Map();
  const service = createShareDistributionService({ ...provider,
    storage: { get: async key => saved.get(key), set: async (key, value) => { saved.set(key, value); } },
    getQuote: async code => ({ info: { isin: code, exchange: 'OTC' }, name: code, today: { current: 150 }, currency: 'USD', quotedAt: `${now}T00:00:00Z`, status: 'fresh' }),
    fetch: async url => url.includes('/chart/SFGYY') ? Response.json({ chart: { result: [{ meta: {
      symbol: 'SFGYY', currency: 'USD', instrumentType: 'EQUITY', regularMarketPrice: 5, regularMarketTime: Date.now() / 1000 - 60,
    } }] } }) : provider.fetch(url),
  });
  mock.method(shareDistributionService, 'getHolding', service.getHolding);
  const data = await (await get('/dividends/dashboard/1')).json();
  assert.deepEqual(data.shareDistributions, []);
  assert.equal(data.securityDistributions.length, 1);
  const event = data.securityDistributions[0];
  assert.equal(event.heldSecurity.symbol, 'SONY'); assert.equal(event.receivedSecurity.symbol, 'SFGYY');
  assert.equal(event.quantity, 4); assert.equal(event.totalAmount, 20); assert.equal(event.currency, 'USD');
  assert.equal(event.exDate, null); assert.equal(event.date, '2025-10-06'); assert.equal(event.dateBasis, 'allocation_date');
  assert.equal(data.securityDistributionCoverage.find(item => item.code === 'IE00B4ND3602').applicability, 'not_applicable');
  assert.ok([...saved.keys()].every(key => key.startsWith('security-distributions:v2:')));
  assert.ok([...saved.values()].every(value => value.version === 2));
});
