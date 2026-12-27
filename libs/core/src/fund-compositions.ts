import type { CompositionEstimate, CompositionSource, FundComposition, FundConstituent } from "@folioma/shared-types";
import { companyByAmundiName, companyByIsharesSecurity, companyByIsin, validSecurityIsin } from "./company-identities.js";

export interface EtfSourceDefinition {
  isin: string;
  documentIsin: string;
  format: "amundi-pdf" | "ishares-csv" | "ssga-xlsx";
  index?: "MSCI WORLD" | "S&P 500" | "NASDAQ 100 NOTIONAL NET TOTAL RETURN" | "MSCI AC ASIA PACIFIC EX JAPAN";
  source: CompositionSource;
}

function amundi(isin: string, index: EtfSourceDefinition["index"], documentIsin = isin): EtfSourceDefinition {
  return { isin, documentIsin, format: "amundi-pdf", index, source: {
    name: `Amundi · principales entreprises de l’indice ${index}`,
    url: `https://www.amundietf.fr/pdfDocuments/monthly-factsheet/${documentIsin}/FRA/FRA/RETAIL/ETF`, basis: "index", cadence: "monthly",
  } };
}
function ishares(isin: string, product: string, fileName: string): EtfSourceDefinition {
  return { isin, documentIsin: isin, format: "ishares-csv", source: {
    name: "iShares · composition du fonds", basis: "fund", cadence: "daily",
    url: `https://www.ishares.com/ch/professionals/en/products/${product}/1495092304805.ajax?fileType=csv&fileName=${fileName}_holdings&dataType=fund`,
  } };
}
export const ETF_SOURCES: readonly EtfSourceDefinition[] = [
  amundi("FR001400U5Q4", "MSCI WORLD"), amundi("LU1681043599", "MSCI WORLD"), amundi("FR0011871128", "S&P 500"),
  ishares("IE00B4L5Y983", "251882/ishares-msci-world-ucits-etf-acc-fund", "SWDA"),
  ishares("IE00B5BMR087", "253743/ishares-sp-500-b-ucits-etf-acc-fund", "CSSPX"),
  // WPEA follows this exact index. Read the published INDEX weights, never DCAM's physical basket.
  amundi("IE0002XZSHO1", "MSCI WORLD", "FR001400U5Q4"),
  ishares("IE00B53SZB19", "253741/ishares-nasdaq-100-ucits-etf", "CNDX"),
  ishares("IE00BKM4GZ66", "264659/ishares-msci-emerging-markets-imi-ucits-etf", "EIMI"),
  ishares("IE00B4K48X80", "251861/ishares-msci-europe-ucits-etf-acc-fund", "SMEA"),
  ishares("IE00B1YZSC51", "251860/ishares-core-msci-europe-ucits-etf", "IMEU"),
  ishares("IE00B6R52259", "251850/ishares-msci-acwi-ucits-etf", "SSAC"),
  amundi("FR0011871110", "NASDAQ 100 NOTIONAL NET TOTAL RETURN"),
  amundi("FR001400ZGR7", "NASDAQ 100 NOTIONAL NET TOTAL RETURN"),
  amundi("FR0011869312", "MSCI AC ASIA PACIFIC EX JAPAN"),
  amundi("FR0014003N93", "MSCI WORLD"),
  { isin: "IE00BFY0GT14", documentIsin: "IE00BFY0GT14", format: "ssga-xlsx", source: {
    name: "State Street SPDR · composition du fonds", basis: "fund", cadence: "daily",
    url: "https://www.ssga.com/library-content/products/fund-data/etfs/emea/holdings-daily-emea-en-sppw-gy.xlsx",
  } },
];

