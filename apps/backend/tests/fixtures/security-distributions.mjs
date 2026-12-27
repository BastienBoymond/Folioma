export const sonyInstrument = { isin: 'US8356993076', market: 'XNYS', source: 'sony' };
export const sonyNotice = `Security Name: Sony Group Corporation (SONY) ADR
CUSIP: 835699307 TICKER: SONY
Corporate Action Type: Spin Off with DR Distribution - Final Announcement
Foreign Date DR Date
Record Date September 30, 2025 September 29, 2025
Payment Date October 01, 2025 October 06, 2025
Effective Date October 01, 2025 N/A
DR Distribution Rate: 1 new SFGI ADS will be issued for every 5 existing Sony ADSs held on the DR Record Date
SFGI CUSIP: 83571B100 Ticker: SFGYY Underlying Share ISIN: JP3435350008
ADR Ratio: 1 ADS(s): 5 Common Share(s)`;
export const citiSplit = 'Corporate Action/ Stock Split ISIN:US8356993076 ADR Record Date:30-Sep-2024 Stock Percent Rate:400';
export const citiHistory = `<h1>Full Dividend History Report</h1>US8356993076<table>
<tr><td>09/30/2024</td><td>10/08/2024</td><td><a href="viewDocument.aspx?annid=2&amp;divid=400&amp;secid=SONY&amp;type=P">Notice</a></td><td>Stock</td><td>400.00</td></tr>
<tr><td>03/30/2020</td><td>06/12/2020</td><td></td><td>Cash</td><td>0.00</td></tr>
<tr><td>09/30/2019</td><td>12/10/2019</td><td></td><td>Cash</td><td>0.00</td></tr></table>`;
export const jpmEvent = { workId: '43849', sequenceNo: 13, eventDate: '2025-10-03T00:00:00.000Z', action: 'Spin-off', status: 'Final', notices: { pdf: 'd8711c109b184596bc0a2ddde7afec56' } };
export function sonyProvider({ pages = [[jpmEvent, { ...jpmEvent, sequenceNo: 6, status: 'Amended' }]], failPage = -1,
  history = citiHistory, split = citiSplit, notice = sonyNotice, profile = 'US8356993076 4/1/25: JPM appointed successor depositary from Citi', failCiti = false } = {}) {
  const calls = [];
  const fetch = async url => {
    calls.push(url);
    if (url.includes('pgm_dispaDivd')) return new Response(history, { status: failCiti ? 503 : 200 });
    if (url.includes('pgm_d.aspx')) return new Response(profile);
    if (url.includes('viewDocument.aspx')) return new Response(split);
    if (url.includes('/cms/document')) return new Response(notice);
    if (url.includes('otherCorporateActions')) {
      const offset = Number(new URL(url).searchParams.get('offset'));
      let page = 0, consumed = 0;
      while (page < pages.length && consumed < offset) consumed += pages[page++].length;
      if (page === failPage) return new Response('', { status: 503 });
      return Response.json({ data: { items: pages[page] ?? [], pagination: { hasMore: page < pages.length - 1,
        totalItems: pages.flat().length } } });
    }
    throw new Error(`Unexpected source ${url}`);
  };
  return { calls, fetch, readPdf: async bytes => bytes.toString() };
}
