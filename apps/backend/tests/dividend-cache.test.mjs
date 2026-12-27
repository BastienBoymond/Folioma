import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'dividend-test-secret'; process.env.STRIPE_SECRET_KEY = 'test'; process.env.STRIPE_WEBHOOK_SECRET = 'test';
const { db } = await import('../src/db/index.ts');
const { getDividendData } = await import('../src/services/dividend.service.ts');
let writes;
function database(meta, history = []) {
  writes = [];
  mock.method(db.query.dividendCacheMeta, 'findFirst', async () => meta);
  mock.method(db.query.dividends, 'findMany', async () => history);
  mock.method(db, 'transaction', async fn => fn({
    execute: async () => {}, delete: () => ({ where: async () => {} }),
    select: () => ({ from: async () => [{ id: 0 }] }),
    insert: table => ({ values: values => {
      writes.push(values);
      return { onConflictDoUpdate: async () => {} };
    } }),
  }));
}
afterEach(() => mock.restoreAll());
const old = { code: 'CACHE', exDate: '2025-05-20', fiscalYear: 2025, payDate: null, amount: 2, currency: 'EUR' };
const coverage = { status: 'complete', fromDate: '2022-01-01', throughDate: '2026-09-16', updatedAt: '2026-09-16T00:00:00Z' };
test('old cache versions are never served when sources fail', async () => {
  database({ dataVersion: 0, lastScrapedAt: new Date(), hasData: true, coverage: null }, [old]);
  mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }));
  const result = await getDividendData('OLD');
  assert.deepEqual(result.history, []);
  assert.equal(result.coverage.status, 'unavailable');
  assert.equal(writes.at(-1).dataVersion, 2);
});
test('refresh replaces wrong EUR currency and preserves fractional amounts', async () => {
  database({ dataVersion: 0, lastScrapedAt: new Date(), hasData: true, coverage: null }, [old]);
  mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/search?')) return Response.json({ quotes: [{ symbol: 'SONY' }] });
    if (url.includes('/chart/')) return Response.json({ chart: { result: [{ meta: { currency: 'USD' }, events: { dividends: { a: { date: Date.parse('2025-05-20T00:00:00Z') / 1000, amount: 0.12345 } } } }] } });
    return new Response('{}', { status: 404 });
  });
  const result = await getDividendData('REFRESH');
  assert.equal(result.history[0].currency, 'USD');
  assert.equal(result.history[0].amount, 0.12345);
  assert.equal(result.coverage.status, 'complete');
  assert.equal(writes[0][0].currency, 'USD');
});
test('a source outage preserves verified cached history but marks it partial', async () => {
  database({ dataVersion: 2, lastScrapedAt: new Date(0), hasData: true, coverage }, [old]);
  mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }));
  const result = await getDividendData('STALE');
  assert.equal(result.history.length, 1);
  assert.equal(result.history[0].amount, 2);
  assert.equal(result.coverage.status, 'partial');
  assert.equal(result.coverage.updatedAt, coverage.updatedAt);
});
test('a fresh current-version dataset does not call providers or rewrite storage', async () => {
  database({ dataVersion: 2, lastScrapedAt: new Date(), hasData: true, coverage }, [old]);
  const network = mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected provider call'); });
  const result = await getDividendData('CACHED');
  assert.equal(result.history.length, 1);
  assert.equal(network.mock.callCount(), 0);
  assert.equal(writes.length, 0);
});


test('request-time expiry catches up after a missed daily cron', async () => {
  database({ dataVersion: 2, lastScrapedAt: new Date(Date.now() - 25 * 3600000), hasData: true, coverage }, [old]);
  const network = mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }));
  const result = await getDividendData('MISSED-CRON');
  assert.ok(network.mock.callCount() > 0);
  assert.equal(result.coverage.status, 'partial');
});


test('calendar outages preserve previously confirmed future events when history refresh succeeds', async () => {
  const nextYear = new Date().getUTCFullYear() + 1;
  const announced = { ...old, code: 'CONFIRMED', exDate: `${nextYear}-09-30`, fiscalYear: nextYear, amount: .90 };
  database({ dataVersion: 2, lastScrapedAt: new Date(0), hasData: true, coverage }, [announced]);
  mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/search?')) return Response.json({ quotes: [{ symbol: 'TTE.PA' }] });
    if (url.includes('/chart/')) return Response.json({ chart: { result: [{ meta: { currency: 'EUR' }, events: {} }] } });
    return new Response('{}', { status: 503 });
  });
  const result = await getDividendData('CONFIRMED');
  assert.equal(result.coverage.status, 'complete');
  assert.equal(result.coverage.announcementsAvailable, false);
  assert.equal(result.history.find(div => div.exDate === announced.exDate).amount, .90);
});
