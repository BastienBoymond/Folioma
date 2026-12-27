import { eq, sql } from "drizzle-orm";
import type { Dividend, DividendInfo, DividendCalendarEntry, DividendHoldingHistory, ShareDistributionHolding } from "@folioma/shared-types";
import { buildDividendDashboard, buildShareDistributions, buildSecurityDistributions, convertDividendAmount, dividendForecastPattern } from "@folioma/core";
import { db } from "../db/index.js";
import { dividends, dividendCacheMeta, portfolioStocks } from "../db/schema.js";
import { fetchDividendSources, type DividendSourceData } from "./dividend-sources.js";
import { getExchangeRates } from "./exchange-rates.service.js";
import { shareDistributionService } from "./share-distribution.service.js";

const DATA_VERSION = 2;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const RETRY_TTL_MS = 15 * 60 * 1000;
const pending = new Map<string, Promise<DividendSourceData>>();

async function loadDividendData(code: string, forceRefresh: boolean): Promise<DividendSourceData> {
  const meta = await db.query.dividendCacheMeta.findFirst({ where: eq(dividendCacheMeta.code, code) });
  const trusted = meta?.dataVersion === DATA_VERSION && meta.coverage !== null;
  const cached = trusted ? await db.query.dividends.findMany({ where: eq(dividends.code, code) }) : [];
  const history: Dividend[] = cached.map(row => ({ code, fiscalYear: row.fiscalYear, exDate: row.exDate,
    payDate: row.payDate, amount: row.amount, currency: row.currency }));
  const ttl = meta?.coverage?.status === "complete" && meta.coverage.announcementsAvailable !== false ? CACHE_TTL_MS : RETRY_TTL_MS;
  if (!forceRefresh && trusted && Date.now() - meta.lastScrapedAt.getTime() < ttl) {
    return { history, coverage: meta.coverage! };
  }
  const asOf = new Date().toISOString().slice(0, 10);
  const fresh = await fetchDividendSources(code, asOf);
  let result = fresh;
  if (fresh.coverage.status !== "complete" && trusted && history.length > 0) {
    const merged = new Map(history.map(div => [div.exDate, div]));
    fresh.history.forEach(div => merged.set(div.exDate, div));
    result = { history: [...merged.values()], coverage: { ...meta.coverage!, status: "partial",
      announcementsAvailable: fresh.coverage.announcementsAvailable } };
  } else if (fresh.coverage.announcementsAvailable === false && trusted) {
    // A calendar outage must not demote a previously verified announcement to a forecast.
    const merged = new Map(history.filter(div => div.exDate >= asOf).map(div => [div.exDate, div]));
    fresh.history.forEach(div => merged.set(div.exDate, div));
    result = { ...fresh, history: [...merged.values()] };
  }
  // This host has no sequence permissions. Serialize manual ID allocation and
  // replace each dataset atomically, including the metadata that validates it.
  await db.transaction(async tx => {
    await tx.execute(sql`LOCK TABLE dividends, dividend_cache_meta IN SHARE ROW EXCLUSIVE MODE`);
    await tx.delete(dividends).where(eq(dividends.code, code));
    if (result.history.length > 0) {
      const [max] = await tx.select({ id: sql<number>`coalesce(max(${dividends.id}), 0)` }).from(dividends);
      await tx.insert(dividends).values(result.history.map((div, i) => ({ ...div, id: Number(max.id) + i + 1 })));
    }
    const [max] = await tx.select({ id: sql<number>`coalesce(max(${dividendCacheMeta.id}), 0)` }).from(dividendCacheMeta);
    const values = { code, lastScrapedAt: new Date(), hasData: result.history.length > 0,
      dataVersion: DATA_VERSION, coverage: result.coverage };
    await tx.insert(dividendCacheMeta).values({ id: Number(max.id) + 1, ...values })
      .onConflictDoUpdate({ target: dividendCacheMeta.code, set: values });
  });
  return result;
}

export async function getDividendData(code: string, forceRefresh = false): Promise<DividendSourceData> {
  let task = pending.get(code);
  if (!task) {
    task = loadDividendData(code, forceRefresh);
    pending.set(code, task);
  }
  try { return await task; } finally { if (pending.get(code) === task) pending.delete(code); }
}

export async function getDividendsForCode(code: string, forceRefresh = false): Promise<Dividend[]> {
  return (await getDividendData(code, forceRefresh)).history.sort((a, b) => b.exDate.localeCompare(a.exDate));
}

export interface DividendPortfolioStock { code: string; shares: number; assetType: string | null; name?: string }

export async function getPortfolioDividendDashboard(stocks: DividendPortfolioStock[], includeShares = true) {
  const holdings: DividendHoldingHistory[] = [];
  const shareHoldings: ShareDistributionHolding[] = [];
  const byCode = new Map<string, DividendPortfolioStock>();
  for (const stock of stocks) {
    if (stock.assetType === "crypto" || stock.shares <= 0) continue;
    const existing = byCode.get(stock.code);
    if (existing) existing.shares += stock.shares;
    else byCode.set(stock.code, { ...stock });
  }
  const uniqueStocks = [...byCode.values()];
  for (let i = 0; i < uniqueStocks.length; i += 3) {
    holdings.push(...await Promise.all(uniqueStocks.slice(i, i + 3).map(async stock => {
      const [data, shares] = await Promise.all([getDividendData(stock.code), includeShares ? shareDistributionService.getHolding(stock) : null]);
      if (shares) shareHoldings.push(shares);
      return { code: stock.code, name: stock.name ?? stock.code, shares: stock.shares, ...data };
    })));
  }
  const asOf = new Date().toISOString().slice(0, 10);
  return { ...buildDividendDashboard(holdings, asOf), ...(includeShares ? {
    ...buildShareDistributions(shareHoldings, asOf), ...buildSecurityDistributions(shareHoldings, asOf),
  } : {}) };
}

