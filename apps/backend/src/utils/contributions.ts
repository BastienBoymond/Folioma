import { db } from "../db/index.js";
import { lockDomainWrites, recordContribution } from "../services/domain-write.service.js";
export async function trackContribution(portfolioId: number, deltaShares: number, costBasis: number, assetType: string | null | undefined, costBasisCurrency = "EUR"): Promise<void> {
  await db.transaction(async tx => { await lockDomainWrites(tx); await recordContribution(tx, portfolioId, deltaShares, costBasis, assetType, costBasisCurrency); });
}
