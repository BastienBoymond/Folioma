// Explicit cross-source aliases. A ticker alone is never an issuer identifier.
// ISINs identify the share classes; Alphabet's two classes share one issuer key.
const COMPANIES = [
  { id: "apple", name: "Apple", isins: ["US0378331005"], tickers: ["AAPL"], aliases: ["APPLE", "APPLE INC"] },
  { id: "nvidia", name: "NVIDIA", isins: ["US67066G1040"], tickers: ["NVDA"], aliases: ["NVIDIA", "NVIDIA CORP"] },
  { id: "microsoft", name: "Microsoft", isins: ["US5949181045"], tickers: ["MSFT"], aliases: ["MICROSOFT", "MICROSOFT CORP"] },
  { id: "amazon", name: "Amazon", isins: ["US0231351067"], tickers: ["AMZN"], aliases: ["AMAZON COM", "AMAZON.COM INC", "AMAZON COM INC"] },
  { id: "alphabet", name: "Alphabet", isins: ["US02079K3059", "US02079K1079"], tickers: ["GOOG", "GOOGL"], aliases: ["ALPHABET CLASS A", "ALPHABET CLASS C", "ALPHABET INC CL A", "ALPHABET INC CL C", "ALPHABET INC-CL A", "ALPHABET INC-CL C"] },
  { id: "broadcom", name: "Broadcom", isins: ["US11135F1012"], tickers: ["AVGO"], aliases: ["BROADCOM", "BROADCOM INC"] },
  { id: "meta", name: "Meta Platforms", isins: ["US30303M1027"], tickers: ["META"], aliases: ["META PLATFORMS INC CLASS A", "META PLATFORMS INC-CLASS A", "META PLATFORMS INC CL A"] },
  { id: "micron", name: "Micron Technology", isins: ["US5951121038"], tickers: ["MU"], aliases: ["MICRON TECHNOLOGY", "MICRON TECHNOLOGY INC"] },
  { id: "tesla", name: "Tesla", isins: ["US88160R1014"], tickers: ["TSLA"], aliases: ["TESLA", "TESLA INC"] },
  { id: "berkshire", name: "Berkshire Hathaway", isins: ["US0846707026", "US0846701086"], tickers: ["BRKB", "BRK.B", "BRK/B"], aliases: ["BERKSHIRE HATHAWAY INC CL B", "BERKSHIRE HATHAWAY INC CLASS B", "BERKSHIRE HATHAWAY INC-CL B"] },
  { id: "jpmorgan", name: "JPMorgan Chase", isins: ["US46625H1005"], tickers: ["JPM"], aliases: ["JPMORGAN CHASE & CO", "JPMORGAN CHASE CO", "JPMORGAN CHASE & CO."] },
  { id: "lilly", name: "Eli Lilly", isins: ["US5324571083"], tickers: ["LLY"], aliases: ["ELI LILLY", "ELI LILLY & CO", "ELI LILLY AND CO", "LILLY (ELI) & CO"] },
];

const normalize = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, "");
export function validSecurityIsin(isin: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  const digits = isin.replace(/[A-Z]/g, letter => String(letter.charCodeAt(0) - 55));
  let sum = 0;
  for (let index = digits.length - 1, position = 0; index >= 0; index--, position++) {
    const value = Number(digits[index]) * (position % 2 ? 2 : 1);
    sum += value > 9 ? value - 9 : value;
  }
  return sum % 10 === 0;
}
export function companyByIsin(isin: string | undefined) {
  return COMPANIES.find(company => company.isins.includes(isin ?? ""));
}
export function companyByAmundiName(name: string) {
  return COMPANIES.find(company => company.aliases.some(alias => normalize(alias) === normalize(name)));
}
export function companyByIsharesSecurity(ticker: string, name: string, exchange: string, location: string) {
  if (location !== "United States" || !["NASDAQ", "New York Stock Exchange Inc."].includes(exchange)) return undefined;
  return COMPANIES.find(company => company.tickers.includes(ticker) && company.aliases.some(alias => normalize(alias) === normalize(name)));
}

export function holdingIsin(stock: { code: string; isin?: string }): string | null {
  const isin = (stock.isin || stock.code).trim().toUpperCase();
  return /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin) ? isin : null;
}