async function legacyRates(history: Array<{ currency: string }>): Promise<Record<string, number>> {
  return history.some(div => div.currency !== "EUR") ? (await getExchangeRates()).rates : { EUR: 1 };
}
function inEuro(amount: number, currency: string, rates: Record<string, number>): number {
  const result = convertDividendAmount(amount, currency, "EUR", rates);
  if (result === null) throw new Error(`Taux de change indisponible : ${currency}`);
  return result;
}

export function detectFrequency(history: Dividend[]): DividendInfo["frequency"] {
  const pattern = dividendForecastPattern(history, new Date().toISOString().slice(0, 10));
  return pattern.length === 4 ? "quarterly" : pattern.length === 2 ? "semi-annual" : pattern.length === 1 ? "annual" : "unknown";
}
export function calcAnnualYield(lastAmount: number, frequency: DividendInfo["frequency"], currentPrice: number): number | null {
  if (currentPrice <= 0 || lastAmount <= 0 || frequency === "unknown") return null;
  return lastAmount * (frequency === "quarterly" ? 4 : frequency === "semi-annual" ? 2 : 1) / currentPrice * 100;
}

export async function getDividendInfo(code: string, name: string, currentPrice: number, priceCurrency?: string): Promise<DividendInfo> {
  const data = await getDividendData(code);
  const now = new Date().toISOString().slice(0, 10);
  const native = [...data.history].sort((a, b) => b.exDate.localeCompare(a.exDate));
  const rates = await legacyRates([...native, ...(priceCurrency ? [{ currency: priceCurrency }] : [])]);
  // Legacy consumers format these values as EUR; preserve that contract explicitly.
  const history = native.map(div => ({ ...div, amount: inEuro(div.amount, div.currency, rates), currency: "EUR" }));
  const pattern = dividendForecastPattern(native, now);
  const frequency = detectFrequency(native);
  // Price and dividend sources can use different listings/currencies for one ISIN.
  // Older callers may omit the price currency; do not invent a yield in that case.
  const euroPrice = priceCurrency ? convertDividendAmount(currentPrice, priceCurrency, "EUR", rates) : null;
  const annualYield = euroPrice !== null && euroPrice > 0 && pattern.length > 0
    ? pattern.reduce((sum, div) => sum + inEuro(div.amount, div.currency, rates), 0) / euroPrice * 100 : null;
  const dashboard = buildDividendDashboard([{ code, name, shares: 1, ...data }], now);
  const next = dashboard.entries.find(entry => entry.exDate > now);
  return { code, name, history, annualYield, frequency,
    lastAmount: history.find(div => div.exDate <= now)?.amount ?? null,
    nextExDate: next?.exDate ?? null, nextPayDate: next?.payDate ?? null };
}

export async function buildDividendCalendar(stocks: DividendPortfolioStock[]): Promise<{ entries: DividendCalendarEntry[]; totalAnnualIncome: number }> {
  const dashboard = await getPortfolioDividendDashboard(stocks, false);
  const rates = await legacyRates(dashboard.entries);
  const entries = dashboard.entries.filter(entry => entry.exDate >= dashboard.asOf).map(entry => ({
    code: entry.code, name: entry.name, exDate: entry.exDate, payDate: entry.payDate,
    shares: entry.shares, amountPerShare: inEuro(entry.amountPerShare, entry.currency, rates),
    totalAmount: inEuro(entry.totalAmount, entry.currency, rates), isPredicted: entry.status === "forecast",
  }));
  const totalAnnualIncome = dashboard.entries.filter(entry => Number(entry.exDate.slice(0, 4)) === dashboard.currentYear)
    .reduce((sum, entry) => sum + inEuro(entry.totalAmount, entry.currency, rates), 0);
  return { entries, totalAnnualIncome };
}

export async function refreshAllDividends(): Promise<void> {
  const counts = { complete: 0, partial: 0, unavailable: 0, failed: 0 };
  let announcementsUnavailable = 0;
  const shares = { complete: 0, partial: 0, unavailable: 0, failed: 0 };
  const allStocks = await db.selectDistinct({ code: portfolioStocks.code, assetType: portfolioStocks.assetType }).from(portfolioStocks);
  for (const stock of allStocks) {
    if (stock.assetType === "crypto") continue;
    const [cash, distribution] = await Promise.allSettled([
      getDividendData(stock.code, true), shareDistributionService.getHolding({ ...stock, shares: 1 }, true),
    ]);
    if (cash.status === "fulfilled") {
      counts[cash.value.coverage.status]++;
      if (cash.value.coverage.announcementsAvailable === false) announcementsUnavailable++;
    } else { counts.failed++; console.error(`[Dividends] Refresh failed for ${stock.code}:`, cash.reason); }
    if (distribution.status === "fulfilled") shares[(distribution.value.securityCoverage ?? distribution.value.coverage).status]++;
    else { shares.failed++; console.error(`[ShareDistributions] Refresh failed for ${stock.code}:`, distribution.reason); }
  }
  console.log(`[Dividends] Refresh finished: ${JSON.stringify({ ...counts, announcementsUnavailable, shares })}`);
}
