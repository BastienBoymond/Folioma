// Read-only smoke check: no account, database writes or provider credentials.
import { ETF_ESTIMATE_REFERENCES, ETF_SOURCES, isharesDetailsUrl, parseAmundiComposition, parseIsharesComposition, parseSpdrComposition } from "@folioma/core";
import { readEtfWorkbook } from "../apps/backend/src/services/etf-workbook.js";
import { fetchEtfDocument } from "../apps/backend/src/services/etf-download.js";
import pdf from "pdf-parse/lib/pdf-parse.js";

const documents = new Map<string, Promise<Uint8Array>>();
const results = [];
for (const definition of ETF_SOURCES) results.push(await (async () => {
  try {
    let document = documents.get(definition.source.url);
    if (!document) {
      document = (async () => {
        const response = await fetchEtfDocument(fetch, definition.source.url, AbortSignal.timeout(15000));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return new Uint8Array(await response.arrayBuffer());
      })();
      documents.set(definition.source.url, document);
    }
    const bytes = await document;
    const text = definition.format === "amundi-pdf" ? (await pdf(Buffer.from(bytes))).text : definition.format === "ishares-csv" ? new TextDecoder().decode(bytes) : "";
    let composition = definition.format === "ssga-xlsx" ? parseSpdrComposition(await readEtfWorkbook(bytes), definition) : definition.format === "amundi-pdf" ? parseAmundiComposition(text, definition) : parseIsharesComposition(text, definition);
    const csvWeight = composition.holdings.reduce((sum, holding) => sum + holding.weight, 0);
    const csvIdentified = composition.holdings.filter(holding => holding.identity === "verified").length;
    let detailsError: string | undefined;
    if (definition.format === "ishares-csv") {
      try {
        const response = await fetchEtfDocument(fetch, isharesDetailsUrl(definition, composition.asOf!), AbortSignal.timeout(15000));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        composition = parseIsharesComposition(text, definition, await response.text());
      } catch (error) {
        process.exitCode = 1;
        detailsError = error instanceof Error ? error.message : String(error);
      }
    }
    return { isin: definition.isin, asOf: composition.asOf, securities: composition.holdings.length,
      publishedWeight: Number(composition.holdings.reduce((sum, holding) => sum + holding.weight, 0).toFixed(6)),
      verifiedSecurities: composition.holdings.filter(holding => holding.identity === "verified").length,
      csvWeight: Number(csvWeight.toFixed(6)), csvIdentified, otherWeight: composition.otherWeight, detailsError, source: composition.source };
  } catch (error) {
    process.exitCode = 1;
    return { isin: definition.isin, error: error instanceof Error ? error.message : String(error), source: definition.source };
  }
})());
const estimates = Object.entries(ETF_ESTIMATE_REFERENCES).map(([isin, reference]) => {
  const published = results.find(row => row.isin === isin);
  const detailed = results.find(row => row.isin === reference.referenceIsin);
  return { isin, reference, publishedWeight: published?.publishedWeight ?? null, estimatedWeight: detailed?.publishedWeight ?? null,
    asOf: detailed?.asOf ?? null, source: detailed?.source ?? null };
});
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), results, estimates }, null, 2));
