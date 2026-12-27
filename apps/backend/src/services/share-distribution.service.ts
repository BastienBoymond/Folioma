import { z } from "zod";
import type { MarketStorage, ShareDistributionHolding, ShareDistributionQuote, StockQuote } from "@folioma/shared-types";
import { fetchReceivedSecurityQuote, fetchSecurityDistributionSources, securityDistributionInstrument, type SecuritySourceData, type SecuritySourceOptions } from "./security-distribution-sources.js";
import { marketStorage, quotesService } from "./market-data.service.js";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);
const security = z.object({ isin: z.string().nullable(), market: z.string(), name: z.string(), symbol: z.string() });
const storedSchema = z.object({
  version: z.literal(2), attemptedAt: z.number().finite(),
  data: z.object({
    instrument: z.object({ isin: z.string(), market: z.string(), source: z.enum(["euronext", "gold", "nvidia", "sony"]), suffix: z.string().optional() }).nullable(),
    events: z.array(z.object({ id: z.string(), type: z.enum(["bonus", "spin_off"]), heldSecurity: security, receivedSecurity: security,
      exDate: date.nullable(), allocationDate: date.nullable(), revision: z.number().int().nonnegative().optional(),
      ratio: z.object({ newShares: z.number().finite().positive(), existingShares: z.number().finite().positive() }).nullable(), sources: z.array(z.string().url()) })),
    cancellations: z.array(z.object({ id: z.string(), revision: z.number().int().nonnegative() })),
    coverage: z.object({ status: z.enum(["complete", "partial", "unavailable"]), applicability: z.enum(["applicable", "not_applicable"]),
      fromDate: date.nullable(), throughDate: date.nullable(), updatedAt: z.string().nullable(), announcementsAvailable: z.boolean().optional(),
      reason: z.enum(["unsupported_market", "source_unavailable", "unclassified_event"]).optional(), sources: z.array(z.string().url()).optional() }),
  }),
});

/** Retain facts on failures, but never resurrect a cancellation or regress a revision. */
export function mergeSecurityFacts(fresh: SecuritySourceData, previous: SecuritySourceData | undefined): SecuritySourceData {
  if (!previous) return fresh;
  const before = new Map(previous.events.map(event => [event.id, event]));
  const events = new Map(fresh.coverage.status === "complete" ? [] : before);
  for (const event of fresh.events) {
    const old = before.get(event.id);
    if (old && (old.revision ?? 0) > (event.revision ?? 0)) events.set(event.id, old);
    else if (old?.ratio && !event.ratio && (old.revision ?? 0) === (event.revision ?? 0)
      && old.receivedSecurity.symbol === event.receivedSecurity.symbol) events.set(event.id, { ...event, ratio: old.ratio, sources: [...new Set([...old.sources, ...event.sources])] });
    else events.set(event.id, event);
  }
  const cancellations = new Map<string, number>();
  for (const item of [...previous.cancellations, ...fresh.cancellations]) cancellations.set(item.id, Math.max(item.revision, cancellations.get(item.id) ?? -1));
  for (const [id, revision] of cancellations) {
    const event = events.get(id);
    if (!event || (event.revision ?? 0) <= revision) events.delete(id);
    else cancellations.delete(id);
  }
  const retained = [...events.values()].some(event => before.get(event.id) === event);
  return { ...fresh, events: [...events.values()], cancellations: [...cancellations].map(([id, revision]) => ({ id, revision })),
    coverage: fresh.coverage.status !== "complete" && retained ? { ...fresh.coverage, status: "partial",
      fromDate: previous.coverage.fromDate, throughDate: previous.coverage.throughDate, updatedAt: previous.coverage.updatedAt } : fresh.coverage };
}

