import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYahooDividends, parseBoursoDividendCalendar } from '../src/services/dividend-sources.ts';

const yahoo = (currency, dividends) => ({ chart: { result: [{ meta: { currency }, events: { dividends } }] } });
test('Yahoo preserves native currency and per-share precision', () => {
  const result = parseYahooDividends(yahoo('USD', { a: { date: Date.parse('2026-01-01T00:00:00Z') / 1000, amount: 0.0045 } }), 'US');
  assert.equal(result[0].currency, 'USD');
  assert.equal(result[0].amount, 0.0045);
  assert.equal(result[0].exDate, '2026-01-01');
});
test('Yahoo distinguishes valid empty histories from unavailable data or ambiguous units', () => {
  assert.deepEqual(parseYahooDividends(yahoo('EUR', undefined), 'FR'), []);
  assert.equal(parseYahooDividends({ chart: { result: null } }, 'US'), null);
  assert.equal(parseYahooDividends(yahoo('GBp', {}), 'GB'), null);
  assert.equal(parseYahooDividends(yahoo('GBX', {}), 'GB'), null);
  assert.equal(parseYahooDividends({}, 'US'), null);
});
const row = (type, amount, date = '20 sept.') => `<tr><td>${date}</td><td><a href="/cours/1rPTTE/">TTE</a></td><td>${type}</td><td>${amount}</td></tr>`;
test('Boursorama only accepts ex-dates with explicit currencies in the requested month', () => {
  const html = row('Détachement', '0,85 EUR') + row('Paiement', '0,85 EUR') + row('Détachement', '0,85 $') + row('Détachement', '0,85') + row('Détachement', '0,85 €', '20 août');
  const events = parseBoursoDividendCalendar(html, '2026-09');
  assert.deepEqual(events, [{ code: '1rPTTE', date: '2026-09-20', amount: 0.85, currency: 'EUR' }]);
  assert.equal(parseBoursoDividendCalendar(row('Détachement', '1 234,567 USD'), '2026-09')[0].amount, 1234.567);
});

// Minimal reproduction of the public September 2026 Boursorama calendar.
test('full French month names and the table currency resolve the announced TotalEnergies dividend', () => {
  const header = '<thead><tr><th>Date</th><th>Société</th><th>évènement</th><th>Montant (€)</th><th>Rendement</th></tr></thead>';
  const html = `<table>${header}<tbody>${row('Détachement (acompte)', '0,90', 'mer 30 septembre')}</tbody></table>`;
  assert.deepEqual(parseBoursoDividendCalendar(html, '2026-09'), [
    { code: '1rPTTE', date: '2026-09-30', amount: 0.90, currency: 'EUR' },
  ]);
  assert.equal(parseBoursoDividendCalendar(`<table>${header}${row('Détachement', '1,20', '20 décembre')}</table>`, '2026-12').length, 1);
  assert.equal(parseBoursoDividendCalendar(`<table>${header}${row('Détachement', '1,20', '30 février')}</table>`, '2026-02').length, 0);
  assert.equal(parseBoursoDividendCalendar(`<table>${header}${row('Détachement', '1,20 $')}</table>`, '2026-09').length, 0);
});
