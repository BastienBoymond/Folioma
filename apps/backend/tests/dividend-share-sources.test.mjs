import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYahooShareRatios, parseEuronextShareNotices, noticeMatchesInstrument, fetchShareDistributionSources, distributionInstrument } from '../src/services/share-distribution-sources.ts';

const instrument = { isin: 'FR0000120073', market: 'XPAR', suffix: '.PA' };
// Minimal rows from the public Air Liquide and Interparfums notice lists (18 September 2026).
const row = (id, date, type = 'Free allocation') => `<tr class="row_${id} "><td class="noticenumber">PAR_${id}</td><td>04 Jun 2026</td><td>${date}</td><td>CE - Shares - ${type}</td><td>Multiple</td></tr>`;
const details = (isin = instrument.isin, market = 'XPAR') => `<table><tr><th>SYMBOL</th><th>NAME</th><th>ISIN</th><th>MARKET</th><th>MIC</th><th>TYPE</th></tr><tr><td>AI</td><td>AIR LIQUIDE</td><td>${isin}</td><td>Euronext Paris</td><td>${market}</td><td>Stock</td></tr></table>`;
const split = (date, numerator = 11, denominator = 10) => ({ date: Date.parse(`${date}T09:00:00Z`) / 1000, numerator, denominator });
const chart = splits => ({ chart: { result: [{ events: { splits } }] } });
function provider({ noticeHtml = row('2579381', '08 Jun 2026'), splits = { groupedMonth: split('2026-06-08') }, detailHtml = details(), quotes = [{ symbol: 'AI.PA', quoteType: 'EQUITY' }], pageTwoFailure = false } = {}) {
  const calls = [];
  return { calls, fetch: async url => {
    calls.push(url);
    if (url.includes('/search?')) return Response.json({ quotes });
    if (url.includes('/chart/')) return Response.json(chart(splits));
    if (url.includes('getNoticePublicDetail')) return new Response(detailHtml);
    if (url.includes('getNoticePublicData')) return pageTwoFailure && url.includes('pageNum=2') ? new Response('', { status: 503 }) : new Response(noticeHtml);
    throw new Error(`Unexpected source: ${url}`);
  } };
}
test('Yahoo ratios subtract existing shares and use event.date rather than the aggregation key', () => {
  const data = parseYahooShareRatios(chart({ '2026-06-01': split('2026-06-08'), b: split('2026-07-08', 21, 20), c: split('2026-08-08', 2, 1), d: split('2026-09-08', 1, 10) }));
  assert.deepEqual(data.get('2026-06-08'), { newShares: 1, existingShares: 10 });
  assert.deepEqual(data.get('2026-07-08'), { newShares: 1, existingShares: 20 });
  assert.deepEqual(data.get('2026-08-08'), { newShares: 1, existingShares: 1 });
  assert.equal(data.has('2026-09-08'), false);
  assert.equal(parseYahooShareRatios({ chart: { result: null } }), null);
  assert.equal(parseYahooShareRatios(chart({ a: split('2026-06-08', 11, 0) })), null);
});
test('Euronext parser distinguishes free allocations, splits, invalid dates and unrelated instruments', () => {
  const parsed = parseEuronextShareNotices(row('2579381', '08 Jun 2026') + row('2', '08 Jun 2026', 'Stock split') + '<a href="?pageNum=3">3</a>');
  assert.deepEqual(parsed.notices, [{ noticeId: '2579381', exDate: '2026-06-08' }]);
  assert.equal(parsed.lastPage, 3);
  assert.equal(parseEuronextShareNotices(row('3', '31 Feb 2026')).valid, false);
  assert.equal(parseEuronextShareNotices('<html>Maintenance</html>').valid, false);
  assert.equal(noticeMatchesInstrument(details(), instrument), true);
  assert.equal(noticeMatchesInstrument(details('FR0004024222'), instrument), false);
  assert.equal(noticeMatchesInstrument(details(instrument.isin, 'XAMS'), instrument), false);
  assert.equal(distributionInstrument({ info: { isin: instrument.isin, exchange: 'Euronext Paris' } }).market, 'XPAR');
  assert.equal(distributionInstrument({ info: { isin: 'US67066G1040', exchange: 'Nasdaq' } }), null);
});
test('Air Liquide is corroborated across both sources; duplicate notices count once', async () => {
  const fixture = provider({ noticeHtml: row('2579381', '08 Jun 2026') + row('999', '08 Jun 2026') });
  const result = await fetchShareDistributionSources(instrument, '2026-09-18', fixture.fetch);
  assert.equal(result.events.length, 1); assert.equal(result.coverage.status, 'complete');
  assert.deepEqual(result.events[0].ratio, { newShares: 1, existingShares: 10 });
  assert.equal(result.events[0].exDate, '2026-06-08'); assert.equal(result.events[0].sources.length, 3);
  assert.match(fixture.calls.find(url => url.includes('/search?')), /q=FR0000120073/);
});
test('Interparfums uses the same collector with its verified 1-for-20 allocation', async () => {
  const itp = { ...instrument, isin: 'FR0004024222' };
  const fixture = provider({ noticeHtml: row('2599889', '08 Jul 2026'), splits: { a: split('2026-07-08', 21, 20) }, detailHtml: details(itp.isin), quotes: [{ symbol: 'ITP.PA' }] });
  const result = await fetchShareDistributionSources(itp, '2026-09-18', fixture.fetch);
  assert.equal(result.events.length, 1); assert.equal(result.events[0].isin, itp.isin);
  assert.deepEqual(result.events[0].ratio, { newShares: 1, existingShares: 20 });
});
test('a split alone is not a distribution, while a confirmed 1-for-1 free allocation is included', async () => {
  for (const type of ['Stock split', 'Free allocation']) {
    const fixture = provider({ noticeHtml: row('1', '08 Jun 2026', type), splits: { a: split('2026-06-08', 2, 1) } });
    const data = await fetchShareDistributionSources(instrument, '2026-09-18', fixture.fetch);
    assert.equal(data.events.length, type === 'Stock split' ? 0 : 1);
    assert.equal(data.coverage.status, 'complete');
  }
});
test('announced unknown ratios remain visible and ambiguous Yahoo listings are rejected', async () => {
  const fixture = provider({ noticeHtml: row('1', '18 Dec 2026'), quotes: [{ symbol: 'AI.PA' }, { symbol: 'AID.PA' }] });
  const data = await fetchShareDistributionSources(instrument, '2026-09-18', fixture.fetch);
  assert.equal(data.events.length, 1); assert.equal(data.events[0].ratio, null);
  assert.equal(data.coverage.status, 'partial'); assert.equal(data.coverage.announcementsAvailable, true);
  assert.equal(fixture.calls.some(url => url.includes('/chart/')), false);
});
test('paging failures preserve verified events with partial coverage; HTML failures are unavailable', async () => {
  const fixture = provider({ noticeHtml: row('1', '08 Jun 2026') + '<a href="?pageNum=2">2</a>', pageTwoFailure: true });
  const partial = await fetchShareDistributionSources(instrument, '2026-09-18', fixture.fetch);
  assert.equal(partial.events.length, 1); assert.equal(partial.coverage.status, 'partial');
  assert.equal(partial.coverage.announcementsAvailable, false); assert.equal(partial.coverage.fromDate, null);
  const invalid = provider({ noticeHtml: '<html>Unavailable</html>' });
  const unavailable = await fetchShareDistributionSources(instrument, '2026-09-18', invalid.fetch);
  assert.equal(unavailable.coverage.status, 'unavailable'); assert.equal(unavailable.events.length, 0);
});