export function createShareDistributionService(options: SecuritySourceOptions & {
  storage: MarketStorage; getQuote: (code: string) => Promise<StockQuote | null>; now?: () => number;
}) {
  const now = options.now ?? Date.now;
  const pending = new Map<string, Promise<SecuritySourceData>>();
  const quotes = new Map<string, { value: ShareDistributionQuote | null; at: number }>();
  const pendingQuotes = new Map<string, Promise<ShareDistributionQuote | null>>();
  async function recipientQuote(symbol: string): Promise<ShareDistributionQuote | null> {
    const cached = quotes.get(symbol);
    if (cached && now() - cached.at < (cached.value ? 300_000 : 60_000)) return cached.value;
    let task = pendingQuotes.get(symbol);
    if (!task) {
      task = fetchReceivedSecurityQuote(symbol, now(), options.fetch).then(value => { quotes.set(symbol, { value, at: now() }); return value; });
      pendingQuotes.set(symbol, task);
    }
    try { return await task; } finally { if (pendingQuotes.get(symbol) === task) pendingQuotes.delete(symbol); }
  }
  async function load(code: string, quote: StockQuote | null, force: boolean): Promise<SecuritySourceData> {
    const key = `security-distributions:v2:${code}`;
    const parsed = storedSchema.safeParse(await options.storage.get(key).catch(() => undefined));
    let cached = parsed.success ? parsed.data : null;
    const resolved = securityDistributionInstrument(quote);
    if (cached?.data.instrument && quote && (!resolved || cached.data.instrument.isin !== resolved.isin
      || cached.data.instrument.market !== resolved.market || cached.data.instrument.source !== resolved.source)) cached = null;
    const instrument = resolved ?? (quote === null ? cached?.data.instrument : null) ?? null;
    const ttl = cached?.data.coverage.status === "complete" ? 86_400_000 : 900_000;
    if (!force && cached && now() - cached.attemptedAt < ttl) return cached.data;
    const asOf = new Date(now()).toISOString().slice(0, 10);
    const fresh: SecuritySourceData = instrument
      ? await fetchSecurityDistributionSources(instrument, asOf, options)
      : { instrument: null, events: [], cancellations: [], coverage: { applicability: "applicable", status: "unavailable",
        fromDate: null, throughDate: null, updatedAt: null, announcementsAvailable: false,
        reason: quote ? "unsupported_market" : "source_unavailable" } };
    const data = mergeSecurityFacts(fresh, cached?.data);
    await options.storage.set(key, { version: 2, attemptedAt: now(), data }).catch(error => console.warn("[SecurityDistributions] Cache write failed", code, error));
    return data;
  }
  async function getHolding(stock: { code: string; name?: string; shares: number }, force = false): Promise<ShareDistributionHolding> {
    const quote = await options.getQuote(stock.code).catch(() => null);
    let task = pending.get(stock.code);
    if (!task) { task = load(stock.code, quote, force); pending.set(stock.code, task); }
    let data: SecuritySourceData;
    try { data = await task; } finally { if (pending.get(stock.code) === task) pending.delete(stock.code); }
    const recipientQuotes = Object.fromEntries(await Promise.all([...new Set(data.events.filter(event => event.type === "spin_off").map(event => event.receivedSecurity.symbol))]
      .map(async symbol => [symbol, await recipientQuote(symbol)] as const)));
    const quoteDate = quote?.quotedAt ?? quote?.sessionDate ?? quote?.fetchedAt;
    const name = stock.name ?? quote?.name ?? stock.code;
    const securityEvents = data.events.map(event => event.type === "bonus" ? { ...event,
      heldSecurity: { ...event.heldSecurity, symbol: stock.code, name }, receivedSecurity: { ...event.receivedSecurity, symbol: stock.code, name } } : event);
    return { code: stock.code, name, shares: stock.shares, securityEvents, securityCoverage: data.coverage, recipientQuotes,
      events: securityEvents.filter(event => event.type === "bonus" && event.exDate !== null).map(event => ({
        id: event.id, isin: event.heldSecurity.isin!, market: event.heldSecurity.market, exDate: event.exDate!,
        allocationDate: event.allocationDate, ratio: event.ratio, sources: event.sources,
      })),
      // Legacy clients cannot represent spin-offs or non-applicability; keep their totals partial.
      coverage: { ...data.coverage, status: data.coverage.applicability === "not_applicable" || securityEvents.some(event => event.type === "spin_off") ? "partial" : data.coverage.status,
        reason: data.coverage.reason === "unclassified_event" ? undefined : data.coverage.reason },
      quote: quote && quote.currency && quoteDate && Number.isFinite(Date.parse(quoteDate)) && quote.today.current > 0
        ? { price: quote.today.current, currency: quote.currency, asOf: quoteDate,
          status: quote.status === "stale" || now() - Date.parse(quoteDate) > 7 * 86_400_000 ? "stale" : "fresh" } : null };
  }
  return { getHolding };
}

export const shareDistributionService = createShareDistributionService({ storage: marketStorage, getQuote: code => quotesService.getQuote({ code, assetType: "stock" }) });
