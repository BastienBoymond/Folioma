import { recordActivation } from "./analytics.service.js";
import { eq, sql, and, asc } from "drizzle-orm";
import type { ManualAsset } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { manualAssets } from "../db/schema.js";
import { manualAssetKindSchema } from "../schemas/wealth.schema.js";

export function serializeManualAsset(row: typeof manualAssets.$inferSelect): ManualAsset {
  return { id: row.assetId, name: row.name, kind: manualAssetKindSchema.parse(row.kind), value: row.value, currency: row.currency, updatedAt: row.updatedAt.toISOString() };
}
export async function getManualAssets(userId: number): Promise<ManualAsset[]> {
  return (await db.select().from(manualAssets).where(eq(manualAssets.userId, userId)).orderBy(asc(manualAssets.id))).map(serializeManualAsset);
}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockAssetWrites(tx: Transaction) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('folioma_manual_assets_write'))`);
}
export async function writeManualAsset(tx: Transaction, userId: number, asset: ManualAsset): Promise<ManualAsset> {
  const [existing] = await tx.select({ id: manualAssets.id }).from(manualAssets)
    .where(and(eq(manualAssets.userId, userId), eq(manualAssets.assetId, asset.id)));
  const values = { name: asset.name, kind: asset.kind, value: asset.value, currency: asset.currency, updatedAt: new Date(asset.updatedAt) };
  if (existing) {
    const [row] = await tx.update(manualAssets).set(values).where(eq(manualAssets.id, existing.id)).returning();
    return serializeManualAsset(row);
  }
  // Allocate under the same transaction lock for API and sync writes; no nextval permissions.
  const ids = await tx.execute<{ id: number }>(sql`SELECT COALESCE(MAX(id), 0) + 1 AS id FROM manual_assets`);
  const [row] = await tx.insert(manualAssets).values({ id: ids.rows[0].id, userId, assetId: asset.id, ...values }).returning();
  await recordActivation(tx, userId);
  return serializeManualAsset(row);
}
