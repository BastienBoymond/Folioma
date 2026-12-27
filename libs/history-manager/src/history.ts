import type { StorageAdapter } from "@folioma/portfolio-manager";

export interface StockSnapshot {
  calculationVersion?: number;
  p: number; // currentPrice
  v: number; // totalValue
  g: number; // gainLossPercent
}

export interface PortfolioSnapshot {
  calculationVersion?: number;
  totalValue: number;
  totalCost: number;
  gainLossPercent: number;
}

export interface HistoryData {
  dates: string[];
  stocks: Record<string, (StockSnapshot | null)[]>;
  portfolio: PortfolioSnapshot[];
  names: Record<string, string>;
}

function emptyHistory(): HistoryData {
  return { dates: [], stocks: {}, portfolio: [], names: {} };
}

function historyKey(portfolioId: string): string {
  return `history:${portfolioId}`;
}

export function createHistoryManager(
  storage: StorageAdapter,
  getActiveId: () => Promise<string>
) {
  async function getHistory(portfolioId?: string): Promise<HistoryData> {
    const id = portfolioId ?? (await getActiveId());
    const key = historyKey(id);
    return (await storage.get<HistoryData>(key)) ?? emptyHistory();
  }

  async function saveHistory(data: HistoryData, portfolioId: string): Promise<void> {
    await storage.set(historyKey(portfolioId), data);
  }

  async function appendSnapshot(
    dateISO: string,
    stockSnapshots: Record<string, StockSnapshot>,
    portfolioSnapshot: PortfolioSnapshot,
    stockNames: Record<string, string>,
    portfolioId?: string
  ): Promise<void> {
    const id = portfolioId ?? (await getActiveId());
    const history = await getHistory(id);

    const existingIdx = history.dates.indexOf(dateISO);
    if (existingIdx !== -1) {
      if ((history.portfolio[existingIdx]?.calculationVersion ?? 1) > (portfolioSnapshot.calculationVersion ?? 1)) return;
      for (const [sid, snap] of Object.entries(stockSnapshots)) {
        if (!history.stocks[sid]) history.stocks[sid] = new Array(history.dates.length).fill(null);
        history.stocks[sid][existingIdx] = snap;
      }
      history.portfolio[existingIdx] = portfolioSnapshot;
    } else {
      history.dates.push(dateISO);
      const newLen = history.dates.length;

      for (const [sid, snap] of Object.entries(stockSnapshots)) {
        if (!history.stocks[sid]) {
          history.stocks[sid] = new Array(newLen - 1).fill(null);
        }
        history.stocks[sid].push(snap);
      }
      history.portfolio.push(portfolioSnapshot);

      for (const sid of Object.keys(history.stocks)) {
        if (history.stocks[sid].length < newLen) {
          history.stocks[sid].push(null);
        }
      }
    }

    Object.assign(history.names, stockNames);
    await saveHistory(history, id);
  }

  return {
    getHistory,
    appendSnapshot,
  };
}
