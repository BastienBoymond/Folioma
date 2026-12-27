import { z } from "zod";
import type { DistributionSecurity, SecurityDistributionCoverage, SecurityDistributionEvent, ShareDistributionQuote, StockQuote } from "@folioma/shared-types";
import { distributionInstrument, fetchShareDistributionSources, noticeMatchesInstrument, parseEuronextShareNotices } from "./share-distribution-sources.js";

export const GOLD_ISIN = "IE00B4ND3602";
export const NVIDIA_ISIN = "US67066G1040";
export const SONY_ISIN = "US8356993076";
const GOLD_SOURCE = "https://www.ishares.com/uk/professionals/en/products/258441/ishares-physical-gold-etc-fund";
const NVIDIA_SPLIT_SOURCE = "https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-first-quarter-fiscal-2025";
const CITI_SOURCE = "https://depositaryreceipts.citi.com/adr/guides/pgm_dispaDivd.aspx?cusip=835699307&pageId=16&subpageID=113";
const CITI_PROFILE = "https://depositaryreceipts.citi.com/adr/guides/pgm_d.aspx?cusip=835699307&pageId=16&subpageID=104&typeDisplay=A";
const JPM_BASE = "https://adr.api.wsod.com/jpmadr-public/v1";
const TRANSITION = "2025-04-01";
const SONY: DistributionSecurity = { isin: SONY_ISIN, market: "XNYS", symbol: "SONY", name: "Sony Group Corporation" };
const SFGYY: DistributionSecurity = { isin: null, market: "OTC", symbol: "SFGYY", name: "Sony Financial Group Inc." };

export interface SecuritySourceInstrument { isin: string; market: string; source: "euronext" | "gold" | "nvidia" | "sony"; suffix?: string }
export interface SecuritySourceData {
  instrument: SecuritySourceInstrument | null;
  events: SecurityDistributionEvent[];
  coverage: Omit<SecurityDistributionCoverage, "code" | "name" | "forecastSupported">;
  cancellations: Array<{ id: string; revision: number }>;
}
export interface SecuritySourceOptions {
  fetch?: typeof fetch;
  readPdf?: (buffer: Buffer) => Promise<string>;
}

export function securityDistributionInstrument(quote: StockQuote | null): SecuritySourceInstrument | null {
  const isin = quote?.info?.isin?.trim().toUpperCase();
  if (isin === GOLD_ISIN) return { isin, market: "", source: "gold" };
  if (isin === SONY_ISIN) return { isin, market: "XNYS", source: "sony" };
  const original = distributionInstrument(quote);
  if (original) return { ...original, source: "euronext" };
  if (isin === NVIDIA_ISIN) return { isin, market: "XNAS", source: "nvidia" };
  return null;
}

const clean = (value: string) => value.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const validDate = (date: string): string | null => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date ? date : null;
function usDate(text: string): string | null {
  const m = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? validDate(`${m[3]}-${m[1]}-${m[2]}`) : null;
}
const englishDatePattern = "(?:January|February|March|April|May|June|July|August|September|October|November|December)\\s+\\d{1,2},\\s*\\d{4}";
function englishDate(text: string): string | null {
  const stamp = Date.parse(text + " UTC");
  return Number.isFinite(stamp) ? validDate(new Date(stamp).toISOString().slice(0, 10)) : null;
}

function transport(options: SecuritySourceOptions) {
  const request = async (url: string) => {
    const response = await (options.fetch ?? fetch)(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-GB,en;q=0.9" }, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`Source HTTP ${response.status}`);
    return response;
  };
  return { request, pdf: async (url: string) => {
    const response = await request(url);
    if (Number(response.headers.get("content-length")) > 5_000_000) throw new Error("Oversized notice");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 5_000_000) throw new Error("Oversized notice");
    return options.readPdf ? options.readPdf(bytes) : (await (await import("pdf-parse/lib/pdf-parse.js")).default(bytes)).text;
  } };
}

