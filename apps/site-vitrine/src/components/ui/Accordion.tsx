import { ChevronDown } from "lucide-react";
import type { FaqItem } from "../../i18n/types";
import "./Accordion.css";

interface Props { items: FaqItem[]; idPrefix: string; className?: string; }
export function Accordion({ items, idPrefix, className = "" }: Props) {
  return <div className={`accordion ${className}`}>
    {items.map((item, index) => <details className="accordion__item" key={item.q} id={`${idPrefix}-${index}`}>
      <summary className="accordion__trigger"><span>{item.q}</span><ChevronDown size={18} className="accordion__chevron" aria-hidden="true" /></summary>
      <div className="accordion__panel"><p>{item.a}</p></div>
    </details>)}
  </div>;
}
