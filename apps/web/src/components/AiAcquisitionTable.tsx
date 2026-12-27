import type { AiAcquisitionRow, AiReferralSource } from "@folioma/shared-types";

// TODO(platform): ce premier lot d’acquisition et son tableau de bord couvrent uniquement le web.

const sources: Record<AiReferralSource, string> = { chatgpt: "ChatGPT", claude: "Claude", perplexity: "Perplexity", gemini: "Gemini", copilot: "Copilot" };
const number = (value: number) => value.toLocaleString("fr-FR");
function conversion(value: number, eligible: number): string {
  return eligible ? `${number(value)} / ${number(eligible)} · ${(value / eligible).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 })}` : "—";
}
export function AiAcquisitionTable({ rows }: { rows: AiAcquisitionRow[] }) {
  return <section className="bg-surface border border-border rounded-2xl p-6 min-w-0" aria-labelledby="ai-acquisition-title">
    <h2 id="ai-acquisition-title" className="text-lg font-semibold">Acquisition par assistant IA</h2>
    <p className="text-xs text-text-muted mt-2 mb-5">Visiteurs, inscriptions, premiers actifs et premiers paiements sur la période sélectionnée. L’attribution suit la dernière source non directe sous 7 jours. Une page inconnue correspond notamment aux anciennes données.</p>
    {!rows.length ? <p className="text-sm text-text-muted">Aucune acquisition attribuée à un assistant IA sur cette période.</p> : <div className="overflow-x-auto">
      <table className="w-full text-sm text-left min-w-[1100px] break-normal">
        <caption className="sr-only">Compteurs de période et conversions des cohortes d’inscription ayant 7 jours complets</caption>
        <thead className="text-xs text-text-muted border-b border-border"><tr>
          {["Assistant", "Page d’arrivée", "Visiteurs suivis", "Inscriptions", "Premiers actifs", "Premiers paiements", "Inscrits avec 7 jours complets", "Premier actif sous 7 jours", "Premier paiement sous 7 jours"].map((heading) => <th scope="col" className="pb-3 pr-5 font-medium" key={heading}>{heading}</th>)}
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={`${row.source}:${row.landingPage ?? "unknown"}`} className="border-b border-border/50">
          <th scope="row" className="py-4 pr-5 font-medium whitespace-nowrap">{sources[row.source]}</th>
          <td className="pr-5 max-w-64 break-words">{row.landingPage ?? "Page inconnue"}</td>
          <td className="pr-5">{number(row.visitors)}</td><td className="pr-5">{number(row.signups)}</td><td className="pr-5">{number(row.activations)}</td><td className="pr-5">{number(row.firstPayments)}</td>
          <td className="pr-5">{number(row.matureSignups)}{row.signups > row.matureSignups && <span className="block text-xs text-text-muted">{number(row.signups - row.matureSignups)} en observation</span>}</td>
          <td className="pr-5 whitespace-nowrap">{conversion(row.activatedWithin7Days, row.matureSignups)}</td>
          <td className="pr-5 whitespace-nowrap">{conversion(row.paidWithin7Days, row.matureSignups)}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    <p className="text-xs text-text-muted mt-5">Les deux taux utilisent uniquement les inscriptions de la période datant d’au moins 7 jours, et leurs conversions dans les 7 jours suivant l’inscription. Les comptes récents sont encore en observation. Les visiteurs et inscriptions de la période ne constituent pas une même cohorte ; un visiteur peut apparaître sous plusieurs pages ou sources. Seules les visites avec consentement sont suivies.</p>
  </section>;
}