// Explicitly verified benchmarks; a similar fund name is not enough to use a reference.
const WORLD_REFERENCE: CompositionEstimate = { referenceIsin: "IE00B4L5Y983", referenceName: "iShares Core MSCI World", benchmark: "MSCI WORLD" };
const NASDAQ_REFERENCE: CompositionEstimate = { referenceIsin: "IE00B53SZB19", referenceName: "iShares Nasdaq 100", benchmark: "NASDAQ 100" };
export const ETF_ESTIMATE_REFERENCES: Readonly<Record<string, CompositionEstimate>> = {
  FR001400U5Q4: WORLD_REFERENCE,
  LU1681043599: WORLD_REFERENCE,
  IE0002XZSHO1: WORLD_REFERENCE,
  FR0014003N93: { ...WORLD_REFERENCE, note: "Répartition des entreprises uniquement. La couverture de change en euros de cette part n’est pas modélisée." },
  FR0011871128: { referenceIsin: "IE00B5BMR087", referenceName: "iShares Core S&P 500", benchmark: "S&P 500" },
  FR0011871110: NASDAQ_REFERENCE,
  FR001400ZGR7: NASDAQ_REFERENCE,
};

function date(year: number, month: number, day: number): string {
  const value = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  if (value !== `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`) throw new Error("Date de composition invalide");
  return value;
}

function result(definition: EtfSourceDefinition, asOf: string, holdings: FundConstituent[], otherWeight: number): FundComposition {
  const sum = holdings.reduce((total, holding) => total + holding.weight, 0);
  if (!holdings.length || !Number.isFinite(sum) || sum <= 0 || sum > 1.005 || !Number.isFinite(otherWeight) || Math.abs(otherWeight) > 1.005 || holdings.some(item => !Number.isFinite(item.weight) || item.weight < 0 || item.weight > 1)) throw new Error("Pondérations de composition invalides");
  return { isin: definition.isin, status: "available", asOf, fetchedAt: null, source: definition.source, holdings, otherWeight };
}

