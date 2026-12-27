import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import cron from 'node-cron';
process.env.JWT_SECRET = 'dividend-test-secret'; process.env.STRIPE_SECRET_KEY = 'test'; process.env.STRIPE_WEBHOOK_SECRET = 'test';
const { db } = await import('../src/db/index.ts');
const { startDailyCrawlerJob } = await import('../src/jobs/daily-crawler.job.ts');
const { refreshAllDividends } = await import('../src/services/dividend.service.ts');
const { shareDistributionService } = await import('../src/services/share-distribution.service.ts');

test('dividends refresh daily in Paris time and overlapping runs are skipped', async () => {
  const schedules = [];
  mock.method(cron, 'schedule', (expression, callback, options) => { schedules.push({ expression, callback, options }); });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const select = mock.method(db, 'selectDistinct', () => ({ from: () => gate }));
  mock.method(console, 'log', () => {});
  try {
    startDailyCrawlerJob();
    const dividends = schedules.find(item => item.expression === '0 3 * * *');
    assert.ok(dividends);
    assert.equal(dividends.options.timezone, 'Europe/Paris');
    const first = dividends.callback();
    await dividends.callback();
    assert.equal(select.mock.callCount(), 1);
    release([]); await first;
    await dividends.callback();
    assert.equal(select.mock.callCount(), 2);
  } finally { mock.restoreAll(); }
});

test('daily refresh includes share distributions even when cash sources fail, and skips crypto', async () => {
  mock.method(db, 'selectDistinct', () => ({ from: async () => [{ code: 'AI', assetType: 'stock' }, { code: 'BTC', assetType: 'crypto' }] }));
  mock.method(db.query.dividendCacheMeta, 'findFirst', async () => { throw new Error('cash cache unavailable'); });
  const shares = mock.method(shareDistributionService, 'getHolding', async () => ({ coverage: { status: 'partial' } }));
  const logs = mock.method(console, 'log', () => {});
  mock.method(console, 'error', () => {});
  try {
    await refreshAllDividends();
    assert.equal(shares.mock.callCount(), 1);
    assert.equal(shares.mock.calls[0].arguments[0].code, 'AI');
    assert.equal(shares.mock.calls[0].arguments[1], true);
    assert.match(logs.mock.calls.at(-1).arguments[0], /"shares":\{"complete":0,"partial":1/);
  } finally { mock.restoreAll(); }
});