/** The DR payment date and DR distribution ratio, never the ordinary-share ratio. */
export function parseSonyDistributionNotice(text: string): Pick<SecurityDistributionEvent, "exDate" | "allocationDate" | "ratio" | "heldSecurity" | "receivedSecurity" | "type"> | null {
  const value = clean(text);
  if (!/CUSIP:\s*835699307\b/.test(value) || !/Spin[ -]Off with DR Distribution/i.test(value)
    || !/SFGI CUSIP:\s*83571B100\b/.test(value) || !/Ticker:\s*SFGYY\b/i.test(value)) return null;
  const dates = value.match(new RegExp(`Payment Date\\s+(${englishDatePattern})\\s+(${englishDatePattern})`));
  const ratio = value.match(/DR Distribution Rate:\s*([\d.]+) new SFGI ADS\w* will be issued for every ([\d.]+) existing Sony ADS/i);
  const allocationDate = dates ? englishDate(dates[2]) : null;
  const newShares = Number(ratio?.[1]), existingShares = Number(ratio?.[2]);
  if (!allocationDate || !Number.isFinite(newShares) || newShares <= 0 || !Number.isFinite(existingShares) || existingShares <= 0) return null;
  return { type: "spin_off", heldSecurity: SONY, receivedSecurity: SFGYY, exDate: null, allocationDate, ratio: { newShares, existingShares } };
}

export function parseCitiSonyHistory(html: string) {
  const text = clean(html);
  if (!text.includes(SONY_ISIN) || !/Full Dividend History Report/.test(text)) throw new Error("Unverified Citi instrument/history");
  const rows: Array<{ date: string; type: string; stockPercent: number; url: string | null }> = [];
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => clean(cell[1]));
    const dates = cells.map(usDate).filter((date): date is string => date !== null);
    const typeIndex = cells.findIndex(cell => /^(Cash|Stock)$/i.test(cell));
    if (!dates.length) continue;
    if (typeIndex < 0) throw new Error("Unclassified Citi distribution");
    const href = [...row[1].matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1].replace(/&amp;/g, "&")).find(link => /viewDocument\.aspx/i.test(link) && /type=P/i.test(link));
    const url = href ? new URL(href, CITI_SOURCE) : null;
    rows.push({ date: dates[0], type: cells[typeIndex], stockPercent: Number(cells[typeIndex + 1]),
      url: url?.origin === "https://depositaryreceipts.citi.com" && url.pathname.startsWith("/adr/") ? url.href : null });
  }
  if (!rows.length) throw new Error("Empty or invalid Citi history");
  return rows;
}

const jpmSchema = z.object({ data: z.object({ items: z.array(z.object({
  workId: z.string().optional(), sequenceNo: z.number().int().nonnegative().optional(),
  eventDate: z.string(), action: z.string(), status: z.string().optional(),
  notices: z.object({ pdf: z.string().optional() }).optional(),
})), pagination: z.object({ hasMore: z.boolean(), totalItems: z.number().int().nonnegative() }) }) });

