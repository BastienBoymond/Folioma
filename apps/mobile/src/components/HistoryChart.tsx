import React, { useMemo } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Svg, {
  Path,
  Line,
  Text as SvgText,
  G,
  Defs,
  LinearGradient,
  Stop,
  Circle,
} from "react-native-svg";
import { colors, spacing, radius } from "../theme";
import { useHistoryChartData, RANGES, getStockColor } from "../hooks/useHistoryChartData";
import type { HistoryData } from "../services/api";
import type { Metric, Range } from "../hooks/useHistoryChartData";
import type { BenchmarkHistory } from "@folioma/shared-types";
import { BENCHMARKS } from "@folioma/shared-types";
import { alignBenchmarkToPercent } from "@folioma/core";

export type { Metric, Range };

// ── Types ────────────────────────────────────────────────────────

interface Props {
  history: HistoryData;
  metric: Metric;
  range: Range;
  selectedStock: string | null;
  onRangeChange: (r: Range) => void;
  width: number;
  benchmark?: BenchmarkHistory | null;
}

// ── Constants ────────────────────────────────────────────────────

const PAD = { top: 24, right: 12, bottom: 28, left: 48 };
const CHART_HEIGHT = 240;

// ── Helpers ──────────────────────────────────────────────────────

function formatYTick(val: number, metric: Metric): string {
  if (metric === "g") return `${val.toFixed(1)}%`;
  if (Math.abs(val) >= 10_000) return `${(val / 1000).toFixed(0)}k`;
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return val.toFixed(0);
}

