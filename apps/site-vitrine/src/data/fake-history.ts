export interface HistoryPoint {
  date: string;
  value: number;
}

export interface StockHistory {
  name: string;
  color: string;
  assetType: "stock" | "crypto";
  points: HistoryPoint[];
}

function generateDates(count: number): string[] {
  const dates: string[] = [];
  const now = new Date("2026-12-03T12:00:00Z");
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

// Seeded pseudo-random for deterministic results
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return s / 2147483647;
  };
}

function trendingWalk(start: number, end: number, steps: number, volatility: number, seed: number): number[] {
  const rand = seededRandom(seed);
  const values = [start];
  const dailyTrend = (end - start) / steps;
  for (let i = 1; i < steps; i++) {
    const noise = (rand() - 0.5) * 2 * volatility * values[i - 1];
    values.push(Math.max(values[i - 1] + dailyTrend + noise, start * 0.7));
  }
  // Spread the gap to the target across the series instead of snapping on the last day.
  const gap = end - values[steps - 1];
  return values.map((value, i) => value + (gap * i) / (steps - 1));
}

export const HISTORY_DAYS = 90;
const dates = generateDates(HISTORY_DAYS);

function buildStock(name: string, color: string, assetType: "stock" | "crypto", startValue: number, endValue: number, volatility: number, seed: number): StockHistory {
  const values = trendingWalk(startValue, endValue, HISTORY_DAYS, volatility, seed);
  return { name, color, assetType, points: dates.map((date, i) => ({ date, value: values[i] })) };
}

export const fakeStockHistories: StockHistory[] = [
  buildStock("LVMH", "#e94560", "stock", 3400, 3710, 0.008, 42),
  buildStock("Air Liquide", "#2ecc71", "stock", 2700, 3240, 0.006, 137),
  buildStock("Bitcoin", "#ff6b8a", "crypto", 1470, 2222.5, 0.02, 256),
  buildStock("Sanofi", "#8f7ff0", "stock", 2250, 2437.5, 0.005, 789),
  buildStock("TotalEnergies", "#b9bec6", "stock", 2320, 2172, 0.007, 501),
];

/** Holdings that are not plotted individually but count in the portfolio total. */
const otherHistories: StockHistory[] = [
  buildStock("L'Oréal", "#b9bec6", "stock", 1520, 1648, 0.006, 611),
  buildStock("Ethereum", "#ff6b8a", "crypto", 1440, 1960, 0.022, 733),
  buildStock("BNP Paribas", "#b9bec6", "stock", 990, 1123.2, 0.007, 847),
  buildStock("Vinci", "#b9bec6", "stock", 1020, 648, 0.007, 929),
  buildStock("Solana", "#ff6b8a", "crypto", 475, 710, 0.025, 1051),
];

export const fakeAllHistories: StockHistory[] = [...fakeStockHistories, ...otherHistories];

export const fakePortfolioHistory: HistoryPoint[] = dates.map((date, i) => ({
  date,
  value: fakeAllHistories.reduce((sum, s) => sum + s.points[i].value, 0),
}));

const portfolioStart = fakePortfolioHistory[0].value;

/** Index rebased on the portfolio's starting value; ends at +9.1 %. */
export const fakeBenchmarkHistory: HistoryPoint[] = trendingWalk(portfolioStart, portfolioStart * 1.091, HISTORY_DAYS, 0.006, 913).map((value, i) => ({
  date: dates[i],
  value,
}));
