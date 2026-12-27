import type { StockQuote } from "@folioma/shared-types";
import type {
  BinanceTicker24hr,
  BinancePrice,
  BinanceExchangeInfo,
  BinanceAssetInfo,
  BinanceAssetListResponse,
} from "./types.js";

// Public prices and history use Binance's dedicated, unauthenticated data API.
export const BINANCE_MARKET_URL = "https://data-api.binance.vision/api/v3";

// ── EUR rate cache (refreshed every 5 min) ───────────────────────

let cachedEurRate: number | null = null;
let eurRateTimestamp = 0;
const EUR_CACHE_MS = 5 * 60 * 1000;

export async function getEurRate(fetcher: typeof fetch = fetch): Promise<number> {
  const now = Date.now();
  if (cachedEurRate !== null && now - eurRateTimestamp < EUR_CACHE_MS) {
    return cachedEurRate;
  }

  const res = await fetcher(`${BINANCE_MARKET_URL}/ticker/price?symbol=EURUSDT`);
  if (!res.ok) throw new Error(`Binance EUR rate fetch failed: ${res.status}`);
  const data: BinancePrice = await res.json();

  const rate = parseFloat(data.price);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Binance EUR rate");
  cachedEurRate = rate;
  eurRateTimestamp = now;
  return cachedEurRate;
}

// ── Asset metadata cache ─────────────────────────────────────────

export const BINANCE_ASSET_META_URL =
  "https://www.binance.com/bapi/asset/v2/public/asset/asset/get-all-asset";
const ASSET_META_CACHE_MS = 60 * 60 * 1000; // 1h

let cachedAssetMeta: Map<string, BinanceAssetInfo> | null = null;
let assetMetaTimestamp = 0;
let pendingAssetMeta: Promise<Map<string, BinanceAssetInfo>> | null = null;

// Layer 1 vs Layer 2 disambiguation — Binance uses a single "Layer1_Layer2" tag
const LAYER2_COINS = new Set([
  "MATIC", "POL", "ARB", "OP", "IMX", "STRK", "ZK", "MANTA", "BLAST",
  "SCROLL", "METIS", "BOBA", "LRC", "ZKS",
]);

const TAG_TO_CATEGORY: Record<string, string> = {
  stablecoin:    "Stablecoin",
  defi:          "DeFi",
  NFT:           "NFT",
  Gaming:        "Gaming",
  Metaverse:     "Metaverse",
  RWA:           "RWA",
  AI:            "IA & AI",
  liquid_staking:"Liquid Staking",
  Infrastructure:"Infrastructure",
  fan_token:     "Fan Token",
  pow:           "Proof of Work",
  BSC:           "BNB Chain",
  ETF:           "ETF Crypto",
};

// Priority order — first match wins
const TAG_PRIORITY = [
  "stablecoin", "ETF", "defi", "liquid_staking", "NFT", "Gaming",
  "Metaverse", "RWA", "AI", "Infrastructure", "fan_token", "pow",
  "BSC", "Layer1_Layer2",
];

async function getAssetMeta(fetcher: typeof fetch = fetch): Promise<Map<string, BinanceAssetInfo>> {
  const now = Date.now();
  if (cachedAssetMeta && now - assetMetaTimestamp < ASSET_META_CACHE_MS) {
    return cachedAssetMeta;
  }
  if (pendingAssetMeta) return pendingAssetMeta;
  pendingAssetMeta = (async () => {
    try {
      const res = await fetcher(BINANCE_ASSET_META_URL);
      if (!res.ok) throw new Error(`Binance asset meta fetch failed: ${res.status}`);
      const json: BinanceAssetListResponse = await res.json();
      const map = new Map<string, BinanceAssetInfo>();
      for (const asset of json.data ?? []) {
        if (asset && typeof asset.assetCode === "string" && Array.isArray(asset.tags)) map.set(asset.assetCode.toUpperCase(), asset);
      }
      cachedAssetMeta = map;
      assetMetaTimestamp = now;
      return map;
    } catch {
      return cachedAssetMeta ?? new Map();
    }
  })().finally(() => { pendingAssetMeta = null; });
  return pendingAssetMeta;
}

export function getCryptoCategory(symbol: string, meta: Map<string, BinanceAssetInfo>): string {
  const asset = meta.get(symbol.toUpperCase());
  if (!asset) return "Crypto";

  for (const tag of TAG_PRIORITY) {
    if (asset.tags.includes(tag)) {
      if (tag === "Layer1_Layer2") {
        return LAYER2_COINS.has(symbol.toUpperCase()) ? "Layer 2" : "Layer 1";
      }
      return TAG_TO_CATEGORY[tag] ?? tag;
    }
  }
  return "Crypto";
}

