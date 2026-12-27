import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { m } from "motion/react";
import { ArrowRight, BarChart3, CalendarDays, Coins, Crown, FileText, LayoutGrid, Layers, LineChart, Percent, PieChart, Plug, Share2, Sparkles, Wallet, type LucideIcon } from "lucide-react";
import type { ColorMode } from "@folioma/shared-types";
import { useT, useLocale } from "../../i18n/context";
import type { BentoCardId } from "../../i18n/types";
import { demoPortfolio } from "../../data/fake-portfolio";
import { demoStats } from "../../data/fake-stats";
import { fakePortfolioHistory, fakeBenchmarkHistory } from "../../data/fake-history";
import { useElementSize } from "../../hooks/useElementSize";
import { formatCurrency, formatPercent } from "../../lib/format";
import { SectionHeader } from "../ui/SectionHeader";
import { Segmented } from "../ui/Segmented";
import { CountUp } from "../motion/CountUp";
import { EASE_OUT, EASE_OUT_EXPO, item, stagger, viewportOnce, useRevealInitial } from "../motion/variants";
import { TreemapSvg, layoutTreemap } from "../viz/TreemapSvg";
import { LineChartSvg } from "../viz/LineChartSvg";
import "./Bento.css";

const icons: Record<BentoCardId, LucideIcon> = { treemap: LayoutGrid, history: LineChart, dividends: CalendarDays, allocation: PieChart, wealth: Wallet, simulation: BarChart3 };
const chipIcons = [FileText, Share2, Coins, Percent];
const premiumIcons = [Layers, Sparkles, Plug, PieChart];

