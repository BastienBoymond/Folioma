import type { AssetCategory, StockQuote, UserStock } from "@folioma/shared-types";

// iShares product 258441: physical gold, even when the quote provider says stock.
export function commoditySector(isin: string | undefined): string | undefined {
  return isin?.trim().toUpperCase() === "IE00B4ND3602" ? "Or" : undefined;
}

export function resolveAssetCategory(stock: UserStock, quote: StockQuote, sector?: string): AssetCategory {
  if (stock.assetType === "crypto") return "crypto";
  if (commoditySector(quote.info?.isin || stock.code)) return "commodity";
  const kind = quote.info?.type?.trim().toLowerCase();
  if (kind === "etf" || kind === "fund" || (!kind && (quote.info?.provider || /\betf\b/i.test(quote.name)))) return "fund";
  if (kind === "stock" || (!kind && sector?.trim())) return "stock";
  return "unknown";
}
