import { ArrowRight, ChartNoAxesCombined, Plus, Upload, Wallet } from "lucide-react";

export function DashboardWelcome({ onAdd, onImport }: { onAdd: () => void; onImport: () => void }) {
  return <section className="dashboard-welcome" aria-labelledby="welcome-title">
    <div className="welcome-icon"><Wallet size={28} strokeWidth={1.5} /></div>
    <p className="welcome-eyebrow">Votre premier pas sur Folioma</p>
    <h1 id="welcome-title">Donnez vie à votre portefeuille.</h1>
    <p className="welcome-description">Ajoutez vos investissements pour visualiser leur répartition et suivre leur évolution.</p>
    <div className="welcome-actions">
      <button type="button" className="welcome-primary" onClick={onAdd}><Plus size={19} />Ajouter mon premier actif<ArrowRight size={17} /></button>
      <button type="button" onClick={onImport}><Upload size={18} />Importer un portefeuille</button>
    </div>
    <p className="welcome-hint">Actions, ETF et crypto · Saisie manuelle ou import de fichier</p>
    <div className="welcome-steps" aria-label="Pour commencer">
      <div><span>1</span><div><h2>Retrouvez votre actif</h2><p>Recherchez son nom, son symbole ou son ISIN.</p></div></div>
      <div><span>2</span><div><h2>Indiquez votre position</h2><p>Renseignez la quantité et votre prix d’achat moyen.</p></div></div>
      <div><span><ChartNoAxesCombined size={18} /></span><div><h2>Découvrez votre vue d’ensemble</h2><p>Vos positions et leur répartition prennent forme.</p></div></div>
    </div>
  </section>;
}
