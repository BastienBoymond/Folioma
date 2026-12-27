import type { FundComposition, StockQuote, UserStock } from "@folioma/shared-types";

export const exposureHoldings: UserStock[] = [
  { id: "world", code: "FR001400U5Q4", shares: 10, costBasis: 90, assetType: "stock" },
  { id: "sp500", code: "FR0011871128", shares: 5, costBasis: 90, assetType: "stock" },
  { id: "apple", code: "US0378331005", shares: 1, costBasis: 90, assetType: "stock" },
];
export function exposureQuote(stock: UserStock): StockQuote {
  return {
    name: stock.id === "world" ? "ETF Monde" : stock.id === "sp500" ? "ETF S&P 500" : "Apple", symbol: stock.code, currency: "EUR", status: "fresh", fetchedAt: "2026-09-18T12:00:00Z",
    today: { current: 100, open: 99, high: 101, low: 98, volume: 1 }, previousClose: 99, change: { value: 1, percent: 1 }, ticks: [],
    info: { symbol: stock.code, isin: stock.code, exchange: "Euronext Paris", eligibility: [], provider: "", issuer: "", sector: "", index: "", type: stock.id === "apple" ? "stock" : "ETF" },
  };
}
export const exposureCompositions: FundComposition[] = [
  { isin: exposureHoldings[0].code, status: "available", asOf: "2026-08-31", fetchedAt: "2026-09-18T12:00:00Z", source: { name: "Amundi · principales entreprises de l’indice MSCI WORLD", basis: "index", cadence: "monthly", url: "https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR001400U5Q4/FRA/FRA/RETAIL/ETF" }, otherWeight: 0,
    holdings: [{ companyId: "issuer:apple", name: "Apple", weight: .05, identity: "verified" }, { companyId: "issuer:meta", name: "Meta Platforms", weight: .02, identity: "verified" }] },
  { isin: exposureHoldings[1].code, status: "stale", asOf: "2026-06-30", fetchedAt: "2026-09-18T12:00:00Z", source: { name: "Amundi · principales entreprises de l’indice S&P 500", basis: "index", cadence: "monthly", url: "https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR0011871128/FRA/FRA/RETAIL/ETF" }, otherWeight: 0,
    holdings: [{ companyId: "issuer:apple", name: "Apple", weight: .08, identity: "verified" }] },
];

export const amundiText = `ACTIONS ■
Fonds de test
REPORTING
31/08/2026
Code ISIN : FR001400U5Q4
Indice de référence
100% MSCI WORLD
Principales lignes de l'indice (source : Amundi)
 % d'actifs (indice)
APPLE INC5,10%
ALPHABET INC CL A2,19%
ALPHABET INC CL C1,72%
Total9,01%
Informations fournies uniquement à titre illustratif`;
export const isharesCsv = `\uFEFFFund Holdings as of,"17/Sept/2026"
 
Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value,Shares,Price,Location,Exchange,Market Currency
AAPL,APPLE,Technology,Equity,"1’234.00",5.44,1234,10,123.4,United States,NASDAQ,USD
GOOGL,ALPHABET CLASS A,Communication,Equity,500,2.24,500,1,500,United States,NASDAQ,USD
GOOG,ALPHABET CLASS C,Communication,Equity,400,1.76,400,1,400,United States,NASDAQ,USD
AAA,"Example, Limited",Other,Equity,200,1.00,200,1,200,Japan,Tokyo Stock Exchange,JPY
USD,USD CASH,Cash,Cash,20,0.10,20,20,1,United States,-,USD
FUT,INDEX FUTURE,Other,Futures,0,0.00,10000,1,1,United States,CME,USD
 
`;

// Detailed reference fixtures exercise pagination and preserve the actual ETF as the investment.
export const estimatedExposureCompositions: FundComposition[] = exposureCompositions.map((fund, index) => ({
  ...fund, status: "available", asOf: "2026-09-17", otherWeight: .002,
  source: { name: "iShares · composition du fonds", basis: "fund", cadence: "daily", url: `https://www.ishares.com/reference-${index}`, detailsUrl: `https://www.ishares.com/reference-${index}?tab=all&fileType=json&asOfDate=20260917` },
  estimate: index === 0
    ? { referenceIsin: "IE00B4L5Y983", referenceName: "iShares Core MSCI World", benchmark: "MSCI WORLD" }
    : { referenceIsin: "IE00B5BMR087", referenceName: "iShares Core S&P 500", benchmark: "S&P 500" },
  holdings: [
    { companyId: "issuer:apple", name: "Apple", weight: index === 0 ? .06 : .08, identity: "verified" },
    { companyId: "issuer:meta", name: "Meta Platforms", weight: .03, identity: "verified" },
    ...Array.from({ length: 23 }, (_, row) => ({ companyId: `example:${row}`, name: `Entreprise ${String(row + 1).padStart(2, "0")}`, weight: (index === 0 ? .908 : .888) / 23, identity: "unresolved" as const })),
  ],
}));