export function parseAmundiComposition(text: string, definition: EtfSourceDefinition): FundComposition {
  const normalized = text.replace(/\u00a0|\u202f/g, " ");
  const reportingDate = normalized.slice(0, 500).match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  const reference = normalized.match(/^[ \t]*Indice de référence[ \t]*:?[ \t]*(?:\r?\n[ \t]*)?(?:100[ \t]*%[ \t]*)?([^\r\n]+)/im)?.[1]?.trim().toUpperCase();
  if (!reportingDate || !normalized.includes(definition.documentIsin) || reference !== definition.index) throw new Error("Identité du document ou de l’indice non vérifiée");
  const section = normalized.split(/Principales lignes de l['’]indice\s*\(source\s*:\s*Amundi\)/i)[1]?.split(/\bTotal\s*(?=\d)/)[0];
  const total = normalized.match(/Principales lignes de l['’]indice[\s\S]*?\bTotal\s*(\d+(?:[.,]\d+)?)\s*%/i);
  if (!section || !total) throw new Error("Composition de l’indice absente");
  const holdings: FundConstituent[] = [];
  for (const line of section.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
    if (/^% d['’]actifs \(indice\)$/i.test(line)) continue;
    const match = line.match(/^(.+?)(\d+(?:[.,]\d+)?)\s*%$/);
    if (!match || !/[A-Za-z]/.test(match[1])) throw new Error("Ligne de composition non reconnue");
    const name = match[1].trim(), company = companyByAmundiName(name);
    holdings.push({ companyId: company ? `issuer:${company.id}` : `amundi:${definition.documentIsin}:${name}`, name: company?.name ?? name,
      identity: company ? "verified" : "unresolved", weight: Number(match[2].replace(",", ".")) / 100 });
  }
  const publishedTotal = Number(total[1].replace(",", ".")) / 100;
  if (Math.abs(holdings.reduce((sum, row) => sum + row.weight, 0) - publishedTotal) > 0.0006) throw new Error("Total de composition incohérent");
  return result(definition, date(Number(reportingDate[3]), Number(reportingDate[2]), Number(reportingDate[1])), holdings, 0);
}

/** Decoded worksheet cells; workbook I/O stays in the backend adapter. */
export function parseSpdrComposition(rows: readonly (readonly string[])[], definition: EtfSourceDefinition): FundComposition {
  if (rows.find(row => row[0] === "ISIN:")?.[1] !== definition.isin) throw new Error("La composition SPDR ne correspond pas à la part attendue");
  const rawDate = rows.find(row => row[0] === "Holdings As Of:")?.[1];
  const match = rawDate?.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  const month = match ? ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(match[2].toLowerCase()) + 1 : 0;
  const headerIndex = rows.findIndex(row => row[0] === "ISIN" && row.includes("Percent of Fund"));
  if (!match || !month || headerIndex < 0) throw new Error("En-tête SPDR non reconnu");
  const header = rows[headerIndex];
  for (const key of ["Security Name", "Trade Country Name", "Sector Classification"]) if (!header.includes(key)) throw new Error("Colonnes SPDR absentes");
  const holdings: FundConstituent[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row.some(Boolean)) continue;
    if (row[0]?.startsWith("Marketing communication") && row.slice(1).every(value => !value)) break;
    const value = (key: string) => row[header.indexOf(key)]?.trim() ?? "";
    const isin = value("ISIN"), rawWeight = value("Percent of Fund"), name = value("Security Name"), sector = value("Sector Classification");
    // Futures/cash without equity identifiers remain in the unexplained residual.
    // Never infer their weight from a notional market value or assign it to a company.
    if (isin === "Unassigned" && (rawWeight === "-" || rawWeight === "0" || rawWeight === "0.0")) continue;
    if (!/^-?\d+(\.\d+)?$/.test(rawWeight) || !name) throw new Error("Ligne SPDR invalide");
    const weight = Number(rawWeight) / 100;
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new Error("Pondération SPDR invalide");
    if (isin === "Unassigned" || sector === "Unassigned") continue;
    if (!validSecurityIsin(isin)) throw new Error("ISIN SPDR invalide");
    const company = companyByIsin(isin);
    holdings.push({ companyId: company ? `issuer:${company.id}` : `isin:${isin}`, name: company?.name ?? name,
      weight, identity: "verified", sector, country: value("Trade Country Name") || undefined });
  }
  return result(definition, date(Number(match[3]), month, Number(match[1])), holdings, 0);
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (character === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) { row.push(field); field = ""; }
    else if (character === "\n" && !quoted) { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += character;
  }
  if (quoted) throw new Error("Fichier CSV incomplet");
  if (field || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

export function isharesDetailsUrl(definition: EtfSourceDefinition, asOf: string): string {
  if (definition.format !== "ishares-csv" || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error("Source détaillée iShares invalide");
  return `${definition.source.url.split("?")[0]}?tab=all&fileType=json&asOfDate=${asOf.replace(/-/g, "")}`;
}

function csvNumber(value: string): number {
  const normalized = value.replace(/[,’'\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(normalized) || !Number.isFinite(Number(normalized))) throw new Error("Valeur iShares invalide");
  return Number(normalized);
}

interface IsharesDetail { isin: string; weight: number }

function detailsKey(fields: string[], marketValue: number, shares: number): string {
  return JSON.stringify([...fields, Math.round(marketValue * 100), Math.round(shares * 100)]);
}

function isharesDetails(text: string, typeColumn: boolean): Map<string, IsharesDetail[]> {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== "object" || !("aaData" in data) || !Array.isArray(data.aaData)) throw new Error("Données détaillées iShares absentes");
  const details = new Map<string, IsharesDetail[]>(), offset = typeColumn ? 1 : 0;
  for (const row of data.aaData as unknown[]) {
    if (!Array.isArray(row) || row.length !== 13 + offset) throw new Error("Colonnes détaillées iShares non reconnues");
    const string = (index: number): string => {
      const value: unknown = row[index];
      if (typeof value !== "string") throw new Error("Identifiant détaillé iShares invalide");
      return value.trim();
    };
    const number = (index: number): number => {
      const value: unknown = row[index];
      if (!value || typeof value !== "object" || !("raw" in value) || typeof value.raw !== "number" || !Number.isFinite(value.raw)) throw new Error("Poids détaillé iShares invalide");
      return value.raw;
    };
    // The issuer abbreviates some CSV names differently. Match the listing and published amounts, never a fuzzy name.
    if (!string(1)) throw new Error("Libellé détaillé iShares absent");
    const key = detailsKey([string(0), string(2 + offset), string(3 + offset), string(10 + offset), string(11 + offset), string(12 + offset)], number(4 + offset), number(7 + offset));
    const item = { isin: string(8 + offset), weight: number(5 + offset) / 100 };
    const previous = details.get(key);
    if (previous && previous.some(other => other.isin !== item.isin || other.weight !== item.weight)) throw new Error("Identité détaillée iShares ambiguë");
    if (previous) previous.push(item); else details.set(key, [item]);
  }
  return details;
}

export function parseIsharesComposition(text: string, definition: EtfSourceDefinition, detailsText?: string): FundComposition {
  const rows = csvRows(text.replace(/^\uFEFF/, ""));
  const rawDate = rows.find(row => row[0] === "Fund Holdings as of")?.[1];
  const match = rawDate?.match(/^(\d{1,2})\/([A-Za-z]+)\/(\d{4})$/);
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const month = match ? months.indexOf(match[2].slice(0, 3).toLowerCase()) + 1 : 0;
  const headerIndex = rows.findIndex(row => row.includes("Weight (%)") && row.includes("Asset Class"));
  if (!match || !month || headerIndex < 0) throw new Error("En-tête iShares non reconnu");
  const header = rows[headerIndex];
  for (const required of ["Ticker", "Name", "Sector", "Location", "Exchange"]) if (!header.includes(required)) throw new Error("Identifiants iShares absents");
  const details = detailsText === undefined ? undefined : isharesDetails(detailsText, header.includes("Type"));
  const holdings: FundConstituent[] = []; let otherWeight = 0;
  for (const row of rows.slice(headerIndex + 1)) {
    if (row.length === 1 && !row[0].trim()) continue;
    if (row.length !== header.length) throw new Error("Ligne iShares incomplète");
    const value = (key: string) => row[header.indexOf(key)]?.trim() ?? "";
    const rawWeight = value("Weight (%)");
    if (!/^-?\d+(\.\d+)?$/.test(rawWeight)) throw new Error("Pondération iShares invalide");
    let weight = Number(rawWeight) / 100, isin = value("ISIN");
    if (details) {
      const key = detailsKey(["Ticker", "Sector", "Asset Class", "Location", "Exchange", "Market Currency"].map(value), csvNumber(value("Market Value")), csvNumber(value("Shares")));
      const candidates = details.get(key), detail = candidates?.pop();
      // Every row must reconcile with the dated CSV before accepting identifiers or extra precision.
      if (!detail || Math.abs(detail.weight - weight) > .000050001 || (isin && isin !== "-" && detail.isin !== isin)) throw new Error("Les exports iShares ne correspondent pas à la même composition");
      if (!candidates?.length) details.delete(key);
      weight = detail.weight;
      isin = detail.isin;
    }
    if (value("Asset Class") !== "Equity") { otherWeight += weight; continue; }
    if (weight < 0) throw new Error("Exposition vendeuse non prise en charge");
    const ticker = value("Ticker"), name = value("Name"), exchange = value("Exchange"), location = value("Location");
    if (!ticker || !name || !exchange || !location) throw new Error("Identité iShares incomplète");
    const identified = validSecurityIsin(isin);
    if (isin && isin !== "-" && !identified) throw new Error("ISIN de composition invalide");
    const company = identified ? companyByIsin(isin) : companyByIsharesSecurity(ticker, name, exchange, location);
    holdings.push({ companyId: company ? `issuer:${company.id}` : identified ? `isin:${isin}` : `ishares:${JSON.stringify([location, exchange, ticker, name])}`,
      name: company?.name ?? name, weight, identity: company || identified ? "verified" : "unresolved",
      sector: value("Sector") === "-" ? undefined : value("Sector"), country: location === "-" ? undefined : location });
  }
  if (details?.size) throw new Error("Export détaillé iShares incomplet ou différent");
  const composition = result(definition, date(Number(match[3]), month, Number(match[1])), holdings, otherWeight);
  if (details) composition.source = { ...definition.source, detailsUrl: isharesDetailsUrl(definition, composition.asOf!) };
  return composition;
}
