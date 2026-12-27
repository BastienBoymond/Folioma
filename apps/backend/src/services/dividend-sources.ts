import { z } from "zod";
import type { Dividend, DividendHistoryCoverage } from "@folioma/shared-types";

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const headers = { "User-Agent": USER_AGENT, "Accept-Language": "fr-FR,fr;q=0.9" };
const request = (url: string, init: RequestInit = {}) => fetch(url, { ...init, headers, signal: AbortSignal.timeout(12_000) });

export interface DividendSourceData {
  history: Dividend[];
  coverage: DividendHistoryCoverage;
}

const yahooSchema = z.object({ chart: z.object({ result: z.array(z.object({
  meta: z.object({ currency: z.string() }),
  events: z.object({ dividends: z.record(z.object({ date: z.number().finite(), amount: z.number().finite().nonnegative() })).optional() }).optional(),
})).nullable() }) });

export function parseYahooDividends(raw: unknown, code: string): Dividend[] | null {
  const parsed = yahooSchema.safeParse(raw);
  const result = parsed.success ? parsed.data.chart.result?.[0] : undefined;
  // Minor-unit quote currencies do not establish the dividend's currency/unit.
  if (!result || !/^[A-Z]{3}$/.test(result.meta.currency) || ["GBX", "ZAC", "ILA"].includes(result.meta.currency)) return null;
  return Object.values(result.events?.dividends ?? {}).map(event => {
    const exDate = new Date(event.date * 1000).toISOString().slice(0, 10);
    return { code, fiscalYear: Number(exDate.slice(0, 4)), exDate, payDate: null,
      amount: event.amount, currency: result.meta.currency };
  }).sort((a, b) => a.exDate.localeCompare(b.exDate));
}

interface CalendarEvent { code: string; date: string; amount: number; currency: string }
const MONTHS: Record<string, string> = {
  janv: "01", janvier: "01", fevr: "02", fevrier: "02", mars: "03", avr: "04", avril: "04", mai: "05", juin: "06",
  juil: "07", juillet: "07", aout: "08", sept: "09", septembre: "09", oct: "10", octobre: "10", nov: "11", novembre: "11", dec: "12", decembre: "12",
};
const clean = (value: string) => value.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/&euro;|&#8364;/g, "€").replace(/\s+/g, " ").trim();
const currencyIn = (value: string) => value.match(/\b(EUR|USD|GBP|CHF|JPY|CAD|AUD|HKD|SGD|SEK|NOK|DKK)\b/)?.[1]
  ?? (value.includes("€") ? "EUR" : null);

export function parseBoursoDividendCalendar(html: string, yearMonth: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const tables = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(match => match[1]);
  for (const table of tables.length ? tables : [html]) {
    const headings = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(match => clean(match[1]));
    // Boursorama specifies the currency once in "Montant (€)", not in each cell.
    const headerCurrency = /montant/i.test(headings[3] ?? "") ? currencyIn(headings[3]) : null;
    for (const row of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(match => match[1]);
      if (cells.length < 4 || !/détachement|detachement|ex.?div/i.test(clean(cells[2]))) continue;
      const code = cells[1].match(/href="\/cours\/([^/"]+)\/?"/)?.[1];
      const date = clean(cells[0]).match(/(\d{1,2})\s+([a-zéûà]+)/i);
      const monthName = date?.[2].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (!code || !date || !monthName || !MONTHS[monthName]) continue;
      const exDate = `${yearMonth.slice(0, 4)}-${MONTHS[monthName]}-${date[1].padStart(2, "0")}`;
      if (!exDate.startsWith(yearMonth)) continue;
      const parsed = new Date(`${exDate}T00:00:00Z`);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== exDate) continue;
      const amountText = clean(cells[3]);
      const currency = currencyIn(amountText) ?? (/[$£¥a-z]/i.test(amountText) ? null : headerCurrency);
      const amount = Number.parseFloat(amountText.replace(/\s/g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
      if (!currency || !Number.isFinite(amount) || amount <= 0) continue;
      events.push({ code, date: exDate, amount, currency });
    }
  }
  return events;
}

