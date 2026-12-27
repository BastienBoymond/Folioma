// Public issuer documents only; no account or database access.
import { ETF_CATALOG, parseEtfFee } from "@folioma/core";
import { fetchEtfDocument } from "../apps/backend/src/services/etf-download.js";
import pdf from "pdf-parse/lib/pdf-parse.js";
for (const entry of ETF_CATALOG) {
  try {
    const response = await fetchEtfDocument(fetch, entry.feeUrl, AbortSignal.timeout(15000));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = entry.feeFormat === "amundi-kid" ? (await pdf(Buffer.from(await response.arrayBuffer()))).text : await response.text();
    console.log(JSON.stringify({ isin: entry.isin, ...parseEtfFee(text, entry), sourceUrl: entry.feeUrl, checkedAt: new Date().toISOString() }));
  } catch (error) { process.exitCode = 1; console.log(JSON.stringify({ isin: entry.isin, error: error instanceof Error ? error.message : "Source indisponible" })); }
}
