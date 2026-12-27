import type { ImportedHolding } from "@folioma/shared-types";
import { explicitCurrency, parseImportedNumber } from "./currency.js";

// 12-character ISIN: 2 alpha country code + 10 alphanumeric
const ISIN_RE = /\b([A-Z]{2}[A-Z0-9]{10})\b/;

// Date patterns to strip before number extraction (DD/MM/YY or DD/MM/YYYY)
const DATE_RE = /\b\d{2}\/\d{2}\/\d{2,4}\b/g;

/**
 * French-format number regex:
 *   "7 051,44" → 7051.44  (space = thousands separator)
 *   "93,8500"  → 93.85    (comma = decimal separator)
 *   "44"       → 44
 *
 * Pattern: 1–3 digits, optionally followed by (space + 3 digits) groups,
 * optionally followed by comma + decimals.
 */
const FR_NUM_SRC = /\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?/.source;

// "482,311197 titre(s)GRAPHENE MANUFACT.GROUP" — Trade Republic quantity line
// Note: no space between titre(s) and the name in actual TR PDFs
const TITRE_RE = /^([\d,]+)\s+titre\(s\)(.*)/i;

function parseFr(s: string): number {
  return parseImportedNumber(s);
}

/** Extract all French-format numbers from a string (dates stripped first). */
function extractFrNums(text: string): number[] {
  const stripped = text.replace(DATE_RE, " ");
  const matches  = [...stripped.matchAll(new RegExp(FR_NUM_SRC, "g"))];
  return matches.map((m) => parseFr(m[0])).filter((n) => !isNaN(n) && n >= 0);
}

// ── Pattern A: Labeled format (Trade Republic) ──────────────────────
//
// Each holding is represented as:
//   "QTY titre(s) STOCK NAME"      ← line before the ISIN line
//   "ISIN : XXXXXXXXXXXX"          ← dedicated ISIN line
//   ...
//   "1,29"                         ← first number after ISIN = current price
//
// No PRU available → pruAvailable = false, currentPrice used as fallback.

function parseLabeled(text: string): ImportedHolding[] {
  const lines    = text.split(/\r?\n/);
  const holdings: ImportedHolding[] = [];

  for (let i = 0; i < lines.length; i++) {
    const isinMatch = lines[i].match(/ISIN\s*:\s*([A-Z]{2}[A-Z0-9]{10})/);
    if (!isinMatch) continue;

    const isin = isinMatch[1];

    // Search up to 5 lines back for "QTY titre(s)NAME"
    let quantity = 0;
    let name     = isin;
    for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
      const tm = lines[j].match(TITRE_RE);
      if (tm) {
        quantity = parseFr(tm[1]);
        // Name starts on the titre line; lines between j+1 and i-1 are name continuations
        const nameParts = [tm[2].trim()];
        for (let k = j + 1; k < i; k++) {
          const part = lines[k].trim();
          if (part) nameParts.push(part);
        }
        name = nameParts.filter(Boolean).join(" ") || isin;
        break;
      }
    }
    if (quantity <= 0) continue;

    // First non-zero number in the lines after the ISIN line = current price
    let currentPrice = 0;
    let costBasisCurrency: string | undefined;
    for (let j = i + 1; j < Math.min(lines.length, i + 10); j++) {
      const nums = extractFrNums(lines[j]);
      if (nums.length > 0 && nums[0] > 0) {
        currentPrice = nums[0];
        costBasisCurrency = explicitCurrency(lines[j]);
        break;
      }
    }

    holdings.push({
      isin,
      name,
      quantity,
      averageBuyIn: currentPrice,
      costBasisCurrency,
      assetType: "stock",
      pruAvailable: false,
    });
  }

  return holdings;
}

// ── Pattern B: Inline format ─────────────────────────────────────────
//
// Two sub-variants detected by whether the ISIN is in parentheses:
//
// B1 — Boursorama PDF: "QTY NAME (ISIN) * [F] PRICE VALUATION PCT PRU"
//   Quantity is the FIRST number on the line (before the name).
//   PRU is the LAST number after the ISIN.
//
// B2 — EasyBourse/Degiro PDF: "NAME ISIN QTY PRICE DATE VALUE PCT PRU PL"
//   Quantity is the first number AFTER the ISIN.
//   PRU is at position [4] after the ISIN.
//
// pruAvailable = true for both.

function parseInline(text: string): ImportedHolding[] {
  const lines    = text.split(/\r?\n/);
  const holdings: ImportedHolding[] = [];

  for (const line of lines) {
    const isinMatch = line.match(ISIN_RE);
    if (!isinMatch) continue;

    const isin      = isinMatch[1];
    const isinStart = isinMatch.index!;

    const beforeIsin = line.slice(0, isinStart).trim();
    const afterIsin  = line.slice(isinStart + 12);
    const numsAfter  = extractFrNums(afterIsin);

    let quantity: number;
    let name: string;
    let pru: number;

    if (beforeIsin.endsWith("(")) {
      // B1 — Boursorama: "QTY NAME (ISIN) * PRICE VALUATION PCT PRU"
      const qtyMatch = line.match(/^(\d{1,3}(?:\s\d{3})*(?:,\d+)?)\s/);
      quantity = qtyMatch ? parseFr(qtyMatch[1]) : NaN;
      name = beforeIsin
        .replace(/^\d{1,3}(?:\s\d{3})*(?:,\d+)?\s+/, "") // strip leading qty
        .replace(/\s*\($/, "")                              // strip trailing "("
        .trim() || isin;
      // Last number after ISIN = PRU
      pru = numsAfter.length > 0 ? numsAfter[numsAfter.length - 1] : NaN;
    } else {
      // B2 — EasyBourse/Degiro: "NAME ISIN QTY PRICE DATE VALUE PCT PRU PL"
      name     = beforeIsin.replace(/[\d,\s.]+$/, "").trim() || isin;
      quantity = numsAfter[0] ?? NaN;
      pru      = numsAfter.length >= 5 ? numsAfter[4] : NaN;
    }

    if (isNaN(quantity) || quantity <= 0) continue;

    holdings.push({
      isin,
      name,
      quantity,
      averageBuyIn: !isNaN(pru) && pru > 0 ? pru : 0,
      costBasisCurrency: explicitCurrency(afterIsin),
      assetType: "stock",
      pruAvailable: !isNaN(pru) && pru > 0,
    });
  }

  return holdings;
}

/**
 * Generic PDF text parser.
 *
 * Accepts the raw text extracted from a PDF (via pdf-parse on the backend)
 * and auto-detects the format:
 *
 * - **Labeled** (Trade Republic): ISIN appears on its own line as "ISIN : XXX"
 * - **Inline** (EasyBourse, Boursorama): ISIN appears inline on the data line
 *
 * The ISIN is used as the universal anchor. Numbers around it are extracted
 * using French number formatting rules (space = thousands, comma = decimal).
 */
export function parsePortfolioPdfText(text: string): ImportedHolding[] {
  // Presence of "ISIN :" (with colon) → labeled Trade Republic format
  if (/ISIN\s*:/.test(text)) {
    return parseLabeled(text);
  }
  return parseInline(text);
}