interface CalendarResult { events: CalendarEvent[]; available: boolean }
let calendarCache: (CalendarResult & { expiresAt: number }) | null = null;
let calendarPending: Promise<CalendarResult> | null = null;
async function getCalendar(): Promise<CalendarResult> {
  if (calendarCache && Date.now() < calendarCache.expiresAt) return calendarCache;
  if (calendarPending) return calendarPending;
  calendarPending = (async () => {
    const today = new Date();
    const events: CalendarEvent[] = [];
    let successful = 0;
    // Announcements cover the same horizon as the dashboard, through next December.
    const months = 24 - today.getUTCMonth();
    for (let i = 0; i < months; i += 4) {
      const before = successful;
      await Promise.allSettled(Array.from({ length: Math.min(4, months - i) }, async (_, offset) => {
        const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + i + offset, 1)).toISOString().slice(0, 7);
        const res = await request(`https://www.boursorama.com/bourse/actualites/calendriers/dividendes?FiltersDividendsCalendar%5Bmonth%5D=${month}&FiltersDividendsCalendar%5Bfilter%5D=`);
        if (res.ok) { events.push(...parseBoursoDividendCalendar(await res.text(), month)); successful++; }
      }));
      if (successful === before) break;
    }
    calendarCache = { events, available: successful === months, expiresAt: Date.now() + (successful === months ? 3_600_000 : 60_000) };
    return calendarCache;
  })();
  try { return await calendarPending; } finally { calendarPending = null; }
}

export async function fetchDividendSources(code: string, asOf: string): Promise<DividendSourceData> {
  let history: Dividend[] | null = null;
  try {
    let ticker: string | null = /^[A-Z0-9=-]+\.[A-Z]{1,3}$/.test(code) ? code : null;
    if (!ticker) {
      const search = await request(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(code)}&quotesCount=1&newsCount=0`);
      const searchSchema = z.object({ quotes: z.array(z.object({ symbol: z.string() })) });
      const found = search.ok ? searchSchema.safeParse(await search.json()) : null;
      ticker = found?.success ? found.data.quotes[0]?.symbol ?? null : null;
    }
    if (ticker) {
      const res = await request(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=3mo&range=5y&events=div`);
      if (res.ok) history = parseYahooDividends(await res.json(), code);
    }
  } catch (error) { console.warn(`[Dividends] History unavailable for ${code}:`, error instanceof Error ? error.message : error); }

  const published = history ?? [];
  const knownDates = new Set(published.map(d => d.exDate));
  let announcementsAvailable = false;
  try {
    let boursoCode: string | undefined = /^[0-9]r|^MP-/i.test(code) ? code : undefined;
    if (!boursoCode) {
      const res = await request(`https://www.boursorama.com/cours/${encodeURIComponent(code)}/`, { method: "HEAD", redirect: "follow" });
      if (res.ok) boursoCode = res.url.match(/\/cours\/([^/]+)\/?$/)?.[1];
    }
    if (boursoCode) {
      const calendar = await getCalendar();
      announcementsAvailable = calendar.available;
      for (const event of calendar.events) {
        if (event.code !== boursoCode || event.date < asOf || knownDates.has(event.date)) continue;
        published.push({ code, fiscalYear: Number(event.date.slice(0, 4)), exDate: event.date,
          payDate: null, amount: event.amount, currency: event.currency });
        knownDates.add(event.date);
      }
    }
  } catch (error) { console.warn(`[Dividends] Announcements unavailable for ${code}:`, error instanceof Error ? error.message : error); }
  return { history: [...new Map(published.map(div => [div.exDate, div])).values()], coverage: {
    status: history !== null ? "complete" : published.length ? "partial" : "unavailable",
    fromDate: history !== null ? `${Number(asOf.slice(0, 4)) - 4}-01-01` : null,
    throughDate: history !== null ? asOf : null, updatedAt: new Date().toISOString(),
    announcementsAvailable,
  } };
}