async function sonySources(instrument: SecuritySourceInstrument, asOf: string, options: SecuritySourceOptions): Promise<SecuritySourceData> {
  const { request, pdf } = transport(options);
  const from = `${Number(asOf.slice(0, 4)) - 6}-01-01`;
  let historyFrom: string | null = null, historical = false, current = false, unclassified = false, paginationFailed = false;
  const events: SecurityDistributionEvent[] = [], cancellations: SecuritySourceData["cancellations"] = [];
  const sources = [CITI_SOURCE, CITI_PROFILE, "https://www.adr.com/drprofile/835699307"];
  const results = await Promise.allSettled([
    (async () => {
      const profile = clean(await (await request(CITI_PROFILE)).text());
      if (!profile.includes(SONY_ISIN) || !/4\/1\/25:\s*JPM appointed successor depositary from Citi/.test(profile)) throw new Error("Unverified Sony depositary transition");
      const rows = parseCitiSonyHistory(await (await request(CITI_SOURCE)).text()).filter(row => row.date < TRANSITION);
      if (!rows.length) throw new Error("Missing pre-transition history");
      historyFrom = [from, rows.map(row => row.date).sort()[0]].sort().at(-1)!;
      for (const row of rows.filter(row => row.date >= from && row.type.toLowerCase() === "stock")) {
        const notice = row.url ? clean(await pdf(row.url)) : "";
        const record = notice.match(/ADR Record Date:\s*(\d{2}-[A-Za-z]{3}-\d{4})/)?.[1];
        const recordStamp = record ? Date.parse(`${record} UTC`) : NaN;
        const percent = Number(notice.match(/Stock Percent Rate:\s*([\d.]+)/)?.[1]);
        // Citi calls the 2024 split a Stock distribution; its notice establishes the type.
        if (!notice.includes(SONY_ISIN) || !/Corporate Action\s*\/\s*Stock Split/i.test(notice)
          || !Number.isFinite(row.stockPercent) || row.stockPercent <= 0 || percent !== row.stockPercent
          || !Number.isFinite(recordStamp) || new Date(recordStamp).toISOString().slice(0, 10) !== row.date) unclassified = true;
      }
      historical = true;
    })(),
    (async () => {
      const latest = new Map<string, z.infer<typeof jpmSchema>["data"]["items"][number]>();
      let read = 0;
      try { for (let page = 0; page < 20; page++) {
        const url = `${JPM_BASE}/dr/otherCorporateActions/835699307?limit=100&offset=${read}`;
        const { data } = jpmSchema.parse(await (await request(url)).json());
        for (const row of data.items) {
          if (!validDate(row.eventDate.slice(0, 10))) throw new Error("Invalid JPM event date");
          const id = row.workId ?? `${row.action}:${row.eventDate}`;
          const prior = latest.get(id);
          if (!prior || (row.sequenceNo ?? 0) > (prior.sequenceNo ?? 0)) latest.set(id, row);
        }
        read += data.items.length;
        if (!data.pagination.hasMore) {
          if (read !== data.pagination.totalItems) throw new Error("Truncated JPM history");
          current = true;
          break;
        }
        if (!data.items.length || page === 19) throw new Error("Incomplete JPM pagination");
      } } catch (error) { paginationFailed = true; console.warn("[SecurityDistributions] Incomplete JPM history:", String(error)); }
      for (const [workId, row] of latest) {
        if (row.eventDate.slice(0, 10) < TRANSITION) continue;
        const id = `jpm:835699307:${workId}`, revision = row.sequenceNo ?? 0;
        if (/cancelled|canceled|rescinded|withdrawn/i.test(row.status ?? "")) { cancellations.push({ id, revision }); continue; }
        if (/^(Successor Depositary|Stock Split|Reverse Stock Split)$/i.test(row.action)) continue;
        if (row.action !== "Spin-off" || !row.workId || !row.notices?.pdf || !/^[a-f0-9]{32}$/.test(row.notices.pdf)) { unclassified = true; continue; }
        const url = `${JPM_BASE}/cms/document?cmsId=${row.notices.pdf}&sequenceNo=${revision}`;
        const parsed = parseSonyDistributionNotice(await pdf(url));
        if (!parsed) { unclassified = true; continue; }
        events.push({ ...parsed, id, revision, sources: [sources[2], url] });
      }
    })(),
  ]);
  const failed = paginationFailed || results.some(result => result.status === "rejected");
  for (const result of results) if (result.status === "rejected") console.warn("[SecurityDistributions] Sony source unavailable:", String(result.reason));
  return { instrument, events, cancellations, coverage: {
    applicability: "applicable", status: !failed && historical && current && !unclassified ? "complete" : historical || current || events.length ? "partial" : "unavailable",
    fromDate: historical ? historyFrom : current ? TRANSITION : null,
    throughDate: current ? asOf : historical ? "2025-03-31" : null,
    updatedAt: historical || current ? `${asOf}T00:00:00Z` : null, announcementsAvailable: current && !failed && !unclassified, sources,
    ...(failed ? { reason: "source_unavailable" as const } : unclassified ? { reason: "unclassified_event" as const } : {}),
  } };
}