function Card({ id, children, extra, className = "" }: { id: BentoCardId; children: ReactNode; extra?: ReactNode; className?: string }) {
  const t = useT();
  const Icon = icons[id];
  function spotlight(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - box.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - box.top}px`);
  }
  return (
    <m.article className={`bento__card bento__card--${id} ${className}`} variants={item} onPointerMove={spotlight}>
      <header className="bento__head">
        <span className="bento__icon">
          <Icon size={18} aria-hidden="true" />
        </span>
        <h3>{t.bento.cards[id].title}</h3>
        {extra}
      </header>
      <p className="bento__desc">{t.bento.cards[id].desc}</p>
      <div className="bento__viz">{children}</div>
    </m.article>
  );
}

function TreemapCard() {
  const t = useT();
  const { locale } = useLocale();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const [mode, setMode] = useState<ColorMode>("daily");
  const stocks = useMemo(() => demoPortfolio(), []);
  const rects = useMemo(() => layoutTreemap(stocks, width, height), [stocks, width, height]);
  return (
    <Card
      id="treemap"
      extra={
        <Segmented
          size="sm"
          ariaLabel={t.demo.daily}
          value={mode}
          onChange={setMode}
          className="bento__segmented"
          options={[
            { value: "daily", label: locale === "fr" ? "Jour" : "Day" },
            { value: "gainloss", label: "P&L" },
          ]}
        />
      }
    >
      <div ref={ref} className="bento__treemap">
        {width > 0 && height > 0 && <TreemapSvg rects={rects} width={width} height={height} mode={mode} locale={locale} delay={0.2} />}
      </div>
    </Card>
  );
}

function HistoryCard() {
  const t = useT();
  const { locale } = useLocale();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const total = fakePortfolioHistory[fakePortfolioHistory.length - 1].value;
  const delta = (total / fakePortfolioHistory[0].value - 1) * 100;
  const every = Math.max(1, Math.floor(fakePortfolioHistory.length / 45));
  const sample = (points: typeof fakePortfolioHistory) => points.filter((_, i) => i % every === 0 || i === points.length - 1);
  return (
    <Card id="history">
      <div className="bento__stat">
        <CountUp className="bento__value num" value={total} format={(v) => formatCurrency(locale, v, "EUR", 0)} />
        <m.span className={`bento__delta num ${delta >= 0 ? "is-up" : "is-down"}`} initial={false} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 1 }}>
          {formatPercent(locale, delta)}
        </m.span>
        <span className="bento__ranges" aria-hidden="true">
          {t.bento.viz.ranges.map((range, i) => (
            <i key={range} className={i === 1 ? "is-active" : ""}>
              {range}
            </i>
          ))}
        </span>
      </div>
      <div ref={ref} className="bento__chart">
        {width > 0 && height > 0 && (
          <LineChartSvg
            width={width}
            height={height}
            axes={false}
            endDot
            locale={locale}
            series={[
              { id: "portfolio", name: t.bento.viz.portfolio, color: "#ffffff", points: sample(fakePortfolioHistory), area: true, width: 2 },
              { id: "benchmark", name: t.bento.viz.benchmark, color: "rgba(255,255,255,0.35)", points: sample(fakeBenchmarkHistory), dashed: true, width: 1.5 },
            ]}
          />
        )}
      </div>
      <p className="bento__legend">
        <i className="bento__legend-line" /> {t.bento.viz.portfolio}
        <i className="bento__legend-line bento__legend-line--dashed" /> {t.bento.viz.benchmark}
      </p>
    </Card>
  );
}

function DividendsCard() {
  const t = useT();
  const initial = useRevealInitial();
  const { locale } = useLocale();
  const months = demoStats.dividendMonths;
  const max = Math.max(...months);
  const current = 11; // Fixed month for the fictional 2026 example, including prerendering.
  const labels = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { month: "narrow" }).format(new Date(2026, i, 1)));
  return (
    <Card id="dividends">
      <div className="bento__stat">
        <CountUp className="bento__value num" value={demoStats.yearlyDividends} format={(v) => formatCurrency(locale, v, "EUR", 0)} duration={1} />
        <span className="bento__label">{t.bento.viz.yearlyDividends}</span>
      </div>
      <m.div className="bento__bars" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.2 } } }} initial={initial} whileInView="show" viewport={viewportOnce} aria-hidden="true">
        {months.map((value, i) => (
          <span key={i} className="bento__bar-col">
            <m.i
              className={`bento__bar ${i > current ? "is-upcoming" : ""} ${i === current ? "is-current" : ""}`}
              style={{ height: `${Math.max(6, (value / max) * 100)}%` }}
              variants={{ hidden: { scaleY: 0 }, show: { scaleY: 1, transition: { duration: 0.6, ease: EASE_OUT_EXPO } } }}
            />
            <b>{labels[i]}</b>
          </span>
        ))}
      </m.div>
    </Card>
  );
}

function AllocationCard() {
  const t = useT();
  const initial = useRevealInitial();
  const colors = ["#e94560", "#6450dc", "#ff6b8a", "rgba(255,255,255,0.35)"];
  const labels: Record<string, string> = { stocks: t.bento.viz.stocks, etf: t.bento.viz.etf, crypto: t.bento.viz.crypto, gold: t.bento.viz.gold };
  let cumulative = 0;
  return (
    <Card id="allocation">
      <div className="bento__donut-wrap">
        <m.svg viewBox="0 0 120 120" className="bento__donut" initial={initial} whileInView="show" viewport={viewportOnce} aria-hidden="true">
          {demoStats.allocation.map((slice, i) => {
            const offset = cumulative;
            cumulative += slice.value;
            return (
              <m.circle
                key={slice.key}
                cx={60}
                cy={60}
                r={48}
                fill="none"
                stroke={colors[i]}
                strokeWidth={12}
                pathLength={1}
                initial={{ pathLength: slice.value / 100, pathOffset: offset / 100 }}
                variants={{ hidden: { pathLength: 0, pathOffset: offset / 100 }, show: { pathLength: slice.value / 100, pathOffset: offset / 100, transition: { duration: 0.7, delay: 0.2 + i * 0.15, ease: EASE_OUT } } }}
                style={{ rotate: -90, transformOrigin: "60px 60px" }}
              />
            );
          })}
          <text x={60} y={58} textAnchor="middle" fontSize={18} fontWeight={600} fill="#f2f3f7">
            {demoStats.allocation[0].value} %
          </text>
          <text x={60} y={74} textAnchor="middle" fontSize={9} fill="#8892a4">
            {labels.stocks}
          </text>
        </m.svg>
        <ul className="bento__legend-list">
          {demoStats.allocation.map((slice, i) => (
            <li key={slice.key}>
              <i style={{ background: colors[i] }} />
              <span>{labels[slice.key]}</span>
              <b className="num">{slice.value} %</b>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function WealthCard() {
  const t = useT();
  const initial = useRevealInitial();
  const { locale } = useLocale();
  const colors = ["#e94560", "#ff6b8a", "rgba(255,255,255,0.35)", "#6450dc"];
  const labels: Record<string, string> = { stocks: `${t.bento.viz.stocks} & ${t.bento.viz.etf}`, crypto: t.bento.viz.crypto, savings: t.bento.viz.savings, realEstate: t.bento.viz.realEstate };
  return (
    <Card id="wealth">
      <div className="bento__stat">
        <CountUp className="bento__value num" value={demoStats.netWorth} format={(v) => formatCurrency(locale, v, "EUR", 0)} />
        <span className="bento__label">{t.bento.viz.netWorth}</span>
      </div>
      <m.div className="bento__stack" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.2 } } }} initial={initial} whileInView="show" viewport={viewportOnce} aria-hidden="true">
        {demoStats.wealth.map((part, i) => (
          <m.i key={part.key} style={{ width: `${part.value}%`, background: colors[i] }} variants={{ hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 0.6, ease: EASE_OUT_EXPO } } }} />
        ))}
      </m.div>
      <ul className="bento__legend-list bento__legend-list--stack">
        {demoStats.wealth.map((part, i) => (
          <li key={part.key}>
            <i style={{ background: colors[i] }} />
            <span>{labels[part.key]}</span>
            <b className="num">{part.value} %</b>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SimulationCard() {
  const t = useT();
  const initial = useRevealInitial();
  const { locale } = useLocale();
  return (
    <Card id="simulation">
      <div className="bento__stat">
        <CountUp className="bento__value num" value={demoStats.simulationGoal} format={(v) => formatCurrency(locale, v, "EUR", 0)} duration={1.4} />
        <span className="bento__label">{t.bento.viz.goal}</span>
      </div>
      <m.svg viewBox="0 0 240 110" className="bento__curve" initial={initial} whileInView="show" viewport={viewportOnce} aria-hidden="true">
        <defs>
          <linearGradient id="sim-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff6b8a" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#ff6b8a" stopOpacity={0} />
          </linearGradient>
          <clipPath id="sim-clip">
            <m.rect x={0} y={0} height={110} variants={{ hidden: { width: 0 }, show: { width: 240, transition: { duration: 1.2, ease: EASE_OUT } } }} />
          </clipPath>
        </defs>
        <line x1={0} x2={240} y1={22} y2={22} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
        <path d="M0,105 C120,100 190,70 240,8 L240,110 L0,110 Z" fill="url(#sim-area)" clipPath="url(#sim-clip)" />
        <m.path d="M0,105 C120,100 190,70 240,8" fill="none" stroke="#ff6b8a" strokeWidth={2} strokeLinecap="round" variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1, transition: { duration: 1.2, ease: EASE_OUT } } }} />
        <m.circle cx={226} cy={22} r={6} fill="#ff6b8a" variants={{ hidden: { scale: 0 }, show: { scale: 1, transition: { type: "spring", stiffness: 300, damping: 18, delay: 1.1 } } }} style={{ transformOrigin: "226px 22px" }} />
      </m.svg>
      <p className="bento__chips-inline">
        <span className="pill">{t.bento.viz.monthly}</span>
        <span className="pill">{t.bento.viz.rate}</span>
      </p>
    </Card>
  );
}

export function Bento() {
  const t = useT();
  const initial = useRevealInitial();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="section bento" id="features">
      <div className="container">
        <SectionHeader kicker={t.bento.kicker} title={t.bento.title} subtitle={t.bento.subtitle} />
        <m.div ref={ref} className="bento__grid" variants={stagger} initial={initial} whileInView="show" viewport={{ once: true, margin: "-5% 0px", amount: 0.05 }}>
          <TreemapCard />
          <HistoryCard />
          <DividendsCard />
          <AllocationCard />
          <WealthCard />
          <SimulationCard />
          <m.article className="bento__card bento__card--premium gborder gborder--accent" variants={item}>
            <header className="bento__head">
              <span className="bento__icon bento__icon--crown">
                <Crown size={18} aria-hidden="true" />
              </span>
              <h3>{t.bento.premium.title}</h3>
              <span className="pill pill--accent num">4,99 €/mois</span>
            </header>
            <p className="bento__desc">{t.bento.premium.desc}</p>
            <ul className="bento__premium-list">
              {t.bento.premium.bullets.map((bullet, i) => {
                const Icon = premiumIcons[i] ?? Sparkles;
                return (
                  <li key={bullet}>
                    <Icon size={14} aria-hidden="true" />
                    {bullet}
                  </li>
                );
              })}
            </ul>
            <a href="#pricing" className="link-arrow bento__premium-link">
              {t.bento.premium.cta}
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </m.article>
        </m.div>
        <m.ul className="bento__strip" variants={stagger} initial={initial} whileInView="show" viewport={viewportOnce}>
          {t.bento.chips.map((chip, i) => {
            const Icon = chipIcons[i];
            return (
              <m.li key={chip} className="bento__chip" variants={item}>
                <Icon size={18} aria-hidden="true" />
                <span>{chip}</span>
              </m.li>
            );
          })}
        </m.ul>
      </div>
    </section>
  );
}
