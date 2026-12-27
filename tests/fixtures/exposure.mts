import { enrichStock } from "@folioma/core";
import { exposureHoldings, exposureQuote } from "./exposure-data.mts";
export * from "./exposure-data.mts";
export const exposureStocks = exposureHoldings.map(stock => enrichStock(stock, exposureQuote(stock), "Technologie", { EUR: 1 }));
