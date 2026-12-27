"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { api } from "@/lib/api";
import type { HistoryData } from "@folioma/api-client";
import type { AssetFilter, BenchmarkHistory, BenchmarkId } from "@folioma/shared-types";
import { BENCHMARKS } from "@folioma/shared-types";
import { alignBenchmarkToPercent } from "@folioma/core";
import type { CurrencyState } from "@/lib/use-currency";
import { Loader2 } from "lucide-react";
import { Button } from "./ui/Button";
import { Select } from "./ui/Input";

function filterHistoryData(
  history: HistoryData,
  assetFilter: AssetFilter,
  assetTypes: Record<string, "stock" | "crypto">
): HistoryData {
  if (assetFilter === "all") return history;

  const filteredStocks: HistoryData["stocks"] = {};
  const filteredNames: HistoryData["names"] = {};

  for (const id of Object.keys(history.stocks)) {
    const assetType = assetTypes[id] ?? "stock";
    const matches =
      assetFilter === "crypto" ? assetType === "crypto" : assetType !== "crypto";
    if (matches) {
      filteredStocks[id] = history.stocks[id];
      if (history.names[id]) filteredNames[id] = history.names[id];
    }
  }

  const filteredPortfolio = history.dates.map((_, i) => {
    let totalValue = 0;
    let totalCost = 0;
    for (const snapshots of Object.values(filteredStocks)) {
      const snap = snapshots[i];
      if (!snap) continue;
      totalValue += snap.v;
      const denom = 1 + snap.g / 100;
      totalCost += denom !== 0 ? snap.v / denom : snap.v;
    }
    const gainLossPercent =
      totalCost > 0 ? ((totalValue - totalCost) / totalCost) * 100 : 0;
    return { totalValue, totalCost, gainLossPercent };
  });

  return { dates: history.dates, stocks: filteredStocks, portfolio: filteredPortfolio, names: filteredNames };
}

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler
);

const CHART_COLORS = [
  "#e94560", "#2ecc71", "#3498db", "#f39c12", "#9b59b6",
  "#1abc9c", "#e67e22", "#e74c3c", "#00cec9", "#fd79a8",
];
const GRID_COLOR = "#0f3460";
const TEXT_COLOR = "#e0e0e0";
const SURFACE_COLOR = "#16213e";

const RANGES = [
  { label: "1M", days: 30 },
  { label: "3M", days: 90 },
  { label: "6M", days: 180 },
  { label: "1A", days: 365 },
  { label: "Max", days: Infinity },
];

function getMetrics(currencyCode: string) {
  return [
    { value: "v", label: `Valeur (${currencyCode})` },
    { value: "p", label: `Prix (${currencyCode})` },
    { value: "g", label: "P&L (%)" },
  ];
}

interface Props {
  portfolioId: string;
  assetFilter: AssetFilter;
  assetTypes: Record<string, "stock" | "crypto">;
  currency: CurrencyState;
}

