import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { ColorMode, TreemapRect } from "@folioma/shared-types";
import { useT, useLocale } from "../../i18n/context";
import { demoPortfolio } from "../../data/fake-portfolio";
import { useElementSize } from "../../hooks/useElementSize";
import { Segmented } from "../ui/Segmented";
import { TreemapSvg, layoutTreemap } from "../viz/TreemapSvg";
import { TreemapTooltip } from "../viz/TreemapTooltip";

type AssetFilter = "all" | "stock" | "crypto";

export function TreemapDemo() {
  const t = useT();
  const { locale } = useLocale();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const [mode, setMode] = useState<ColorMode>("daily");
  const [filter, setFilter] = useState<AssetFilter>("all");
  const [hover, setHover] = useState<{ rect: TreemapRect; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<TreemapRect | null>(null);
  const [coarse, setCoarse] = useState(false);
  useEffect(() => { setCoarse(window.matchMedia("(pointer: coarse)").matches); }, []);

  const stocks = useMemo(() => {
    const all = demoPortfolio();
    return filter === "all" ? all : all.filter((stock) => (filter === "crypto" ? stock.assetType === "crypto" : stock.assetType !== "crypto"));
  }, [filter]);
  const rects = useMemo(() => layoutTreemap(stocks, width, height), [stocks, width, height]);

  useEffect(() => {
    setSelected(coarse && rects.length ? rects[0] : null);
  }, [coarse, rects]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onHover(rect: TreemapRect | null, event: PointerEvent<SVGGElement> | null) {
    if (!rect || !event) {
      setHover(null);
      return;
    }
    const x = Math.min(event.clientX + 14, window.innerWidth - 256);
    const y = Math.min(event.clientY + 14, window.innerHeight - 170);
    setHover({ rect, x, y });
  }

  const activeId = hover?.rect.stock.id ?? selected?.stock.id ?? null;

  return (
    <div className="tm-demo">
      <div className="demo__controls">
        <Segmented
          ariaLabel={t.demo.daily}
          value={mode}
          onChange={setMode}
          options={[
            { value: "daily", label: t.demo.daily },
            { value: "gainloss", label: t.demo.gainloss },
          ]}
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
      <div ref={ref} className="tm-demo__canvas">
        {width > 0 && height > 0 && (
          <TreemapSvg
            rects={rects}
            width={width}
            height={height}
            mode={mode}
            locale={locale}
            activeId={activeId}
            interactive
            animateIn={false}
            ariaLabel={t.demo.treemapLabel}
            onHover={onHover}
            onSelect={(rect) => setSelected((current) => (current?.stock.id === rect.stock.id ? null : rect))}
          />
        )}
      </div>
      {coarse && <p className="tm-demo__tap">{t.demo.tapHint}</p>}
      {selected && (
        <div className="treemap__detail">
          <TreemapTooltip stock={selected.stock} locale={locale} className="treemap__detail-card" />
        </div>
      )}
      {hover && createPortal(<TreemapTooltip stock={hover.rect.stock} locale={locale} className="tm-demo__floating" style={{ left: hover.x, top: hover.y }} />, document.body)}
    </div>
  );
}
