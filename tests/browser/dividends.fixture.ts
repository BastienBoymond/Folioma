import type { Page } from "@playwright/test";
import type { DividendDashboard, ShareDistributionEntry } from "@folioma/shared-types";
import { treemapFixture } from "./treemap.fixture";

export async function dividendsFixture(page: Page) {
  const { state, errors } = await treemapFixture(page);
  state.rates = { EUR: 1, USD: 2, GBP: 0.8 };
  const coverage = { code: "AIR", name: "AIR LIQUIDE", status: "complete" as const,
    fromDate: "2020-01-01", throughDate: "2026-09-18", updatedAt: "2026-09-18T12:00:00Z", announcementsAvailable: true, forecastSupported: true };
  const shares: ShareDistributionEntry[] = [2022, 2024, 2026].map(year => ({
    id: `FR0000120073:XPAR:${year}-06-08`, isin: "FR0000120073", market: "XPAR", code: "AIR", name: "AIR LIQUIDE",
    exDate: `${year}-06-08`, allocationDate: `${year}-06-10`, ratio: { newShares: 1, existingShares: 10 },
    sources: ["https://live.euronext.com/en/product/equities/FR0000120073-XPAR"], status: "historical",
    shares: 20, quantity: 2, wholeShares: 2, fractionalShares: 0, totalAmount: 300, currency: "EUR",
    quote: { price: 150, currency: "EUR", asOf: "2026-09-18T12:00:00Z", status: "fresh" },
  }));
  const data: DividendDashboard = { currentYear: 2026, asOf: "2026-09-18", years: [2022, 2023, 2024, 2025, 2026, 2027],
    entries: [2022, 2023, 2024, 2025, 2026, 2027].map(year => ({ code: "AIR", name: "AIR LIQUIDE", exDate: `${year}-06-08`, payDate: null,
      shares: 20, amountPerShare: 3.7, totalAmount: 74, currency: "EUR", status: year === 2027 ? "forecast" : "historical" })),
    coverage: [coverage], shareDistributions: shares, shareDistributionCoverage: [{ ...coverage }],
  };
  const fixture = { data, fail: false, requests: 0, state, errors };
  await page.route("**/api/dividends/dashboard/*", route => {
    fixture.requests++;
    return route.fulfill({ status: fixture.fail ? 503 : 200, contentType: "application/json", body: JSON.stringify(fixture.fail ? { error: "indisponible" } : fixture.data) });
  });
  return fixture;
}

export function addSecurityDistributions(data: DividendDashboard) {
  const base = data.coverage[0];
  const sony = { ...base, code: "SONY", name: "SONY GRP SP ADR" };
  const nvidia = { ...base, code: "NVDA", name: "NVIDIA" };
  const gold = { ...base, code: "GOLD", name: "GOLD/ISHARES PHY" };
  data.coverage.push(sony, nvidia, gold);
  data.securityDistributionCoverage = [
    { ...base, applicability: "applicable" },
    { ...sony, applicability: "applicable" },
    { ...nvidia, fromDate: "2024-06-07", applicability: "applicable" },
    { ...gold, fromDate: null, throughDate: null, applicability: "not_applicable" },
  ];
  data.securityDistributions = data.shareDistributions!.map(entry => {
    const security = { isin: entry.isin, market: entry.market, symbol: entry.code, name: entry.name };
    return { ...entry, type: "bonus", heldSecurity: security, receivedSecurity: security, date: entry.exDate, dateBasis: "ex_date" };
  });
  data.securityDistributions.push({
    id: "jpm:835699307:43849", revision: 13, type: "spin_off", code: sony.code, name: sony.name,
    heldSecurity: { isin: "US8356993076", symbol: "SONY", name: "Sony Group Corporation", market: "XNYS" },
    receivedSecurity: { isin: null, symbol: "SFGYY", name: "Sony Financial Group Inc.", market: "OTC" },
    exDate: null, allocationDate: "2025-10-06", date: "2025-10-06", dateBasis: "allocation_date",
    ratio: { newShares: 1, existingShares: 5 }, shares: 20, quantity: 4, wholeShares: 4, fractionalShares: 0,
    sources: ["https://www.adr.com/drprofile/835699307"], status: "historical", totalAmount: 20, currency: "USD",
    quote: { price: 5, currency: "USD", asOf: "2026-09-18T12:00:00Z", status: "fresh" },
  });
  // Older clients cannot represent these additions; updated clients use the new coverage.
  data.shareDistributionCoverage!.push(...[sony, nvidia, gold].map(item => ({ ...item, status: "unavailable" as const, reason: "unsupported_market" as const })));
}
