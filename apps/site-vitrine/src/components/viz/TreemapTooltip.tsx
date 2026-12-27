import type { CSSProperties } from "react";
import type { EnrichedStock } from "@folioma/shared-types";
import { useT } from "../../i18n/context";
import type { Locale } from "../../i18n/types";
import { formatCurrency, formatPercent } from "../../lib/format";
import "./TreemapTooltip.css";

interface Props {
  stock: EnrichedStock;
  locale: Locale;
  style?: CSSProperties;
  className?: string;
}

export function TreemapTooltip({ stock, locale, style, className = "" }: Props) {
  const t = useT();
  const sign = (value: number) => (value >= 0 ? "up" : "down");
  return (
    <div className={`tm-tooltip ${className}`} style={style} role="presentation">
      <div className="tm-tooltip__head">
        <span className="tm-tooltip__name">{stock.name}</span>
        <span className="tm-tooltip__type">{stock.code}</span>
      </div>
      <div className="tm-tooltip__price num">{formatCurrency(locale, stock.currentPrice, stock.currency, 2)}</div>
      <dl className="tm-tooltip__rows">
        <dt>{t.demo.tooltipDay}</dt>
        <dd className={`num tm-tooltip__${sign(stock.dailyChangePercent)}`}>{formatPercent(locale, stock.dailyChangePercent)}</dd>
        <dt>{t.demo.tooltipPL}</dt>
        <dd className={`num tm-tooltip__${sign(stock.gainLossPercent)}`}>{formatPercent(locale, stock.gainLossPercent)}</dd>
        <dt>{t.demo.tooltipValue}</dt>
        <dd className="num">{formatCurrency(locale, stock.totalValue, stock.currency)}</dd>
      </dl>
    </div>
  );
}