async function nvidiaSources(instrument: SecuritySourceInstrument, asOf: string, options: SecuritySourceOptions): Promise<SecuritySourceData> {
  const { request } = transport(options);
  const sourceInstrument = { isin: NVIDIA_ISIN, market: "BGEM", suffix: ".MI" };
  const source = await fetchShareDistributionSources(sourceInstrument, asOf, options.fetch);
  let fromDate: string | null = null, verified = true, failed = false;
  let issuer: Promise<string> | undefined;
  try {
    for (let page = 1; page <= 20; page++) {
      const html = await (await request(`https://live.euronext.com/en/ajax/getNoticePublicData/${NVIDIA_ISIN}-BGEM?pageSize=50&alias=1&pageNum=${page}`)).text();
      const parsed = parseEuronextShareNotices(html);
      if (!parsed.valid) throw new Error("Invalid NVIDIA notice list");
      for (const row of html.matchAll(/<tr\b[^>]*class="row_(\d+)[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = [...row[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => clean(cell[1]));
        const stamp = Date.parse(`${cells[2]} UTC`);
        if (!Number.isFinite(stamp)) { verified = false; continue; }
        const date = new Date(stamp).toISOString().slice(0, 10);
        if (date <= asOf && (!fromDate || date < fromDate)) fromDate = date;
        if (/CE - Change of trading group|CE - Shares - Free allocation/.test(cells[3])) continue;
        // Both GEM and TLX publish this issuer's 2024 split as "Diverse Announcement".
        if (!/CE - Diverse Announcement/.test(cells[3]) || date !== "2024-06-07") { verified = false; continue; }
        const detail = await (await request(`https://live.euronext.com/ajax/getNoticePublicDetail/${row[1]}`)).text();
        if (!noticeMatchesInstrument(detail, sourceInstrument) && !noticeMatchesInstrument(detail, { ...sourceInstrument, market: "ETLX" })) { verified = false; continue; }
        issuer ??= request(NVIDIA_SPLIT_SOURCE).then(response => response.text()).then(clean);
        const announcement = await issuer;
        if (!/NVIDIA/.test(announcement) || !/ten-for-one forward stock split/i.test(announcement) || !/June 7, 2024/.test(announcement)) verified = false;
      }
      if (page >= parsed.lastPage) break;
      if (page === 20) verified = false;
    }
  } catch (error) { failed = true; verified = false; console.warn("[SecurityDistributions] NVIDIA classification unavailable:", String(error)); }
  const security: DistributionSecurity = { isin: NVIDIA_ISIN, market: instrument.market, symbol: "NVDA", name: "NVIDIA" };
  return { instrument, cancellations: [], events: source.events.map(event => ({ ...event, type: "bonus", heldSecurity: security, receivedSecurity: security })), coverage: {
    ...source.coverage, applicability: "applicable", fromDate,
    status: verified && fromDate ? source.coverage.status : source.coverage.status === "unavailable" ? "unavailable" : "partial",
    announcementsAvailable: verified && source.coverage.announcementsAvailable,
    sources: [`https://live.euronext.com/en/product/equities/${NVIDIA_ISIN}-BGEM`, NVIDIA_SPLIT_SOURCE],
    ...(failed || source.reason ? { reason: "source_unavailable" as const } : !verified || !fromDate ? { reason: "unclassified_event" as const } : {}),
  } };
}

export async function fetchSecurityDistributionSources(instrument: SecuritySourceInstrument, asOf: string, options: SecuritySourceOptions = {}): Promise<SecuritySourceData> {
  if (instrument.source === "gold") return { instrument, events: [], cancellations: [], coverage: {
    applicability: "not_applicable", status: "complete", fromDate: null, throughDate: null,
    updatedAt: "2026-09-18T00:00:00Z", announcementsAvailable: true, sources: [GOLD_SOURCE],
  } };
  if (instrument.source === "sony") return sonySources(instrument, asOf, options);
  if (instrument.source === "nvidia") return nvidiaSources(instrument, asOf, options);
  const data = await fetchShareDistributionSources({ ...instrument, suffix: instrument.suffix! }, asOf, options.fetch);
  const security: DistributionSecurity = { isin: instrument.isin, market: instrument.market, symbol: instrument.isin, name: instrument.isin };
  return { instrument, cancellations: [], events: data.events.map(event => ({ ...event, type: "bonus", heldSecurity: security, receivedSecurity: security })),
    coverage: { ...data.coverage, applicability: "applicable", ...(data.reason ? { reason: data.reason } : {}) } };
}

export async function fetchReceivedSecurityQuote(symbol: string, now: number, fetcher: typeof fetch = fetch): Promise<ShareDistributionQuote | null> {
  // Only the exact ADR identified by the verified distribution notice is supported.
  if (symbol !== "SFGYY") return null;
  try {
    const response = await transport({ fetch: fetcher }).request(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`);
    const schema = z.object({ chart: z.object({ result: z.array(z.object({ meta: z.object({
      symbol: z.literal("SFGYY"), currency: z.literal("USD"), instrumentType: z.literal("EQUITY"),
      regularMarketPrice: z.number().finite().positive(), regularMarketTime: z.number().finite().positive(),
    }) })).min(1) }) });
    const meta = schema.parse(await response.json()).chart.result[0].meta;
    const stamp = meta.regularMarketTime * 1000;
    if (stamp > now || !Number.isFinite(new Date(stamp).getTime())) return null;
    return { price: meta.regularMarketPrice, currency: meta.currency, asOf: new Date(stamp).toISOString(), status: now - stamp > 7 * 86_400_000 ? "stale" : "fresh" };
  } catch { return null; }
}
