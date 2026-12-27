import { z } from "zod";
import type { DividendHistoryCoverage, ShareDistributionEvent, ShareDistributionRatio, StockQuote } from "@folioma/shared-types";

export interface DistributionInstrument { isin: string; market: string; suffix: string }
export interface ShareDistributionSourceData {
  instrument: DistributionInstrument | null;
  events: ShareDistributionEvent[];
  coverage: DividendHistoryCoverage;
  reason?: "unsupported_market" | "source_unavailable";
}
const markets = [
  { names: /paris|xpar/i, market: "XPAR", suffix: ".PA" },
  { names: /amsterdam|xams/i, market: "XAMS", suffix: ".AS" },
  { names: /bruxelles|brussels|xbru/i, market: "XBRU", suffix: ".BR" },
  { names: /lisbonne|lisbon|xlis/i, market: "XLIS", suffix: ".LS" },
  { names: /oslo|xosl/i, market: "XOSL", suffix: ".OL" },
  { names: /dublin|xdub/i, market: "XDUB", suffix: ".IR" },
  { names: /milan|xmil/i, market: "XMIL", suffix: ".MI" },
];
export function distributionInstrument(quote: StockQuote | null): DistributionInstrument | null {
  const isin = quote?.info?.isin;
  const market = markets.find(item => item.names.test(quote?.info?.exchange ?? ""));
  return typeof isin === "string" && /^[A-Z]{2}[A-Z0-9]{10}$/.test(isin) && market
    ? { isin, market: market.market, suffix: market.suffix } : null;
}

const yahooSplits = z.object({ chart: z.object({ result: z.array(z.object({
  events: z.object({ splits: z.record(z.object({ date: z.number().finite(), numerator: z.number().finite().positive(), denominator: z.number().finite().positive() })).optional() }).optional(),
})).nullable() }) });
export function parseYahooShareRatios(raw: unknown): Map<string, ShareDistributionRatio> | null {
  const parsed = yahooSplits.safeParse(raw);
  const result = parsed.success ? parsed.data.chart.result?.[0] : undefined;
  if (!result) return null;
  const ratios = new Map<string, ShareDistributionRatio>();
  for (const split of Object.values(result.events?.splits ?? {})) {
    const date = new Date(split.date * 1000);
    if (!Number.isFinite(date.getTime()) || split.numerator <= split.denominator) continue;
    // Yahoo reports the resulting share count, not the number of bonus shares.
    ratios.set(date.toISOString().slice(0, 10), { newShares: split.numerator - split.denominator, existingShares: split.denominator });
  }
  return ratios;
}

const clean = (text: string) => text.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function noticeDate(text: string): string | null {
  const match = clean(text).match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/);
  if (!match || !months.includes(match[2])) return null;
  const date = `${match[3]}-${String(months.indexOf(match[2]) + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  const time = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(time.getTime()) && time.toISOString().slice(0, 10) === date ? date : null;
}
export function parseEuronextShareNotices(html: string) {
  const notices: Array<{ noticeId: string; exDate: string }> = [];
  let valid = /noticenumber|No (?:data|results|notices|records)/i.test(html);
  for (const match of html.matchAll(/<tr\b[^>]*class="row_(\d+)[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...match[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => cell[1]);
    if (!/\bCE\s*-\s*Shares\s*-\s*Free allocation\b/i.test(clean(cells[3] ?? ""))) continue;
    const exDate = noticeDate(cells[2] ?? "");
    if (exDate) notices.push({ noticeId: match[1], exDate });
    else valid = false;
  }
  const pages = [...html.matchAll(/pageNum=(\d+)/g)].map(match => Number(match[1]));
  return { notices, valid, lastPage: Math.max(1, ...pages) };
}
export function noticeMatchesInstrument(html: string, instrument: DistributionInstrument): boolean {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].some(match => {
    const values = [...match[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => clean(cell[1]));
    return values.includes(instrument.isin) && values.includes(instrument.market);
  });
}

export async function fetchShareDistributionSources(instrument: DistributionInstrument, asOf: string, fetcher: typeof fetch = fetch): Promise<ShareDistributionSourceData> {
  const year = Number(asOf.slice(0, 4)), from = `${year - 6}-01-01`;
  const request = async (url: string) => {
    const result = await fetcher(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-GB,en;q=0.9" }, signal: AbortSignal.timeout(12_000) });
    if (!result.ok) throw new Error(`Source HTTP ${result.status}`);
    return result;
  };
  const base = "https://live.euronext.com";
  const noticeUrl = `${base}/en/ajax/getNoticePublicData/${instrument.isin}-${instrument.market}`;
  const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${instrument.isin}&quotesCount=10&newsCount=0`;
  let ratioUrl = searchUrl;
  const ratioTask = (async (): Promise<Map<string, ShareDistributionRatio> | null> => {
    try {
      const search = z.object({ quotes: z.array(z.object({ symbol: z.string(), quoteType: z.string().optional() })) }).parse(await (await request(searchUrl)).json());
      const matches = [...new Set(search.quotes.filter(quote => quote.symbol.endsWith(instrument.suffix) && (!quote.quoteType || quote.quoteType === "EQUITY")).map(quote => quote.symbol))];
      if (matches.length !== 1) return null;
      ratioUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(matches[0])}?interval=1d&period1=${Date.parse(`${from}T00:00:00Z`) / 1000}&period2=${Date.parse(`${year + 2}-01-01T00:00:00Z`) / 1000}&events=splits`;
      return parseYahooShareRatios(await (await request(ratioUrl)).json());
    } catch (error) { console.warn("[ShareDistributions] Ratios unavailable", instrument.isin, error instanceof Error ? error.message : error); }
    return null;
  })();
  const events = new Map<string, ShareDistributionEvent>();
  let complete = true, pagesRead = 0;
  try {
    for (let page = 1; page <= 20; page++) {
      const result = parseEuronextShareNotices(await (await request(`${noticeUrl}?pageSize=50&alias=1&pageNum=${page}`)).text());
      if (!result.valid) { complete = false; break; }
      pagesRead++;
      for (const notice of result.notices.filter(item => item.exDate >= from && item.exDate <= `${year + 1}-12-31`)) {
        const detailUrl = `${base}/ajax/getNoticePublicDetail/${notice.noticeId}`;
        const detail = await (await request(detailUrl)).text();
        if (!noticeMatchesInstrument(detail, instrument)) { complete = false; continue; }
        const id = `${instrument.isin}:${instrument.market}:${notice.exDate}`;
        events.set(id, { id, isin: instrument.isin, market: instrument.market, exDate: notice.exDate,
          allocationDate: null, ratio: null, sources: [`${base}/en/product/equities/${instrument.isin}-${instrument.market}`, detailUrl] });
      }
      if (page >= result.lastPage) break;
      if (page === 20) complete = false;
    }
  } catch (error) { complete = false; console.warn("[ShareDistributions] Notices unavailable", instrument.isin, error instanceof Error ? error.message : error); }
  const ratios = await ratioTask;
  for (const event of events.values()) {
    event.ratio = ratios?.get(event.exDate) ?? null;
    if (event.ratio) event.sources.push(ratioUrl);
  }
  const available = pagesRead > 0;
  const allRatios = [...events.values()].every(event => event.ratio !== null);
  return { instrument, events: [...events.values()], coverage: {
    status: complete && allRatios ? "complete" : available ? "partial" : "unavailable",
    fromDate: complete ? from : null, throughDate: available ? asOf : null,
    updatedAt: available ? new Date().toISOString() : null, announcementsAvailable: complete,
  }, ...(!available ? { reason: "source_unavailable" as const } : {}) };
}