function formatDate(iso: string): string {
  const dt = new Date(iso + "T00:00:00");
  return dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

// ── Smooth path (Catmull-Rom → cubic bezier) ─────────────────────

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0].x},${points[0].y}`;

  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];

    const tension = 0.3;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }

  return d;
}

// ── Component ────────────────────────────────────────────────────

export { getStockColor };

export function HistoryChart({
  history,
  metric,
  range,
  selectedStock,
  onRangeChange,
  width,
  benchmark,
}: Props) {
  const chartW = width - PAD.left - PAD.right;
  const chartH = CHART_HEIGHT - PAD.top - PAD.bottom;

  const {
    stockSeries,
    portfolioPoints,
    minVal,
    maxVal,
    dateLabels,
    visibleDates,
  } = useHistoryChartData(history, metric, range, selectedStock);

  // Benchmark overlay: only meaningful in P&L (%) mode.
  const benchmarkPoints = useMemo(() => {
    if (!benchmark || metric !== "g" || visibleDates.length === 0) return null;
    return alignBenchmarkToPercent(benchmark, visibleDates);
  }, [benchmark, metric, visibleDates]);
  const benchmarkInfo = benchmark ? BENCHMARKS.find((b) => b.id === benchmark.id) ?? null : null;

  // ── Coordinate mappers ─────────────────────────────────────

  // Extend chart bounds to fit the benchmark line when shown.
  const { effMin, effMax } = useMemo(() => {
    if (!benchmarkPoints) return { effMin: minVal, effMax: maxVal };
    let lo = minVal;
    let hi = maxVal;
    for (const v of benchmarkPoints) {
      if (v === null) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return { effMin: lo, effMax: hi };
  }, [benchmarkPoints, minVal, maxVal]);
  const valRange = effMax - effMin || 1;

  function toX(i: number): number {
    const count = visibleDates.length;
    if (count <= 1) return PAD.left + chartW / 2;
    return PAD.left + (i / (count - 1)) * chartW;
  }

  function toY(val: number): number {
    return PAD.top + chartH - ((val - effMin) / valRange) * chartH;
  }

  function dataToPoints(data: (number | null)[]): { x: number; y: number }[] {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== null) pts.push({ x: toX(i), y: toY(data[i]!) });
    }
    return pts;
  }

  function buildAreaFromPoints(pts: { x: number; y: number }[]): string {
    if (pts.length < 2) return "";
    const line = buildSmoothPath(pts);
    const bottom = PAD.top + chartH;
    return `${line} L${pts[pts.length - 1].x.toFixed(1)},${bottom} L${pts[0].x.toFixed(1)},${bottom} Z`;
  }

  // ── Y-axis ticks ───────────────────────────────────────────

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const count = 4;
    const step = (effMax - effMin) / count;
    for (let i = 0; i <= count; i++) ticks.push(effMin + step * i);
    return ticks;
  }, [effMin, effMax]);

  // ── Determine what to draw ─────────────────────────────────

  const showPortfolio = portfolioPoints.length > 0 && !selectedStock;
  const portfolioPts = showPortfolio ? dataToPoints(portfolioPoints) : [];

  const selectedSeries = selectedStock
    ? stockSeries.find((s) => s.id === selectedStock)
    : null;

  const noData = visibleDates.length === 0;

  // ── Render ─────────────────────────────────────────────────

  return (
    <View>
      {/* Chart */}
      {noData ? (
        <View style={styles.noDataBox}>
          <Text style={styles.noDataText}>Aucune donnée pour cette période</Text>
        </View>
      ) : (
        <View style={styles.chartContainer}>
          <Svg width={width} height={CHART_HEIGHT}>
            <Defs>
              <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={selectedSeries ? selectedSeries.color : colors.accent} stopOpacity={0.3} />
                <Stop offset="100%" stopColor={selectedSeries ? selectedSeries.color : colors.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {/* Horizontal grid lines */}
            {yTicks.map((tick) => {
              const y = toY(tick);
              return (
                <G key={tick}>
                  <Line
                    x1={PAD.left}
                    y1={y}
                    x2={width - PAD.right}
                    y2={y}
                    stroke="rgba(255,255,255,0.04)"
                    strokeWidth={1}
                  />
                  <SvgText
                    x={PAD.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    fill={colors.textMuted}
                    fontSize={10}
                  >
                    {formatYTick(tick, metric)}
                  </SvgText>
                </G>
              );
            })}

            {/* Date labels */}
            {dateLabels.map((d) => {
              const idx = visibleDates.indexOf(d);
              if (idx === -1) return null;
              return (
                <SvgText
                  key={d}
                  x={toX(idx)}
                  y={CHART_HEIGHT - 6}
                  textAnchor="middle"
                  fill={colors.textMuted}
                  fontSize={10}
                >
                  {formatDate(d)}
                </SvgText>
              );
            })}

            {/* Benchmark overlay (P&L mode only) */}
            {benchmarkPoints && benchmarkInfo && (() => {
              const pts = dataToPoints(benchmarkPoints);
              if (pts.length < 2) return null;
              return (
                <Path
                  d={buildSmoothPath(pts)}
                  fill="none"
                  stroke={benchmarkInfo.color}
                  strokeWidth={1.8}
                  strokeDasharray="3,4"
                  opacity={0.85}
                />
              );
            })()}

            {/* Background stock lines (dimmed) when nothing selected */}
            {!selectedStock && stockSeries.map((s) => {
              const pts = dataToPoints(s.data);
              if (pts.length < 2) return null;
              return (
                <Path
                  key={s.id}
                  d={buildSmoothPath(pts)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={1.2}
                  opacity={0.25}
                />
              );
            })}

            {/* Portfolio line + area (when no stock selected) */}
            {showPortfolio && portfolioPts.length >= 2 && (
              <>
                <Path
                  d={buildAreaFromPoints(portfolioPts)}
                  fill="url(#areaGrad)"
                />
                <Path
                  d={buildSmoothPath(portfolioPts)}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={2.5}
                />
                {/* End dot */}
                <Circle
                  cx={portfolioPts[portfolioPts.length - 1].x}
                  cy={portfolioPts[portfolioPts.length - 1].y}
                  r={3.5}
                  fill={colors.accent}
                />
              </>
            )}

            {/* Selected stock line + area */}
            {selectedSeries && (() => {
              const pts = dataToPoints(selectedSeries.data);
              if (pts.length < 2) return null;
              return (
                <>
                  <Path
                    d={buildAreaFromPoints(pts)}
                    fill="url(#areaGrad)"
                  />
                  <Path
                    d={buildSmoothPath(pts)}
                    fill="none"
                    stroke={selectedSeries.color}
                    strokeWidth={2.5}
                  />
                  <Circle
                    cx={pts[pts.length - 1].x}
                    cy={pts[pts.length - 1].y}
                    r={3.5}
                    fill={selectedSeries.color}
                  />
                </>
              );
            })()}
          </Svg>
        </View>
      )}

      {/* Range pills */}
      <View style={styles.rangeRow}>
        {RANGES.map((r) => (
          <TouchableOpacity
            key={r.label}
            style={[styles.rangePill, range === r.label && styles.rangePillActive]}
            onPress={() => onRangeChange(r.label)}
          >
            <Text style={[styles.rangePillText, range === r.label && styles.rangePillTextActive]}>
              {r.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  chartContainer: {
    marginTop: spacing.xs,
  },
  noDataBox: {
    height: 200,
    justifyContent: "center",
    alignItems: "center",
  },
  noDataText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  rangeRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  rangePill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  rangePillActive: {
    backgroundColor: colors.accent,
  },
  rangePillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  rangePillTextActive: {
    color: colors.white,
  },
});
