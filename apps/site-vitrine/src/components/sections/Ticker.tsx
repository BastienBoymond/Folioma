import { useT } from "../../i18n/context";
import type { TickerItem } from "../../i18n/types";
import "./Ticker.css";

function Chip({ item }: { item: TickerItem }) {
  return (
    <li className={`ticker__chip ticker__chip--${item.kind}`}>
      <i className="ticker__dot" aria-hidden="true" />
      <span className="ticker__name">{item.name}</span>
      {item.code && <span className="ticker__code">{item.code}</span>}
    </li>
  );
}

export function Ticker() {
  const t = useT();
  return (
    <section className="ticker" aria-label={t.ticker.label}>
      <p className="sr-only">
        {t.ticker.srLabel}
        {t.ticker.items.map((item) => item.name).join(", ")}
      </p>
      <div className="container ticker__head" aria-hidden="true">
        <span className="ticker__label">{t.ticker.label}</span>
      </div>
      <div className="ticker__viewport" aria-hidden="true">
        <div className="ticker__track">
          <ul className="ticker__half">
            {t.ticker.items.map((item) => (
              <Chip key={item.name} item={item} />
            ))}
          </ul>
          <ul className="ticker__half">
            {t.ticker.items.map((item) => (
              <Chip key={item.name} item={item} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
