/** Shape of Binance GET /api/v3/ticker/24hr response (subset we use) */
export interface BinanceTicker24hr {
  symbol: string;
  lastPrice: string;
  priceChange: string;
  priceChangePercent: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  prevClosePrice: string;
  closeTime?: number;
}

/** Shape of Binance GET /api/v3/ticker/price response */
export interface BinancePrice {
  symbol: string;
  price: string;
}

/** Shape of a symbol entry from GET /api/v3/exchangeInfo */
export interface BinanceSymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  status: string;
}

/** Subset of GET /api/v3/exchangeInfo response */
export interface BinanceExchangeInfo {
  symbols: BinanceSymbolInfo[];
}

/** Shape of an asset entry from Binance internal asset API */
export interface BinanceAssetInfo {
  assetCode: string;
  assetName: string;
  tags: string[];
}

/** Response from Binance internal asset metadata endpoint */
export interface BinanceAssetListResponse {
  data: BinanceAssetInfo[];
}