export function HistoryView({ portfolioId, assetFilter, assetTypes, currency }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState("v");
  const [range, setRange] = useState(Infinity);
  const [saving, setSaving] = useState(false);
  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId | "">("");
  const [benchmark, setBenchmark] = useState<BenchmarkHistory | null>(null);

  useEffect(() => {
    if (!benchmarkId) {
      setBenchmark(null);
      return;
    }
    let cancelled = false;
    api
      .getBenchmarkHistory(benchmarkId)
      .then((b) => {
        if (!cancelled) setBenchmark(b);
      })
      .catch((err: unknown) => {
        console.error("[benchmark] fetch failed", benchmarkId, err);
        if (!cancelled) setBenchmark(null);
      });
    return () => {
      cancelled = true;
    };
  }, [benchmarkId]);

  const filteredHistory = useMemo(
    () => (history ? filterHistoryData(history, assetFilter, assetTypes) : null),
    [history, assetFilter, assetTypes]
  );

  useEffect(() => {
    setLoading(true);
    api
      .getHistory(portfolioId)
      .then(setHistory)
      .catch(() => setHistory(null))
      .finally(() => setLoading(false));
  }, [portfolioId]);

  const updateChart = useCallback(() => {
    if (!filteredHistory || !canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const allDates = filteredHistory.dates;
    let startIdx = 0;
    if (range !== Infinity) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - range);
      const cutoffISO = cutoff.toISOString().slice(0, 10);
      startIdx = allDates.findIndex((d) => d >= cutoffISO);
      if (startIdx === -1) startIdx = 0;
    }

    const dates = allDates.slice(startIdx);
    const labels = dates.map((d) => {
      const dt = new Date(d + "T00:00:00");
      return dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    });

    // Convert EUR-based values to display currency
    const convRate = metric !== "g" ? ((currency.rates ?? {})[currency.displayCurrency] ?? 1) : 1;

    const datasets: any[] = [];
    let colorIdx = 0;

    for (const stockId of Object.keys(filteredHistory.stocks)) {
      const snapshots = filteredHistory.stocks[stockId].slice(startIdx);
      const data = snapshots.map((s) =>
        s ? (s[metric as keyof typeof s] as number) * convRate : null
      );
      if (data.every((d) => d === null)) continue;

      const name = filteredHistory.names[stockId] ?? stockId;
      datasets.push({
        label: name,
        data,
        borderColor: CHART_COLORS[colorIdx % CHART_COLORS.length],
        backgroundColor: CHART_COLORS[colorIdx % CHART_COLORS.length] + "33",
        borderWidth: 1.5,
        pointRadius: dates.length > 60 ? 0 : 3,
        tension: 0.3,
        spanGaps: true,
      });
      colorIdx++;
    }

    if (metric !== "p") {
      const portfolioData = filteredHistory.portfolio.slice(startIdx).map((p) => {
        if (!p) return null;
        if (metric === "v") return p.totalValue * convRate;
        if (metric === "g") return p.gainLossPercent;
        return null;
      });
      datasets.unshift({
        label: "Portefeuille",
        data: portfolioData,
        borderColor: "#fff",
        backgroundColor: "transparent",
        borderWidth: 2.5,
        borderDash: [6, 3],
        pointRadius: 0,
        tension: 0.3,
        spanGaps: true,
      });
    }

    if (benchmark && metric === "g") {
      const info = BENCHMARKS.find((b) => b.id === benchmark.id);
      if (info) {
        datasets.unshift({
          label: info.label,
          data: alignBenchmarkToPercent(benchmark, dates),
          borderColor: info.color,
          backgroundColor: "transparent",
          borderWidth: 2,
          borderDash: [2, 4],
          pointRadius: 0,
          tension: 0.3,
          spanGaps: true,
        });
      }
    }

    const yUnit = metric === "g" ? "%" : ` ${currency.displayCurrency}`;

    chartRef.current = new Chart(canvasRef.current, {
      type: "line",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            display: true,
            position: "bottom",
            labels: {
              color: TEXT_COLOR,
              font: { size: 11 },
              boxWidth: 12,
              padding: 8,
            },
          },
          tooltip: {
            backgroundColor: SURFACE_COLOR,
            titleColor: TEXT_COLOR,
            bodyColor: TEXT_COLOR,
            borderColor: GRID_COLOR,
            borderWidth: 1,
            callbacks: {
              label: (ctx) => {
                const val = ctx.parsed.y ?? 0;
                return `${ctx.dataset.label}: ${val.toFixed(2)}${yUnit}`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: TEXT_COLOR, font: { size: 10 }, maxRotation: 45 },
            grid: { color: GRID_COLOR + "33" },
          },
          y: {
            ticks: {
              color: TEXT_COLOR,
              font: { size: 10 },
              callback: (val) => `${val}${yUnit}`,
            },
            grid: { color: GRID_COLOR + "33" },
          },
        },
      },
    });
  }, [filteredHistory, metric, range, currency, benchmark]);

  useEffect(() => {
    updateChart();
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [updateChart]);

  const handleSaveNow = async () => {
    setSaving(true);
    try {
      await api.takeSnapshot(portfolioId);
      const h = await api.getHistory(portfolioId);
      setHistory(h);
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 size={24} className="animate-spin text-text-muted" />
      </div>
    );
  }

  if (!history || history.dates.length === 0 || !filteredHistory) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-text-muted text-sm">
            Aucun historique disponible.
            <br />
            Les données sont enregistrées chaque jour après la clôture du marché.
          </p>
          <Button onClick={handleSaveNow} disabled={saving}>
            {saving ? "Sauvegarde…" : "Sauvegarder maintenant"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="history-view flex-1 flex flex-col min-h-0 p-4">
      {/* Controls */}
      <div className="history-controls flex flex-wrap items-center gap-3 mb-4 shrink-0">
        <Select aria-label="Mesure de l’historique" value={metric} onChange={(e) => setMetric(e.target.value)}>
          {getMetrics(currency.displayCurrency).map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>

        <div className="flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r.label}
              onClick={() => setRange(r.days)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                range === r.days
                  ? "bg-accent text-white"
                  : "bg-border/30 text-text-muted hover:text-text"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <Select
          aria-label="Indice de comparaison"
          value={benchmarkId}
          onChange={(e) => {
            const next = e.target.value as BenchmarkId | "";
            setBenchmarkId(next);
            if (next && metric !== "g") setMetric("g");
          }}
          title="Comparer avec un indice (passe en P&L %)"
        >
          <option value="">Aucun indice</option>
          {BENCHMARKS.map((b) => (
            <option key={b.id} value={b.id}>
              vs {b.label}
            </option>
          ))}
        </Select>
      </div>

      {/* Chart */}
      <div className="history-chart flex-1 min-h-0 relative">
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>
    </div>
  );
}
