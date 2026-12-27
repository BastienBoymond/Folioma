import { fakePortfolio } from "./fake-portfolio";

const totalValue = fakePortfolio.reduce((sum, stock) => sum + stock.totalValue, 0);
const totalCost = fakePortfolio.reduce((sum, stock) => sum + stock.totalCost, 0);
const dayValue = fakePortfolio.reduce((sum, stock) => sum + stock.dailyChangeValue * stock.shares, 0);

export const demoStats = {
  totalValue,
  totalCost,
  gainLossPercent: ((totalValue - totalCost) / totalCost) * 100,
  dayValue,
  dayPercent: (dayValue / (totalValue - dayValue)) * 100,
  upcomingDividends: 312,
  yearlyDividends: 1248,
  benchmarkPercent: 9.1,
  netWorth: 86400,
  simulationGoal: 100000,
  dividendMonths: [86, 0, 142, 318, 410, 96, 48, 0, 74, 54, 0, 20],
  allocation: [
    { key: "stocks", value: 58 },
    { key: "etf", value: 18 },
    { key: "crypto", value: 16 },
    { key: "gold", value: 8 },
  ],
  wealth: [
    { key: "stocks", value: 54 },
    { key: "crypto", value: 11 },
    { key: "savings", value: 15 },
    { key: "realEstate", value: 20 },
  ],
} as const;
