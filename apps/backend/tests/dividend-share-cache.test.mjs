import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'dividend-test-secret'; process.env.STRIPE_SECRET_KEY = 'test'; process.env.STRIPE_WEBHOOK_SECRET = 'test';
const { createShareDistributionService, mergeSecurityFacts } = await import('../src/services/share-distribution.service.ts');
const time = Date.parse('2026-09-18T12:00:00Z');
const instrument = { isin: 'FR0000120073', market: 'XPAR', suffix: '.PA' };
const event = { id: 'FR0000120073:XPAR:2026-06-08', ...instrument, exDate: '2026-06-08', allocationDate: null, ratio: { newShares: 1, existingShares: 10 }, sources: ['https://live.euronext.com'] };
const security = { isin: instrument.isin, market: instrument.market, symbol: 'AI', name: 'Air Liquide' };
const data = { instrument: { ...instrument, source: 'euronext' }, cancellations: [], events: [{ ...event, type: 'bonus', heldSecurity: security, receivedSecurity: security }], coverage: { applicability: 'applicable', status: 'complete', fromDate: '2020-01-01', throughDate: '2026-09-18', updatedAt: '2026-09-18T11:00:00Z', announcementsAvailable: true } };
const quote = { name: 'Air Liquide', info: { isin: instrument.isin, exchange: 'Euronext Paris' }, today: { current: 150 }, currency: 'EUR', quotedAt: '2026-09-18T11:00:00Z', status: 'fresh' };
function fixture({ saved = { version: 2, attemptedAt: time, data }, currentQuote = quote, fetcher = async () => new Response('', { status: 503 }) } = {}) {
  let stored = structuredClone(saved), calls = 0, current = structuredClone(currentQuote);
  const service = createShareDistributionService({ storage: { get: async () => stored, set: async (_, value) => { stored = value; } },
    getQuote: async () => current, fetch: async (...args) => { calls++; return fetcher(...args); }, now: () => time });
  return { service, stored: () => stored, calls: () => calls, setQuote: value => { current = value; } };
}
test('fresh source caches reuse facts while quantities and current prices change independently', async () => {
  const f = fixture();
  const one = await f.service.getHolding({ code: 'AI', shares: 20 });
  f.setQuote({ ...quote, today: { current: 180 } });
  const two = await f.service.getHolding({ code: 'AI', shares: 35 });
  assert.equal(one.shares, 20); assert.equal(two.shares, 35); assert.equal(two.quote.price, 180);
  assert.equal(f.calls(), 0); assert.equal('quote' in f.stored().data, false); assert.equal('shares' in f.stored().data, false);
});
test('expired caches and forced cron refresh retain verified facts during provider outages', async () => {
  for (const force of [false, true]) {
    const f = fixture({ saved: { version: 2, attemptedAt: force ? time : time - 25 * 3600000, data } });
    const value = await f.service.getHolding({ code: 'AI', shares: 20 }, force);
    assert.ok(f.calls() > 0); assert.equal(value.events.length, 1); assert.equal(value.coverage.status, 'partial');
    assert.equal(value.coverage.updatedAt, data.coverage.updatedAt); assert.equal(value.coverage.announcementsAvailable, false);
    assert.equal(f.stored().attemptedAt, time);
    const count = f.calls(); await f.service.getHolding({ code: 'AI', shares: 20 });
    assert.equal(f.calls(), count, 'failed sources respect the fifteen-minute retry delay');
  }
});
test('unsupported markets and untrusted cache versions cannot silently become known empty histories', async () => {
  const f = fixture({ saved: { version: 0, attemptedAt: time, data }, currentQuote: { ...quote, info: { isin: 'US5949181045', exchange: 'Nasdaq' } } });
  const value = await f.service.getHolding({ code: 'MSFT', shares: 20 });
  assert.equal(value.events.length, 0); assert.equal(value.coverage.status, 'unavailable');
  assert.equal(value.coverage.reason, 'unsupported_market'); assert.equal(f.calls(), 0);
});
test('missing and stale quotes preserve event quantities without inventing a current valuation', async () => {
  const missing = fixture({ currentQuote: null });
  const one = await missing.service.getHolding({ code: 'AI', shares: 20 });
  assert.equal(one.events.length, 1); assert.equal(one.quote, null);
  const stale = fixture({ currentQuote: { ...quote, quotedAt: '2026-08-01T12:00:00Z' } });
  assert.equal((await stale.service.getHolding({ code: 'AI', shares: 20 })).quote.status, 'stale');
});

test('cache revisions and cancellation tombstones survive outages and stale provider responses', () => {
  const known = { ...data, events: [{ ...data.events[0], revision: 13 }] };
  const cancelled = mergeSecurityFacts({ ...data, events: [], cancellations: [{ id: event.id, revision: 14 }], coverage: { ...data.coverage, status: 'partial' } }, known);
  assert.equal(cancelled.events.length, 0);
  const stale = mergeSecurityFacts(known, cancelled);
  assert.equal(stale.events.length, 0); assert.equal(stale.cancellations.length, 1);
  const reinstated = mergeSecurityFacts({ ...known, events: [{ ...known.events[0], revision: 15 }] }, stale);
  assert.equal(reinstated.events[0].revision, 15); assert.equal(reinstated.cancellations.length, 0);
  const amended = mergeSecurityFacts({ ...known, events: [{ ...known.events[0], ratio: null, revision: 16 }], coverage: { ...data.coverage, status: 'partial' } }, reinstated);
  assert.equal(amended.events[0].ratio, null, 'an amendment cannot reuse an obsolete ratio');
  const older = mergeSecurityFacts(known, reinstated);
  assert.equal(older.events[0].revision, 15);
});

test('old cache versions rebuild and resolved identity changes cannot reuse facts for a different security', async () => {
  const old = fixture({ saved: { version: 1, attemptedAt: time, data } });
  assert.equal((await old.service.getHolding({ code: 'AI', shares: 20 })).events.length, 0);
  assert.ok(old.calls() > 0); assert.equal(old.stored().version, 2);
  const changed = fixture({ currentQuote: { ...quote, info: { isin: 'US5949181045', exchange: 'Nasdaq' } } });
  const value = await changed.service.getHolding({ code: 'AI', shares: 20 });
  assert.equal(value.events.length, 0); assert.equal(value.securityCoverage.reason, 'unsupported_market');
});

test('gold caches applicability without storing quantities or a quote', async () => {
  const gold = fixture({ saved: null, currentQuote: { ...quote, info: { isin: 'IE00B4ND3602', exchange: 'OTC' } } });
  const result = await gold.service.getHolding({ code: '3kPHYMF', shares: 20 });
  assert.equal(result.securityCoverage.applicability, 'not_applicable'); assert.equal(gold.calls(), 0);
  assert.equal('quote' in gold.stored().data, false); assert.equal('shares' in gold.stored().data, false);
});