// ── Main quote fetcher ───────────────────────────────────────────

/**
 * Fetch a crypto quote from Binance and return it as a StockQuote.
 * @param symbol - Base asset ticker (e.g. "BTC", "ETH", "SOL")
 */
export async function getCryptoQuote(symbol: string, fetcher: typeof fetch = fetch, metadataFetcher: typeof fetch = fetcher): Promise<StockQuote> {
  const pair = `${symbol.toUpperCase()}USDT`;

  // Categories are optional: use their cache and refresh it without delaying prices.
  void getAssetMeta(metadataFetcher);
  const [tickerRes, klineRes, eurRate] = await Promise.all([
    fetcher(`${BINANCE_MARKET_URL}/ticker/24hr?symbol=${pair}`),
    fetcher(`${BINANCE_MARKET_URL}/klines?symbol=${pair}&interval=1d&limit=1`),
    getEurRate(fetcher),
  ]);

  if (!tickerRes.ok) {
    throw new Error(`Binance ticker fetch failed for ${pair}: ${tickerRes.status}`);
  }
  if (!klineRes.ok) {
    throw new Error(`Binance kline fetch failed for ${pair}: ${klineRes.status}`);
  }

  const ticker: BinanceTicker24hr = await tickerRes.json();
  // klines returns [[openTime, open, high, low, close, volume, ...], ...]
  const klines: string[][] = await klineRes.json();
  const todayKline = klines[0];

  // Prices are converted to EUR using the Binance EURUSDT rate.
  // The resulting StockQuote currency is therefore EUR (see isinToCurrency for crypto).
  const toEur = (usdt: string) => parseFloat(usdt) / eurRate;

  const currentPrice = toEur(ticker.lastPrice);
  // Use today's daily candle (opens at 00:00 UTC) for midnight-based values
  const midnightOpen = toEur(todayKline[1]);
  const highPrice = toEur(todayKline[2]);
  const lowPrice = toEur(todayKline[3]);
  const prevClose = toEur(ticker.prevClosePrice);
  const volume = parseFloat(todayKline[5]);

  const changeValue = currentPrice - midnightOpen;
  const changePercent = midnightOpen !== 0
    ? ((currentPrice - midnightOpen) / midnightOpen) * 100
    : 0;

  const today = {
    open: midnightOpen,
    high: highPrice,
    low: lowPrice,
    current: currentPrice,
    volume,
  };

  const category = getCryptoCategory(symbol, cachedAssetMeta ?? new Map());

  return {
    name: symbol.toUpperCase(),
    currency: "EUR",
    usdtPerEur: eurRate,
    quotedAt: typeof ticker.closeTime === "number" && Number.isFinite(ticker.closeTime) ? new Date(ticker.closeTime).toISOString() : undefined,
    symbol: pair,
    info: {
      symbol: pair,
      isin: "",
      exchange: "Binance",
      eligibility: [],
      provider: "",
      issuer: "",
      sector: category,
      index: "",
      type: "",
    },
    previousClose: prevClose,
    today,
    change: { value: changeValue, percent: changePercent },
    ticks: [],
  };
}

// ── Search ───────────────────────────────────────────────────────

let cachedExchangeInfo: BinanceExchangeInfo | null = null;
let exchangeInfoTimestamp = 0;
const EXCHANGE_INFO_CACHE_MS = 30 * 60 * 1000; // 30 min

async function getExchangeInfo(): Promise<BinanceExchangeInfo> {
  const now = Date.now();
  if (
    cachedExchangeInfo !== null &&
    now - exchangeInfoTimestamp < EXCHANGE_INFO_CACHE_MS
  ) {
    return cachedExchangeInfo;
  }

  const res = await fetch(`${BINANCE_MARKET_URL}/exchangeInfo`);
  if (!res.ok) throw new Error(`Binance exchangeInfo fetch failed: ${res.status}`);
  cachedExchangeInfo = await res.json();
  exchangeInfoTimestamp = now;
  return cachedExchangeInfo!;
}

/**
 * Search for a crypto symbol on Binance.
 * Returns the base asset (e.g. "BTC") if found as a USDT pair, or null.
 */
export async function searchCrypto(query: string): Promise<string | null> {
  const info = await getExchangeInfo();
  const q = query.toUpperCase();

  // Find USDT pairs where baseAsset matches or starts with the query
  const match = info.symbols.find(
    (s) =>
      s.quoteAsset === "USDT" &&
      s.status === "TRADING" &&
      (s.baseAsset === q || s.baseAsset.startsWith(q))
  );

  return match ? match.baseAsset : null;
}
