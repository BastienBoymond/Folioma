import { RefreshCw } from "lucide-react";
import "./AnalysisLayout.css";

export function AnalysisHeader({ title, description, id, refresh, loading }: {
  title: string;
  description: string;
  id?: string;
  refresh?: () => void;
  loading?: boolean;
}) {
  return <header className="analysis-heading">
    <div><h2 id={id}>{title}</h2><p>{description}</p></div>
    {refresh && <button type="button" className="analysis-refresh" aria-label="Actualiser" title="Actualiser" disabled={loading} onClick={refresh}>
      <RefreshCw size={16} aria-hidden="true" /><span>Actualiser</span>
    </button>}
  </header>;
}
