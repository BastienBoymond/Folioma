import { useEffect, useMemo, useRef, useState } from "react";
import { m, animate, useInView, useMotionValue, useReducedMotion } from "motion/react";
import { Lock } from "lucide-react";
import type { ColorMode, EnrichedStock, TreemapRect } from "@folioma/shared-types";
import { useT } from "../../i18n/context";
import type { Locale } from "../../i18n/types";
import { demoPortfolio } from "../../data/fake-portfolio";
import { useElementSize } from "../../hooks/useElementSize";
import { formatCurrency, formatPercent, formatSignedCurrency } from "../../lib/format";
import { Segmented } from "../ui/Segmented";
import { TreemapSvg, layoutTreemap } from "./TreemapSvg";
import { TreemapTooltip } from "./TreemapTooltip";
import "./HeroMockup.css";

const TOOLTIP = { w: 240, h: 150 };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function tipPosition(rect: TreemapRect, width: number, height: number) {
  const px = rect.x + rect.w * 0.58;
  const py = rect.y + rect.h * 0.62;
  const left = px + 16 + TOOLTIP.w <= width ? px + 16 : Math.max(4, px - 16 - TOOLTIP.w);
  const top = py + 16 + TOOLTIP.h <= height ? py + 16 : Math.max(4, py - 16 - TOOLTIP.h);
  return { left: Math.min(left, Math.max(4, width - TOOLTIP.w - 4)), top };
}

