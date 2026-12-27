import { useMemo, useState } from "react";
import { useT, useLocale } from "../../i18n/context";
import { fakeAllHistories, fakeBenchmarkHistory, fakeStockHistories, fakePortfolioHistory, type HistoryPoint } from "../../data/fake-history";
import { useElementSize } from "../../hooks/useElementSize";
import { Segmented } from "../ui/Segmented";
import { LineChartSvg, type ChartSeries } from "../viz/LineChartSvg";

type Range = "1M" | "3M" | "Max";
type AssetFilter = "all" | "stock" | "crypto";
const RANGES: Record<Range, number> = { "1M": 30, "3M": 90, Max: Infinity };
const PORTFOLIO = "portfolio";

function slice(points: HistoryPoint[], days: number): HistoryPoint[] {
  return days === Infinity ? points : points.slice(-days);
}

export function HistoryDemo() {
  const t = useT();
  const { locale } = useLocale();
  const { ref, width } = useElementSize<HTMLDivElement>();
  const [range, setRange] = useState<Range>("3M");
  const [filter, setFilter] = useState<AssetFilter>("all");
  const [focus, setFocus] = useState<string>(PORTFOLIO);
  const height = Math.max(220, Math.min(360, Math.round(width * 0.42)));

  const matches = (s: { assetType: "stock" | "crypto" }) => (filter === "all" ? true : filter === "crypto" ? s.assetType === "crypto" : s.assetType !== "crypto");
  const stocks = fakeStockHistories.filter(matches);
  const active = stocks.some((s) => s.name === focus) ? focus : PORTFOLIO;

  const series = useMemo<ChartSeries[]>(() => {
    const days = RANGES[range];
    const asset = stocks.find((s) => s.name === active);
    if (asset) return [{ id: asset.name, name: asset.name, color: asset.color, points: slice(asset.points, days), area: true, width: 2 }];
    const counted = fakeAllHistories.filter(matches);
    const portfolio: HistoryPoint[] = filter === "all" ? fakePortfolioHistory : fakePortfolioHistory.map((p, i) => ({ date: p.date, value: counted.reduce((sum, s) => sum + s.points[i].value, 0) }));
    const scale = portfolio[0].value / fakeBenchmarkHistory[0].value;
    const benchmark = fakeBenchmarkHistory.map((p) => ({ date: p.date, value: p.value * scale }));
    return [
      { id: PORTFOLIO, name: t.history.portfolio, color: "#ffffff", points: slice(portfolio, days), area: true, width: 2 },
      { id: "benchmark", name: t.bento.viz.benchmark, color: "rgba(255,255,255,0.4)", points: slice(benchmark, days), dashed: true, width: 1.5 },
    ];
  }, [range, filter, active, t.history.portfolio, t.bento.viz.benchmark]);

  const chips = [{ id: PORTFOLIO, name: t.history.portfolio, color: "#ffffff" }, ...stocks.map((s) => ({ id: s.name, name: s.name, color: s.color }))];

  return (
    <div className="hist-demo">
      <div className="demo__controls">
        <Segmented
          ariaLabel="Période"
          value={range}
          onChange={setRange}
          options={(["1M", "3M", "Max"] as Range[]).map((value) => ({ value, label: value }))}
        />
        <Segmented
          ariaLabel={t.demo.filters.all}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t.demo.filters.all },
            { value: "stock", label: t.demo.filters.stock },
            { value: "crypto", label: t.demo.filters.crypto },
          ]}
        />
      </div>
      <div ref={ref} className="hist-demo__canvas" style={{ height }}>
        {width > 0 && <LineChartSvg key={`${range}-${filter}-${active}`} width={width} height={height} series={series} locale={locale} ariaLabel={t.demo.chartLabel} />}
      </div>
      <ul className="hist-demo__legend">
        {chips.map((chip) => (
          <li key={chip.id}>
            <button type="button" className="hist-demo__chip" aria-pressed={active === chip.id} onClick={() => setFocus(chip.id)}>
              <i style={{ background: chip.color }} aria-hidden="true" />
              {chip.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
