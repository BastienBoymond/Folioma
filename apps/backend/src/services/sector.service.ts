import { inArray, eq } from "drizzle-orm";
import { translateSector } from "@folioma/core";
import { db, nextId } from "../db/index.js";
import { stockSectors } from "../db/schema.js";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// Yahoo positively typed the instrument (EQUITY/ETF/…): sectors barely ever move.
const TYPED_TTL_MS = 90 * 24 * 60 * 60 * 1000;
// Yahoo answered but gave nothing usable — retry sooner, it may be a new listing.
const UNTYPED_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// A 60-line portfolio must not block its response on 60 sequential Yahoo calls.
// The overflow is served from cache and picked up on the next request.
const MAX_LOOKUPS_PER_CALL = 20;
const YAHOO_BATCH = 4;
const YAHOO_BATCH_DELAY_MS = 250;
const YAHOO_BACKOFF_MS = 15 * 60 * 1000;

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

interface YahooSearchQuote {
  symbol?: string;
  quoteType?: string;
  sector?: string;
  industry?: string;
}

interface YahooSearchResponse {
  quotes?: YahooSearchQuote[];
}

interface Resolved {
  sectorEn: string | null;
  quoteType: string | null;
}

const inFlight = new Map<string, Promise<Resolved | null>>();
let backoffUntil = 0;

/** `null` means Yahoo answered but the instrument has no sector (ETF, fund, bond). */
async function fetchFromYahoo(isin: string): Promise<Resolved | null> {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isin)}&quotesCount=1&newsCount=0`;

  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        backoffUntil = Date.now() + YAHOO_BACKOFF_MS;
        console.warn(`[Sectors] Yahoo HTTP ${res.status} — backing off 15min`);
      }
      return null;
    }
    const data = await res.json() as YahooSearchResponse;
    const quote = data.quotes?.[0];
    if (!quote) return { sectorEn: null, quoteType: null };
    return { sectorEn: quote.sector ?? null, quoteType: quote.quoteType ?? null };
  } catch (err) {
    console.error(`[Sectors] Yahoo fetch failed for ${isin}:`, err);
    return null;
  }
}

async function persist(isin: string, resolved: Resolved, exists: boolean): Promise<void> {
  const row = { sectorEn: resolved.sectorEn, quoteType: resolved.quoteType, resolvedAt: new Date() };
  if (exists) {
    await db.update(stockSectors).set(row).where(eq(stockSectors.isin, isin));
  } else {
    await db.insert(stockSectors).values({ id: await nextId("stock_sectors"), isin, ...row });
  }
}

function isFresh(quoteType: string | null, resolvedAt: Date): boolean {
  const ttl = quoteType ? TYPED_TTL_MS : UNTYPED_TTL_MS;
  return Date.now() - resolvedAt.getTime() < ttl;
}

/**
 * Resolve ISIN → French sector, cached in `stock_sectors`.
 * `null` means the instrument genuinely has no sector; a missing key means it
 * could not be resolved (Yahoo down, lookup budget spent) — callers fall back
 * to "Autre" either way.
 */
export async function getSectorsForIsins(isins: string[]): Promise<Record<string, string | null>> {
  const wanted = Array.from(new Set(isins.map((i) => i.toUpperCase()))).filter((i) => ISIN_RE.test(i));
  if (wanted.length === 0) return {};

  const cached = await db.select().from(stockSectors).where(inArray(stockSectors.isin, wanted));
  const byIsin = new Map(cached.map((row) => [row.isin, row]));

  const out: Record<string, string | null> = {};
  const stale: string[] = [];

  for (const isin of wanted) {
    const row = byIsin.get(isin);
    if (row && isFresh(row.quoteType, row.resolvedAt)) {
      out[isin] = translateSector(row.sectorEn);
    } else {
      stale.push(isin);
      // Serve the stale value meanwhile; a successful lookup overwrites it below.
      if (row) out[isin] = translateSector(row.sectorEn);
    }
  }

  if (stale.length === 0 || Date.now() < backoffUntil) return out;

  const toLookup = stale.slice(0, MAX_LOOKUPS_PER_CALL);
  if (stale.length > toLookup.length) {
    console.log(`[Sectors] ${stale.length - toLookup.length} ISIN(s) deferred to the next call`);
  }

  for (let i = 0; i < toLookup.length; i += YAHOO_BATCH) {
    if (Date.now() < backoffUntil) break;

    await Promise.allSettled(toLookup.slice(i, i + YAHOO_BATCH).map(async (isin) => {
      let pending = inFlight.get(isin);
      if (!pending) {
        pending = fetchFromYahoo(isin);
        inFlight.set(isin, pending);
        pending.finally(() => inFlight.delete(isin));
      }

      const resolved = await pending;
      // Never persist on failure: an outage must not poison the cache.
      if (!resolved) return;

      out[isin] = translateSector(resolved.sectorEn);
      await persist(isin, resolved, byIsin.has(isin));
    }));

    if (i + YAHOO_BATCH < toLookup.length) {
      await new Promise((r) => setTimeout(r, YAHOO_BATCH_DELAY_MS));
    }
  }

  return out;
}
