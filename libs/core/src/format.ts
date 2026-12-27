const fmtEuro = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatEuro(value: number): string {
  if (!Number.isFinite(value)) return "Indisponible";
  return `${fmtEuro.format(value)} €`;
}

export function formatChange(value: number, pct: number): string {
  if (!Number.isFinite(value) || !Number.isFinite(pct)) return "Indisponible";
  const sign = value >= 0 ? "+" : "";
  return `${sign}${fmtEuro.format(value)} € (${sign}${pct.toFixed(2)}%)`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "Indisponible";
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}
