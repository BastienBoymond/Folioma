import test from 'node:test';
import assert from 'node:assert/strict';
import { securityDistributionInstrument, fetchSecurityDistributionSources, parseSonyDistributionNotice, fetchReceivedSecurityQuote } from '../src/services/security-distribution-sources.ts';
import { sonyInstrument, sonyNotice, citiSplit, citiHistory, jpmEvent, sonyProvider } from './fixtures/security-distributions.mjs';

const asOf = '2026-09-18';
test('targeted sources require the exact security ISIN and leave unknown markets unsupported', async () => {
  for (const [isin, source] of [['IE00B4ND3602', 'gold'], ['US67066G1040', 'nvidia'], ['US8356993076', 'sony']]) {
    assert.equal(securityDistributionInstrument({ info: { isin, exchange: 'OTC' } }).source, source);
  }
  assert.equal(securityDistributionInstrument({ name: 'NVIDIA', info: { isin: 'US5949181045', exchange: 'Nasdaq' } }), null);
  assert.equal(securityDistributionInstrument({ name: 'Sony', info: { isin: 'JP3435000009', exchange: 'Tokyo' } }), null);
  const gold = await fetchSecurityDistributionSources({ isin: 'IE00B4ND3602', market: '', source: 'gold' }, asOf, { fetch: () => { throw new Error('Gold policy needs no feed'); } });
  assert.equal(gold.coverage.applicability, 'not_applicable'); assert.deepEqual(gold.events, []);
});

test('Sony combines historical Citi and current JPM data, selecting the latest revision once across pages', async () => {
  const provider = sonyProvider({ pages: [[{ ...jpmEvent, sequenceNo: 3, status: 'Initial' }], [jpmEvent, { ...jpmEvent, sequenceNo: 6 }]] });
  const data = await fetchSecurityDistributionSources(sonyInstrument, asOf, provider);
  assert.equal(data.coverage.status, 'complete'); assert.equal(data.coverage.fromDate, '2020-01-01');
  assert.equal(data.events.length, 1); assert.equal(data.events[0].revision, 13);
  assert.deepEqual(data.events[0].ratio, { newShares: 1, existingShares: 5 });
  assert.equal(data.events[0].receivedSecurity.symbol, 'SFGYY');
  assert.equal(data.events[0].allocationDate, '2025-10-06'); assert.equal(data.events[0].exDate, null);
  assert.equal(provider.calls.filter(url => url.includes('/cms/document')).length, 1);
  assert.ok(provider.calls.some(url => url.includes('offset=1')));
});

test('Sony cancellation supersedes final notices and historical split labels are checked against the notice', async () => {
  const cancelled = await fetchSecurityDistributionSources(sonyInstrument, asOf, sonyProvider({ pages: [[jpmEvent, { ...jpmEvent, sequenceNo: 14, status: 'Cancelled' }]] }));
  assert.deepEqual(cancelled.events, []); assert.deepEqual(cancelled.cancellations, [{ id: 'jpm:835699307:43849', revision: 14 }]);
  for (const split of [citiSplit.replace('Stock Split', 'Bonus Issue'), citiSplit.replace('400', '500'), citiSplit.replace('2024', '2023')]) {
    const data = await fetchSecurityDistributionSources(sonyInstrument, asOf, sonyProvider({ split }));
    assert.equal(data.coverage.status, 'partial'); assert.equal(data.coverage.reason, 'unclassified_event');
  }
});

test('incorrect identities, transition metadata, and unclassified events never produce complete coverage', async () => {
  for (const overrides of [{ history: citiHistory.replace('US8356993076', 'US0000000000') }, { profile: 'US8356993076 Depositary Citi' },
    { pages: [[{ ...jpmEvent, action: 'Unknown distribution' }]] }, { notice: sonyNotice.replace('83571B100', '000000000') }]) {
    const data = await fetchSecurityDistributionSources(sonyInstrument, asOf, sonyProvider(overrides));
    assert.notEqual(data.coverage.status, 'complete');
  }
  assert.equal(parseSonyDistributionNotice(sonyNotice.replace('835699307', '000000000')), null);
  assert.equal(parseSonyDistributionNotice(sonyNotice.replace('every 5 existing', 'every 0 existing')), null);
});

