"use client";
import { useEffect, useRef } from "react";
import { Chart, LineController, LineElement, PointElement, LinearScale, Tooltip, Filler } from "chart.js";
import { formatEuro, simulationDateLabel } from "@folioma/core";
import type { CompoundInterestResult } from "@folioma/shared-types";
Chart.register(LineController, LineElement, PointElement, LinearScale, Tooltip, Filler);
const compactEuro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 0 });

export function SimulationChart({ result, details }: { result: CompoundInterestResult; details: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const points = result.monthlyProjections;
    const series = (key: "totalValue" | "totalContributed" | "stocksValue" | "cryptoValue") => points.map(point => ({ x: point.elapsedMonths, y: point[key] }));
    const chart = new Chart(canvas.current, {
      type: "line",
      data: { datasets: [
        { label: "Capital estimé", data: series("totalValue"), borderColor: "#e94560", backgroundColor: "rgba(233,69,96,.07)", fill: "origin", borderWidth: 2.5 },
        { label: "Capital actuel + versements", data: series("totalContributed"), borderColor: "#a6b0c9", borderDash: [6, 5], borderWidth: 1.5, fill: false },
        ...(details ? [
          { label: "Bourse", data: series("stocksValue"), borderColor: "#4a9eff", borderWidth: 1.5, fill: false },
          { label: "Crypto", data: series("cryptoValue"), borderColor: "#f59e0b", borderWidth: 1.5, fill: false },
        ] : []),
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: "index", intersect: false },
        elements: { point: { radius: 0, hoverRadius: 4, hitRadius: 12 }, line: { tension: 0 } },
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: "#1a1a2e", titleColor: "#fff", bodyColor: "#e0e0e0", borderColor: "#0f3460", borderWidth: 1, padding: 14,
            callbacks: {
              title: items => simulationDateLabel(points[items[0]?.dataIndex ?? 0]!.date),
              label: item => `${item.dataset.label} : ${formatEuro(item.parsed.y ?? 0)}`,
              afterBody: items => { const point = points[items[0]?.dataIndex ?? 0]!; return `Gains estimés : ${formatEuro(point.totalGains)}`; },
            },
          },
        },
        scales: {
          x: { type: "linear", min: 0, max: result.months, grid: { display: false }, border: { display: false },
            ticks: { color: "#a6b0c9", font: { size: 11 }, maxTicksLimit: 6, precision: 0, maxRotation: 0,
              callback: value => { const point = points[Math.round(Number(value))]; return point ? simulationDateLabel(point.date) : ""; },
            },
          },
          y: { beginAtZero: true, border: { display: false }, grid: { color: "rgba(136,146,176,.10)" },
            ticks: { color: "#a6b0c9", font: { size: 11 }, maxTicksLimit: 6, callback: value => compactEuro.format(Number(value)) },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [result, details]);
  return <div className="sim-chart"><canvas ref={canvas} role="img" aria-label={`Évolution du capital de ${formatEuro(result.initialCapital)} à ${formatEuro(result.finalAmount)} sur ${result.months} mois. Gains estimés : ${formatEuro(result.totalGains)}.`} /></div>;
}
