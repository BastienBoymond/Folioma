import { useId } from "react";
import { m } from "motion/react";
import type { HistoryPoint } from "../../data/fake-history";
import type { Locale } from "../../i18n/types";
import { EASE_OUT } from "../motion/variants";

export interface ChartSeries {
  id: string;
  name: string;
  color: string;
  points: HistoryPoint[];
  dashed?: boolean;
  area?: boolean;
  width?: number;
}

interface Props {
  width: number;
  height: number;
  series: ChartSeries[];
  locale: Locale;
  axes?: boolean;
  dimmed?: string | null;
  draw?: boolean;
  endDot?: boolean;
  ariaLabel?: string;
  className?: string;
}

const PAD = { top: 16, right: 16, bottom: 32, left: 56 };

function compact(locale: Locale, value: number): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(value) + " €";
}

function shortDate(locale: Locale, iso: string): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso));
}

export function LineChartSvg({ width, height, series, locale, axes = true, dimmed = null, draw = true, endDot = false, ariaLabel, className = "" }: Props) {
  const id = useId();
  const pad = axes ? PAD : { top: 6, right: 6, bottom: 6, left: 6 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;
  const values = series.flatMap((s) => s.points.map((p) => p.value));
  if (!values.length || chartW <= 0 || chartH <= 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const x = (i: number, count: number) => pad.left + (count > 1 ? (i / (count - 1)) * chartW : 0);
  const y = (value: number) => pad.top + chartH - ((value - min) / range) * chartH;
  const path = (points: HistoryPoint[]) => points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i, points.length).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = (points: HistoryPoint[]) => `${path(points)} L${x(points.length - 1, points.length).toFixed(1)},${(pad.top + chartH).toFixed(1)} L${pad.left},${(pad.top + chartH).toFixed(1)} Z`;
  const ticks = axes ? [0, 1, 2, 3].map((i) => min + (range * i) / 3) : [];
  const dateCount = axes ? Math.max(2, Math.min(6, Math.floor(chartW / 90))) : 0;
  const longest = series.reduce((best, s) => (s.points.length > best.length ? s.points : best), [] as HistoryPoint[]);

  return (
    <svg className={`linechart ${className}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role={ariaLabel ? "img" : undefined} aria-label={ariaLabel} aria-hidden={ariaLabel ? undefined : true}>
      <defs>
        {series.filter((s) => s.area).map((s) => (
          <linearGradient key={s.id} id={`${id}-area-${s.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={s.color} stopOpacity={0} />
          </linearGradient>
        ))}
        <clipPath id={`${id}-clip`}>
          <m.rect x={0} y={0} height={height} width={width} initial={false} animate={{ width }} transition={{ duration: draw ? 1.4 : 0, ease: EASE_OUT }} />
        </clipPath>
      </defs>
      {axes && ticks.map((tick, i) => (
        <g key={i}>
          <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,0.06)" />
          <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#8892a4">
            {compact(locale, tick)}
          </text>
        </g>
      ))}
      {axes && longest.length > 1 && Array.from({ length: dateCount }, (_, i) => {
        const index = Math.round((i / (dateCount - 1)) * (longest.length - 1));
        return (
          <text key={i} x={x(index, longest.length)} y={height - 10} textAnchor={i === 0 ? "start" : i === dateCount - 1 ? "end" : "middle"} fontSize={11} fill="#8892a4">
            {shortDate(locale, longest[index].date)}
          </text>
        );
      })}
      {series.map((s, index) => {
        const faded = dimmed !== null && dimmed !== s.id;
        return (
          <g key={s.id} style={{ opacity: faded ? 0.18 : 1, transition: "opacity .25s" }}>
            {s.area && <path d={area(s.points)} fill={`url(#${id}-area-${s.id})`} clipPath={`url(#${id}-clip)`} />}
            <m.path
              d={path(s.points)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dashed ? "4 4" : undefined}
              initial={false}
              animate={{ pathLength: 1 }}
              transition={{ duration: draw ? 1.4 : 0, ease: EASE_OUT, delay: index * 0.2 }}
            />
            {endDot && s.area && (
              <g>
                <circle className="linechart__pulse" cx={x(s.points.length - 1, s.points.length)} cy={y(s.points[s.points.length - 1].value)} r={4} fill="none" stroke={s.color} strokeWidth={1.5} />
                <m.circle cx={x(s.points.length - 1, s.points.length)} cy={y(s.points[s.points.length - 1].value)} r={4} fill={s.color} initial={false} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
