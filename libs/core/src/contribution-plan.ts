import type { ContributionPlanContext, ContributionPlanDraft, ContributionPlanResult, ContributionPlanSettings, ContributionPosition, StockQuote, UserStock, RateState } from "@folioma/shared-types";
import { convertCurrency } from "./currency.js";

export const CONTRIBUTION_METHOD = "Le budget est réparti entre les placements sous leur cible, proportionnellement aux montants manquants après le versement. Les quantités sont arrondies à l’inférieur : parts entières pour les titres, ou jusqu’à 8 décimales si les fractions sont activées, comme pour les cryptos. Le solde reste en liquidités et compte dans la répartition après versement. Les montants sont estimés aux cours disponibles, hors frais et fiscalité.";
export const contributionKey = (stock: Pick<UserStock, "code" | "assetType">) => `${stock.assetType === "crypto" ? "crypto" : "stock"}:${stock.code}`;

export function contributionPositions(holdings: readonly UserStock[], quotes: readonly (StockQuote | null)[], rates: RateState): ContributionPosition[] {
  const groups = new Map<string, ContributionPosition>();
  holdings.forEach((holding, index) => {
    const key = contributionKey(holding), quote = quotes[index];
    const price = quote?.currency && Number.isFinite(quote.today.current) && quote.today.current > 0
      ? convertCurrency(quote.today.current, quote.currency, "EUR", rates.rates) : NaN;
    const usable = Number.isFinite(price) && price > 0 && (quote?.currency === "EUR" || ["fresh", "stale"].includes(rates.status));
    const previous = groups.get(key);
    if (previous) {
      previous.shares += holding.shares;
      if (!usable || previous.priceEur !== price) previous.priceEur = null;
      previous.stale ||= quote?.status === "stale";
    } else groups.set(key, { key, code: holding.code, name: quote?.name || holding.code, assetType: holding.assetType === "crypto" ? "crypto" : "stock",
      shares: holding.shares, priceEur: usable ? price : null, quoteDate: quote?.quotedAt ?? quote?.sessionDate ?? quote?.fetchedAt ?? null, stale: quote?.status === "stale" });
  });
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export function contributionSettingsError(settings: ContributionPlanSettings, positions: readonly ContributionPosition[]): string | null {
  if (!Number.isFinite(settings.budget) || settings.budget <= 0 || settings.budget > 1_000_000_000 || Math.abs(settings.budget * 100 - Math.round(settings.budget * 100)) > 1e-5) return "Saisissez un versement positif, avec deux décimales au maximum (plafond : 1 milliard d’euros).";
  if (!positions.length) return "Ajoutez d’abord un placement à ce portefeuille.";
  const keys = new Set(positions.map(position => position.key));
  if (settings.targets.length !== keys.size || new Set(settings.targets.map(target => target.key)).size !== keys.size || settings.targets.some(target => !keys.has(target.key))) return "Les placements ont changé. Vérifiez les objectifs de ce portefeuille.";
  if (settings.targets.some(target => !Number.isFinite(target.percent) || target.percent < 0 || target.percent > 100 || Math.abs(target.percent * 100 - Math.round(target.percent * 100)) > 1e-7)) return "Chaque objectif doit être compris entre 0 et 100 %, avec deux décimales au maximum.";
  if (settings.targets.reduce((sum, target) => sum + Math.round(target.percent * 100), 0) !== 10000) return "La somme des objectifs doit être égale à 100 %.";
  return null;
}

export function contributionDraft(context: ContributionPlanContext, settings = context.settings): ContributionPlanDraft {
  return { budget: settings ? String(settings.budget) : "", fractionalShares: settings?.fractionalShares ?? false,
    targets: Object.fromEntries(context.positions.map(position => [position.key, String(settings?.targets.find(target => target.key === position.key)?.percent ?? "")])) };
}

export function readContributionDraft(draft: ContributionPlanDraft, positions: readonly ContributionPosition[]) {
  const decimal = (value: string) => /^\d+(?:[.,]\d{1,2})?$/.test(value.trim()) ? Number(value.trim().replace(",", ".")) : NaN;
  const settings: ContributionPlanSettings = { budget: decimal(draft.budget), fractionalShares: draft.fractionalShares,
    targets: positions.map(position => ({ key: position.key, percent: decimal(draft.targets[position.key] ?? "") })) };
  return { settings, error: contributionSettingsError(settings, positions) };
}

export function currentContributionTargets(positions: readonly ContributionPosition[]): Record<string, string> | null {
  if (positions.some(position => position.priceEur === null || !Number.isFinite(position.shares) || position.shares < 0)) return null;
  const total = positions.reduce((sum, position) => sum + position.priceEur! * position.shares, 0);
  if (!(total > 0) || !Number.isFinite(total)) return null;
  const rows = positions.map(position => { const exact = position.priceEur! * position.shares / total * 10000; return { key: position.key, value: Math.floor(exact), remainder: exact % 1 }; });
  let remaining = 10000 - rows.reduce((sum, row) => sum + row.value, 0);
  for (const row of [...rows].sort((a, b) => b.remainder - a.remainder || a.key.localeCompare(b.key))) if (remaining-- > 0) row.value++;
  return Object.fromEntries(rows.map(row => [row.key, String(row.value / 100)]));
}

export function calculateContributionPlan(positions: readonly ContributionPosition[], settings: ContributionPlanSettings): ContributionPlanResult {
  const error = contributionSettingsError(settings, positions);
  if (error) throw new Error(error);
  if (positions.some(position => position.priceEur === null || !Number.isFinite(position.priceEur) || position.priceEur <= 0 || !Number.isFinite(position.shares) || position.shares < 0)) throw new Error("Calcul indisponible : un cours, une quantité ou un taux de change manque. Actualisez les données.");
  const values = positions.map(position => position.priceEur! * position.shares);
  const beforeValue = values.reduce((sum, value) => sum + value, 0), afterValue = beforeValue + settings.budget;
  if (!Number.isFinite(afterValue) || afterValue > 1e13) throw new Error("Les montants dépassent la précision disponible pour cette simulation.");
  const targets = new Map(settings.targets.map(target => [target.key, target.percent]));
  const gaps = positions.map((position, index) => Math.max(0, afterValue * targets.get(position.key)! / 100 - values[index]));
  const totalGap = gaps.reduce((sum, gap) => sum + gap, 0);
  const budgetCents = Math.round(settings.budget * 100);
  let spentCents = 0;
  const rows = positions.map((position, index) => {
    const allocatedCents = Math.min(budgetCents - spentCents, Math.floor(budgetCents * gaps[index] / totalGap));
    const precision = position.assetType === "crypto" || settings.fractionalShares ? 1e8 : 1;
    const rawUnits = allocatedCents / 100 / position.priceEur! * precision;
    if (!Number.isSafeInteger(Math.floor(rawUnits))) throw new Error("Le nombre de fractions dépasse la précision disponible. Réduisez le versement.");
    let units = Math.floor(rawUnits), cost = Math.ceil(units / precision * position.priceEur! * 100);
    if (cost > allocatedCents) { units = Math.max(0, units - 1); cost = Math.ceil(units / precision * position.priceEur! * 100); }
    spentCents += cost;
    const after = values[index] + cost / 100;
    return { ...position, targetPercent: targets.get(position.key)!, beforeValue: values[index], beforePercent: beforeValue > 0 ? values[index] / beforeValue * 100 : 0,
      buyShares: units / precision, buyValue: cost / 100, afterValue: after, afterPercent: after / afterValue * 100 };
  });
  const remainingCash = (budgetCents - spentCents) / 100;
  return { rows, beforeValue, afterValue, invested: spentCents / 100, remainingCash, cashPercent: remainingCash / afterValue * 100 };
}

export const CONTRIBUTION_DEMO: ContributionPlanContext = {
  portfolioName: "Portefeuille de démonstration", notices: [],
  positions: [
    { key: "stock:DEMO-A", code: "DEMO-A", name: "Placement A", assetType: "stock", shares: 16, priceEur: 50, quoteDate: null, stale: false },
    { key: "stock:DEMO-B", code: "DEMO-B", name: "Placement B", assetType: "stock", shares: 10, priceEur: 20, quoteDate: null, stale: false },
  ],
  settings: { budget: 300, fractionalShares: false, targets: [{ key: "stock:DEMO-A", percent: 60 }, { key: "stock:DEMO-B", percent: 40 }] },
};

export function contributionPreview(context: ContributionPlanContext, draft: ContributionPlanDraft) {
  const parsed = readContributionDraft(draft, context.positions);
  const totalPercent = parsed.settings.targets.reduce((sum, target) => sum + target.percent, 0);
  let error = parsed.error, result: ContributionPlanResult | null = null;
  if (!error) try { result = calculateContributionPlan(context.positions, parsed.settings); }
  catch (failure) { error = failure instanceof Error ? failure.message : "Calcul indisponible."; }
  const guidance = !draft.budget.trim() ? "Commencez par le montant de votre versement."
    : Object.values(draft.targets).every(value => !value.trim()) ? "Choisissez « Reprendre la répartition actuelle » ou définissez vos pourcentages."
    : error;
  return { ...parsed, error, guidance, totalPercent, result, canSave: !parsed.error };
}
