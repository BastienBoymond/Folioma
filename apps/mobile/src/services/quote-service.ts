import { createQuoteService } from "@folioma/market-data";
import { asyncStorageAdapter } from "./storage-adapter";
const quotes = createQuoteService({ storage: asyncStorageAdapter });
export const fetchQuotes = quotes.fetchQuotes;