test('outages and truncated pagination retain verified Sony events with partial coverage', async () => {
  for (const overrides of [{ failCiti: true }, { pages: [[jpmEvent], [{ ...jpmEvent, sequenceNo: 6 }]], failPage: 1 }]) {
    const data = await fetchSecurityDistributionSources(sonyInstrument, asOf, sonyProvider(overrides));
    assert.equal(data.events.length, 1); assert.equal(data.coverage.status, 'partial');
    assert.equal(data.coverage.reason, 'source_unavailable'); assert.equal(data.coverage.announcementsAvailable, false);
  }
});

const nvidiaRow = (id = '1984281', type = 'Diverse Announcement') => `<tr class="row_${id}"><td class="noticenumber">MIL_${id}</td><td>04 Jun 2024</td><td>07 Jun 2024</td><td>CE - ${type}</td></tr>`;
function nvidiaProvider({ issuer = 'NVIDIA ten-for-one forward stock split effective June 7, 2024', notice = nvidiaRow(), detail = '<tr><td>US67066G1040</td><td>BGEM</td></tr>', fail = false } = {}) {
  return { fetch: async url => {
    if (fail) return new Response('', { status: 503 });
    if (url.includes('/search?')) return Response.json({ quotes: [{ symbol: '1NVDA.MI', quoteType: 'EQUITY' }] });
    if (url.includes('/chart/')) return Response.json({ chart: { result: [{ events: { splits: { split: { date: Date.parse('2024-06-10') / 1000, numerator: 10, denominator: 1 } } } }] } });
    if (url.includes('getNoticePublicData')) return new Response(notice);
    if (url.includes('getNoticePublicDetail')) return new Response(detail);
    if (url.includes('nvidianews')) return new Response(issuer);
    throw new Error(url);
  } };
}
test('NVIDIA verifies the issuer split and limits coverage to the observed GEM interval', async () => {
  const instrument = { isin: 'US67066G1040', market: 'XNAS', source: 'nvidia' };
  const data = await fetchSecurityDistributionSources(instrument, asOf, nvidiaProvider());
  assert.equal(data.coverage.status, 'complete'); assert.equal(data.coverage.fromDate, '2024-06-07');
  assert.deepEqual(data.events, [], 'ten-for-one split must add no distribution');
  for (const options of [{ issuer: 'Maintenance' }, { detail: '<tr><td>US5949181045</td><td>BGEM</td></tr>' }, { notice: nvidiaRow('999', 'Unknown Action') }, { fail: true }]) {
    const incomplete = await fetchSecurityDistributionSources(instrument, asOf, nvidiaProvider(options));
    assert.notEqual(incomplete.coverage.status, 'complete');
  }
});

test('recipient quotes use the exact ADR, market observation time and currency; failures remain null', async () => {
  const now = Date.parse('2026-09-18T18:00:00Z');
  const meta = { symbol: 'SFGYY', currency: 'USD', instrumentType: 'EQUITY', regularMarketPrice: 5, regularMarketTime: now / 1000 - 60 };
  const fetcher = overrides => async () => Response.json({ chart: { result: [{ meta: { ...meta, ...overrides } }] } });
  assert.equal((await fetchReceivedSecurityQuote('SFGYY', now, fetcher({}))).price, 5);
  assert.equal((await fetchReceivedSecurityQuote('SFGYY', now, fetcher({ regularMarketTime: now / 1000 - 8 * 86400 }))).status, 'stale');
  for (const overrides of [{ symbol: 'SONY' }, { currency: 'JPY' }, { regularMarketPrice: -1 }, { regularMarketTime: now / 1000 + 1 }]) {
    assert.equal(await fetchReceivedSecurityQuote('SFGYY', now, fetcher(overrides)), null);
  }
  assert.equal(await fetchReceivedSecurityQuote('SONY', now, fetcher({})), null);
  assert.equal(await fetchReceivedSecurityQuote('SFGYY', now, async () => { throw new Error('offline'); }), null);
});
