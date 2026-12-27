import type { ImportedHolding } from "@folioma/shared-types";
import { explicitCurrencies, splitCsvRow, parseImportedNumber } from "./currency.js";

// Normalize a column header: lowercase, strip diacritics, trim
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

// Auto-detect CSV separator from the first line
function detectSep(firstLine: string): string {
  if (firstLine.includes(";")) return ";";
  if (firstLine.includes("\t")) return "\t";
  return ",";
}

// Parse French-format number: "1 234,56" → 1234.56, "93,850" → 93.85
function parseFr(s: string): number {
  return parseImportedNumber(s);
}

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{10}$/;

// Column name candidates (normalized, order = priority).
// Use short prefixes for accent-tolerant matching: files in Windows-1252 read
// as UTF-8 turn "é" into U+FFFD, so "Quantité" → "quantit\uFFFD". The prefix
// "quantit" still matches via String.includes().
const ISIN_COLS   = ["code isin", "isin", "code valeur", "code"];
const QTY_COLS    = ["quantit", "qty", "nombre de titres", "nombre", "anzahl", "parts", "nbre"];
const PRU_COLS    = ["prix moyen", "pru", "prix de revient", "prix revient", "cout moyen", "achat moyen", "kaufkurs", "einstandspreis", "average cost", "avg cost"];
const NAME_COLS   = ["valeur", "libelle", "nom", "name", "titre", "designation"];

function findCol(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Generic CSV portfolio parser.
 *
 * Supports any broker CSV that has a header row containing an ISIN column.
 * Auto-detects separator (;  ,  tab) and matches columns by name in French,
 * English, or German.
 *
 * Example brokers: EasyBourse, Boursorama, Degiro, Trade Republic CSV export.
 */
export function parsePortfolioCsv(text: string): ImportedHolding[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return [];

  const sep = detectSep(lines[0]);

  // Find the first row whose normalized columns contain an ISIN column name
  let headerIdx = -1;
  let headers: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], sep).map(norm);
    if (ISIN_COLS.some((c) => cols.some((col) => col.includes(c)))) {
      headerIdx = i;
      headers = cols;
      break;
    }
  }

  if (headerIdx === -1) return [];

  const isinIdx = findCol(headers, ISIN_COLS);
  const qtyIdx  = findCol(headers, QTY_COLS);
  const pruIdx  = findCol(headers, PRU_COLS);
  const nameIdx = findCol(headers, NAME_COLS);
  const rawHeaders = splitCsvRow(lines[headerIdx], sep);
  const purchaseCurrencyIdx = findCol(headers, ["devise du pru", "devise pru", "cost currency", "purchase currency"]);
  const currencyIdx = purchaseCurrencyIdx !== -1 ? purchaseCurrencyIdx : headers.findIndex((header) => ["devise", "currency", "wahrung"].includes(header));

  if (isinIdx === -1 || qtyIdx === -1) return [];

  const holdings: ImportedHolding[] = [];

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], sep);
    if (cols.length <= isinIdx) continue;

    const isin = (cols[isinIdx] ?? "").trim().replace(/"/g, "");
    if (!ISIN_RE.test(isin)) continue;

    const qty = parseFr((cols[qtyIdx] ?? "").trim());
    if (isNaN(qty) || qty <= 0) continue;

    const rawPru = pruIdx !== -1 ? (cols[pruIdx] ?? "").trim() : "";
    const pru    = rawPru ? parseFr(rawPru) : NaN;
    const name   = nameIdx !== -1 ? ((cols[nameIdx] ?? "").trim().replace(/"/g, "") || isin) : isin;

    const currencies = [rawPru, rawHeaders[pruIdx] ?? "", cols[currencyIdx] ?? ""].map(explicitCurrencies).find((values) => values.length > 0);
    holdings.push({
      isin,
      name,
      quantity: qty,
      averageBuyIn: !isNaN(pru) && pru > 0 ? pru : 0,
      costBasisCurrency: currencies?.length === 1 ? currencies[0] : undefined,
      assetType: "stock",
      pruAvailable: !isNaN(pru) && pru > 0,
    });
  }

  return holdings;
}