export function HeroMockup({ locale, delay = 0.45 }: { locale: Locale; delay?: number }) {
  const t = useT();
  const reduced = useReducedMotion();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const inView = useInView(ref, { amount: 0.3 });
  const [mode, setMode] = useState<ColorMode>("daily");
  const [stocks, setStocks] = useState<EnrichedStock[]>(() => demoPortfolio());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [tip, setTip] = useState<TreemapRect | null>(null);
  const [paused, setPaused] = useState(false);
  const [cursorOn, setCursorOn] = useState(false);
  const resumeTimer = useRef<number>();
  const cx = useMotionValue(0);
  const cy = useMotionValue(0);

  const layout = useMemo(() => layoutTreemap(stocks.length ? demoPortfolio() : [], width, height), [width, height, stocks.length]);
  const byId = useMemo(() => new Map(stocks.map((stock) => [stock.id, stock])), [stocks]);
  const rects = useMemo(() => layout.map((rect) => ({ ...rect, stock: byId.get(rect.stock.id) ?? rect.stock })), [layout, byId]);

  const totalValue = stocks.reduce((sum, stock) => sum + stock.totalValue, 0);
  const dayValue = stocks.reduce((sum, stock) => sum + stock.dailyChangeValue * stock.shares, 0);
  const dayPercent = (dayValue / (totalValue - dayValue)) * 100;

  useEffect(() => {
    if (reduced || !inView || paused || layout.length === 0) return;
    let cancelled = false;
    const order = layout.filter((rect) => rect.w > 70 && rect.h > 44);
    if (!order.length) return;
    let index = 0;
    cx.set(width / 2);
    cy.set(height / 2);
    (async () => {
      await wait(delay * 1000 + 1700);
      if (cancelled) return;
      setCursorOn(true);
      while (!cancelled) {
        if (document.hidden) {
          await wait(1000);
          continue;
        }
        const rect = order[index++ % order.length];
        await Promise.all([
          animate(cx, rect.x + rect.w * 0.58, { type: "spring", stiffness: 120, damping: 20 }),
          animate(cy, rect.y + rect.h * 0.62, { type: "spring", stiffness: 120, damping: 20 }),
        ]);
        if (cancelled) break;
        setActiveId(rect.stock.id);
        setTip(rect);
        await wait(1700);
        if (cancelled) break;
        setTip(null);
        await wait(200);
        setActiveId(null);
        await wait(700);
      }
    })();
    return () => {
      cancelled = true;
      setCursorOn(false);
      setTip(null);
      setActiveId(null);
    };
  }, [layout, reduced, inView, paused, delay, cx, cy, width, height]);

  useEffect(() => {
    if (reduced || !inView) return;
    const timer = window.setInterval(() => {
      setStocks((current) => {
        const i = Math.floor(Math.random() * current.length);
        const stock = current[i];
        const bump = (Math.random() * 0.02 + 0.01) * (Math.random() < 0.5 ? -1 : 1);
        const percent = Number((stock.dailyChangePercent + bump).toFixed(2));
        const value = Number((stock.dailyChangeValue * (percent / stock.dailyChangePercent || 1)).toFixed(2));
        const next = [...current];
        next[i] = { ...stock, dailyChangePercent: percent, dailyChangeValue: value, daily: stock.daily ? { ...stock.daily, percent, value: value * stock.shares } : stock.daily };
        setFlashId(stock.id);
        window.setTimeout(() => setFlashId(null), 150);
        return next;
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [reduced, inView]);

  function pause() {
    window.clearTimeout(resumeTimer.current);
    setPaused(true);
    setTip(null);
    setActiveId(null);
  }

  function scheduleResume() {
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => {
      setPaused(false);
      setTip(null);
      setActiveId(null);
    }, 6000);
  }

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  const tipStyle = tip ? tipPosition(tip, width, height) : undefined;

  return (
    <div className="mockup" role="img" aria-label={t.hero.mockupAria}>
      <div className="mockup__chrome" aria-hidden="true">
        <span className="mockup__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="mockup__url">
          <Lock size={10} />
          app.folioma.com
        </span>
      </div>
      <div className="mockup__toolbar" aria-hidden="true">
        <div className="mockup__total">
          <span className="mockup__total-label">{t.hero.mockupTotal}</span>
          <span className="mockup__total-value num">{formatCurrency(locale, totalValue)}</span>
          <span className={`mockup__delta num ${dayValue >= 0 ? "is-up" : "is-down"}`}>
            {formatSignedCurrency(locale, dayValue)} · {formatPercent(locale, dayPercent)}
          </span>
        </div>
        <div className="mockup__controls">
          <Segmented
            size="sm"
            ariaLabel={t.demo.daily}
            value={mode}
            onChange={setMode}
            options={[
              { value: "daily", label: locale === "fr" ? "Jour" : "Day" },
              { value: "gainloss", label: "P&L" },
            ]}
          />
          <span className="mockup__legend">
            <i className="mockup__legend-dot is-up" /> {t.hero.legendUp}
            <i className="mockup__legend-dot is-down" /> {t.hero.legendDown}
          </span>
        </div>
      </div>
      <div
        ref={ref}
        className="mockup__canvas"
        onPointerEnter={(event) => { if (event.pointerType === "mouse") pause(); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") { setTip(null); setActiveId(null); scheduleResume(); } }}
        onPointerDown={(event) => { if (event.pointerType !== "mouse") pause(); }}
        onPointerUp={(event) => { if (event.pointerType !== "mouse") scheduleResume(); }}
      >
        {width > 0 && height > 0 && (
          <TreemapSvg
            rects={rects}
            width={width}
            height={height}
            mode={mode}
            locale={locale}
            activeId={activeId}
            flashId={flashId}
            delay={delay}
            onHover={(rect) => {
              setActiveId(rect?.stock.id ?? null);
              setTip(rect);
            }}
            onSelect={(rect) => {
              const same = tip?.stock.id === rect.stock.id;
              setActiveId(same ? null : rect.stock.id);
              setTip(same ? null : rect);
            }}
          />
        )}
        {cursorOn && !paused && <m.div className="mockup__cursor" style={{ x: cx, y: cy }} aria-hidden="true" />}
        {tip && tipStyle && <TreemapTooltip stock={tip.stock} locale={locale} className="mockup__tip" style={tipStyle} />}
      </div>
    </div>
  );
}
