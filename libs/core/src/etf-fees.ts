import type { EtfCatalogEntry, EtfFee } from "@folioma/shared-types";
import { ETF_SOURCES } from "./fund-compositions.js";

const funds = [
  ["FR001400U5Q4", "Amundi PEA Monde · DCAM", "MSCI World"],
  ["LU1681043599", "Amundi MSCI World Swap · CW8", "MSCI World"],
  ["FR0011871128", "Amundi PEA S&P 500", "S&P 500"],
  ["IE00B4L5Y983", "iShares Core MSCI World", "MSCI World"],
  ["IE00B5BMR087", "iShares Core S&P 500", "S&P 500"],
  ["IE0002XZSHO1", "iShares MSCI World Swap PEA · WPEA", "MSCI World"],
  ["IE00B53SZB19", "iShares Nasdaq 100", "Nasdaq 100"],
  ["IE00BKM4GZ66", "iShares Core MSCI Emerging Markets IMI", "MSCI Emerging Markets IMI"],
  ["IE00B4K48X80", "iShares Core MSCI Europe · capitalisation", "MSCI Europe"],
  ["IE00B1YZSC51", "iShares Core MSCI Europe · distribution", "MSCI Europe"],
  ["IE00B6R52259", "iShares MSCI ACWI", "MSCI ACWI"],
  ["FR0011871110", "Amundi PEA Nasdaq-100", "Nasdaq 100"],
  ["FR001400ZGR7", "Amundi PEA Nasdaq-100 S", "Nasdaq 100"],
  ["IE00BFY0GT14", "State Street SPDR MSCI World", "MSCI World"],
  ["FR0011869312", "Amundi PEA Asie Pacifique hors Japon", "MSCI AC Asia Pacific ex Japan"],
  ["FR0014003N93", "Amundi MSCI World Swap II · couvert EUR", "MSCI World · couvert EUR"],
  ["FR0014010HV4", "Amundi MSCI World ×2 · LWLD", "MSCI World · levier ×2 quotidien"],
] as const;
export const ETF_CATALOG: readonly EtfCatalogEntry[] = funds.map(([isin, name, benchmark]) => {
  const source = ETF_SOURCES.find(item => item.isin === isin)!;
  if (isin === "IE00BFY0GT14") return { isin, name, benchmark, feeFormat: "ssga-html", feeUrl: "https://www.ssga.com/fr/en_gb/intermediary/etfs/state-street-spdr-msci-world-ucits-etf-acc-sppw-gy" };
  const ishares = isin.startsWith("IE");
  return { isin, name, benchmark, ...(isin === "FR0014010HV4" ? { compositionLimitation: "leveraged" as const } : {}), feeFormat: ishares ? "ishares-html" : "amundi-kid",
    feeUrl: !ishares ? `https://www.amundietf.fr/pdfDocuments/kid-priips/${isin}/FRA/FRA`
      : isin === "IE0002XZSHO1" ? "https://www.ishares.com/ch/professionals/en/products/335178/ishares-msci-world-swap-pea-ucits-etf"
      : source.source.url.split("/149509")[0] };
});

export const ETF_FEES_METHOD = "Estimation annuelle : valeur actuelle en euros × taux publié, à encours constant. Ces frais sont déjà intégrés dans la valeur du fonds : ce montant n’est pas une facture ni un prélèvement supplémentaire. Hors courtage, frais d’enveloppe, fiscalité, spreads et coûts de transaction ou de swap non compris dans le taux publié. Les taux manquants ne valent jamais zéro.";
export const ETF_COMPARISON_METHOD = "Les ETF sont regroupés par indice. Les parts couvertes en euros et les ETF à levier sont comparés séparément. Les ETF peuvent différer par leur réplication, distribution, liquidité et éligibilité au PEA. Le taux seul ne mesure pas leur performance ni le coût total d’un changement.";

export function parseEtfFee(document: string, entry: EtfCatalogEntry): Pick<EtfFee, "rate" | "metric" | "documentDate"> {
  const text = document.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
  // The ISIN must identify this exact share class in the product facts/header.
  const identity = entry.feeFormat !== "amundi-kid" ? text.match(/\bISIN\s+([A-Z]{2}[A-Z0-9]{9}\d)\b/)?.[1] : text.slice(0,1800).match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\s*-\s*Devise/)?.[1];
  if (identity !== entry.isin) throw new Error("La source ne correspond pas à la part attendue.");
  const pattern = entry.feeFormat === "ishares-html" ? /Total Expense Ratio\s+(\d+(?:[.,]\d+)?)\s*%/g
    : entry.feeFormat === "ssga-html" ? /\bTER\s+(\d+(?:[.,]\d+)?)\s*%/g
    : /Frais de gestion et autres (?:coûts|frais) administratifs ou d[’']exploitation\s+(\d+(?:[.,]\d+)?)\s*%/g;
  const matches = [...text.matchAll(pattern)];
  // State Street repeats the same TER in its hero and share-class facts.
  const consistentSpdr = entry.feeFormat === "ssga-html" && matches.length > 0 && matches.every(match => Number(match[1].replace(",", ".")) === Number(matches[0][1].replace(",", ".")));
  if (matches.length !== 1 && !consistentSpdr) throw new Error("Taux de frais absent ou ambigu.");
  const rate = Number(matches[0][1].replace(",", ".")) / 100;
  if (!Number.isFinite(rate) || rate < 0 || rate > .05) throw new Error("Taux de frais invalide.");
  const date = text.match(/(?:Date de production[^:]{0,80}:|Ce document a été publié le)\s*(\d{2})\/(\d{2})\/(\d{4})/);
  const documentDate = date ? `${date[3]}-${date[2]}-${date[1]}` : null;
  if (documentDate && new Date(documentDate).toISOString().slice(0,10) !== documentDate) throw new Error("Date de frais invalide.");
  if (entry.feeFormat === "amundi-kid" && !documentDate) throw new Error("Date du document absente.");
  return { rate, documentDate, metric: entry.feeFormat !== "amundi-kid" ? "TER" : "Frais de gestion et autres coûts administratifs ou d’exploitation" };
}
