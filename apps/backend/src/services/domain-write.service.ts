import { recordActivation } from "./analytics.service.js";
import { allocateId } from "../db/ids.js";
export { allocateId } from "../db/ids.js";
import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { convertCurrency } from "@folioma/core";
import { db } from "../db/index.js";
import {
  contributionRecords,
  manualAssets,
  portfolioGoals,
  portfolios,
  portfolioStocks,
  users,
} from "../db/schema.js";
import {
  addStockSchema,
  createPortfolioSchema,
  updateStockSchema,
} from "../schemas/portfolio.schema.js";
import {
  manualAssetInputSchema,
  manualAssetPatchSchema,
} from "../schemas/wealth.schema.js";
import { getRates } from "./market-data.service.js";
import { hasPremiumAccess } from "./premium-access.service.js";
import {
  lockAssetWrites,
  serializeManualAsset,
  writeManualAsset,
} from "./wealth.service.js";

export type DomainTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
export interface MutationResult {
  status: number;
  body: unknown;
}
export function domainError(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}
export const idSchema = z
  .union([z.string().regex(/^[1-9]\d*$/), z.number()])
  .transform(Number)
  .refine(
    (value) => Number.isInteger(value) && value > 0 && value <= 2147483647,
    "Identifiant invalide.",
  );
const amount = z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const goalInputSchema = z
  .object({
    monthlyContributionStocks: amount,
    monthlyContributionCrypto: amount,
    targetAmountStocks: amount.nullish(),
    targetAmountCrypto: amount.nullish(),
    targetDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (v) =>
          Number.isFinite(Date.parse(v)) &&
          new Date(v).toISOString().slice(0, 10) === v,
        "Date invalide",
      )
      .nullish(),
    annualRateOverrideStocks: z.number().finite().min(-100).nullish(),
    annualRateOverrideCrypto: z.number().finite().min(-100).nullish(),
  })
  .strict();
export const mutationSchemas = {
  create_portfolio: createPortfolioSchema.strict(),
  rename_portfolio: createPortfolioSchema
    .extend({ portfolioId: idSchema })
    .strict(),
  delete_portfolio: z.object({ portfolioId: idSchema }).strict(),
  set_active_portfolio: z.object({ portfolioId: idSchema }).strict(),
  add_holding: addStockSchema.extend({ portfolioId: idSchema }).strict(),
  update_holding: z
    .object({
      portfolioId: idSchema,
      holdingId: z.string().min(1),
      changes: updateStockSchema,
    })
    .strict(),
  remove_holding: z
    .object({ portfolioId: idSchema, holdingId: z.string().min(1) })
    .strict(),
  set_goal: z.object({ portfolioId: idSchema, goal: goalInputSchema }).strict(),
  delete_goal: z.object({ portfolioId: idSchema }).strict(),
  create_manual_asset: manualAssetInputSchema.strict(),
  update_manual_asset: z
    .object({ assetId: z.string().uuid(), changes: manualAssetPatchSchema })
    .strict(),
  delete_manual_asset: z.object({ assetId: z.string().uuid() }).strict(),
};
export type MutationAction = keyof typeof mutationSchemas;

export async function lockDomainWrites(tx: DomainTransaction): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('folioma_portfolio_write'))`,
  );
}
export async function ownedPortfolio(
  userId: number,
  portfolioId: number,
  executor: DomainTransaction | typeof db = db,
) {
  const [portfolio] = await executor
    .select()
    .from(portfolios)
    .where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, userId)));
  if (!portfolio) domainError(404, "Portefeuille introuvable.");
  return portfolio;
}

export async function recordContribution(
  tx: DomainTransaction,
  portfolioId: number,
  shares: number,
  cost: number,
  assetType: string | null | undefined,
  currency = "EUR",
): Promise<void> {
  if (shares <= 0) return;
  const rates = currency === "EUR" ? { EUR: 1 } : (await getRates()).rates;
  const value = convertCurrency(shares * cost, currency, "EUR", rates);
  if (!Number.isFinite(value))
    domainError(503, "Versement non enregistré : taux de change indisponible.");
  const now = new Date();
  const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [existing] = await tx
    .select()
    .from(contributionRecords)
    .where(
      and(
        eq(contributionRecords.portfolioId, portfolioId),
        eq(contributionRecords.yearMonth, yearMonth),
      ),
    );
  if (existing?.isManualOverride) return;
  const [goal] = await tx
    .select()
    .from(portfolioGoals)
    .where(eq(portfolioGoals.portfolioId, portfolioId));
  const amountStocks =
    (existing?.amountStocks ?? 0) + (assetType === "crypto" ? 0 : value);
  const amountCrypto =
    (existing?.amountCrypto ?? 0) + (assetType === "crypto" ? value : 0);
  const values = {
    amountStocks,
    amountCrypto,
    met:
      !!goal &&
      amountStocks + amountCrypto >=
        goal.monthlyContributionStocks + goal.monthlyContributionCrypto,
    updatedAt: now,
  };
  if (existing)
    await tx
      .update(contributionRecords)
      .set(values)
      .where(eq(contributionRecords.id, existing.id));
  else
    await tx
      .insert(contributionRecords)
      .values({
        id: await allocateId(tx, "contribution_records"),
        portfolioId,
        yearMonth,
        ...values,
      });
}

export async function executeDomainMutation(
  tx: DomainTransaction,
  userId: number,
  action: MutationAction,
  input: unknown,
): Promise<MutationResult> {
  const parsed = mutationSchemas[action].parse(input);
  if ("portfolioId" in parsed)
    await ownedPortfolio(userId, parsed.portfolioId, tx);
  const ok = (body: unknown, status = 200): MutationResult => ({
    body,
    status,
  });
  switch (action) {
    case "create_portfolio": {
      const data = mutationSchemas.create_portfolio.parse(input);
      const owned = await tx
        .select()
        .from(portfolios)
        .where(eq(portfolios.userId, userId));
      const [user] = await tx.select().from(users).where(eq(users.id, userId));
      if (!user) domainError(401, "Session invalide.");
      if (!hasPremiumAccess(user.tier) && owned.length >= 1)
        domainError(403, "Abonnement premium requis.");
      const [row] = await tx
        .insert(portfolios)
        .values({
          id: await allocateId(tx, "portfolios"),
          userId,
          name: data.name,
          isActive: owned.length === 0,
        })
        .returning();
      return ok(row, 201);
    }
    case "rename_portfolio": {
      const data = mutationSchemas.rename_portfolio.parse(input);
      const [row] = await tx
        .update(portfolios)
        .set({ name: data.name, updatedAt: new Date() })
        .where(eq(portfolios.id, data.portfolioId))
        .returning();
      return ok(row);
    }
    case "delete_portfolio": {
      const data = mutationSchemas.delete_portfolio.parse(input);
      const owned = await tx
        .select()
        .from(portfolios)
        .where(eq(portfolios.userId, userId))
        .orderBy(asc(portfolios.id));
      if (owned.length <= 1)
        domainError(409, "Conservez au moins un portefeuille.");
      await tx.delete(portfolios).where(eq(portfolios.id, data.portfolioId));
      if (owned.find((p) => p.id === data.portfolioId)?.isActive)
        await tx
          .update(portfolios)
          .set({ isActive: true })
          .where(
            eq(portfolios.id, owned.find((p) => p.id !== data.portfolioId)!.id),
          );
      return ok({ ok: true });
    }
    case "set_active_portfolio": {
      const data = mutationSchemas.set_active_portfolio.parse(input);
      await tx
        .update(portfolios)
        .set({ isActive: false })
        .where(eq(portfolios.userId, userId));
      const [row] = await tx
        .update(portfolios)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(portfolios.id, data.portfolioId))
        .returning();
      return ok(row);
    }
    case "add_holding": {
      const data = mutationSchemas.add_holding.parse(input);
      const [row] = await tx
        .insert(portfolioStocks)
        .values({
          ...data,
          id: randomUUID(),
          costBasisCurrency: data.costBasisCurrency ?? "EUR",
        })
        .returning();
      await recordContribution(
        tx,
        data.portfolioId,
        data.shares,
        data.costBasis,
        data.assetType,
        row.costBasisCurrency,
      );
      await recordActivation(tx, userId);
      return ok(row, 201);
    }
    case "update_holding": {
      const data = mutationSchemas.update_holding.parse(input);
      const filter = and(
        eq(portfolioStocks.id, data.holdingId),
        eq(portfolioStocks.portfolioId, data.portfolioId),
      );
      const [before] = await tx.select().from(portfolioStocks).where(filter);
      if (!before) domainError(404, "Position introuvable.");
      if (
        before.costBasisCurrency !== "EUR" &&
        data.changes.costBasis !== undefined &&
        data.changes.costBasisCurrency === undefined
      )
        domainError(
          400,
          "Précisez la devise du prix de revient pour modifier cette position.",
        );
      const [row] = await tx
        .update(portfolioStocks)
        .set(data.changes)
        .where(filter)
        .returning();
      await recordContribution(
        tx,
        data.portfolioId,
        row.shares - before.shares,
        row.costBasis,
        row.assetType,
        row.costBasisCurrency,
      );
      return ok(row);
    }
    case "remove_holding": {
      const data = mutationSchemas.remove_holding.parse(input);
      const rows = await tx
        .delete(portfolioStocks)
        .where(
          and(
            eq(portfolioStocks.id, data.holdingId),
            eq(portfolioStocks.portfolioId, data.portfolioId),
          ),
        )
        .returning();
      if (!rows.length) domainError(404, "Position introuvable.");
      return ok({ ok: true });
    }
    case "set_goal": {
      const { portfolioId, goal } = mutationSchemas.set_goal.parse(input);
      const [existing] = await tx
        .select()
        .from(portfolioGoals)
        .where(eq(portfolioGoals.portfolioId, portfolioId));
      const values = {
        ...goal,
        targetAmountStocks: goal.targetAmountStocks ?? null,
        targetAmountCrypto: goal.targetAmountCrypto ?? null,
        targetDate: goal.targetDate ?? null,
        annualRateOverrideStocks: goal.annualRateOverrideStocks ?? null,
        annualRateOverrideCrypto: goal.annualRateOverrideCrypto ?? null,
        updatedAt: new Date(),
      };
      const rows = existing
        ? await tx
            .update(portfolioGoals)
            .set(values)
            .where(eq(portfolioGoals.id, existing.id))
            .returning()
        : await tx
            .insert(portfolioGoals)
            .values({
              id: await allocateId(tx, "portfolio_goals"),
              portfolioId,
              ...values,
            })
            .returning();
      return ok(rows[0], existing ? 200 : 201);
    }
    case "delete_goal": {
      const { portfolioId } = mutationSchemas.delete_goal.parse(input);
      await tx
        .delete(portfolioGoals)
        .where(eq(portfolioGoals.portfolioId, portfolioId));
      return ok({ ok: true });
    }
    case "create_manual_asset": {
      await lockAssetWrites(tx);
      const data = mutationSchemas.create_manual_asset.parse(input);
      return ok(
        await writeManualAsset(tx, userId, {
          ...data,
          id: randomUUID(),
          updatedAt: new Date().toISOString(),
        }),
        201,
      );
    }
    case "update_manual_asset": {
      await lockAssetWrites(tx);
      const data = mutationSchemas.update_manual_asset.parse(input);
      const [row] = await tx
        .update(manualAssets)
        .set({ ...data.changes, updatedAt: new Date() })
        .where(
          and(
            eq(manualAssets.userId, userId),
            eq(manualAssets.assetId, data.assetId),
          ),
        )
        .returning();
      if (!row) domainError(404, "Actif introuvable.");
      return ok(serializeManualAsset(row));
    }
    case "delete_manual_asset": {
      await lockAssetWrites(tx);
      const data = mutationSchemas.delete_manual_asset.parse(input);
      const rows = await tx
        .delete(manualAssets)
        .where(
          and(
            eq(manualAssets.userId, userId),
            eq(manualAssets.assetId, data.assetId),
          ),
        )
        .returning();
      if (!rows.length) domainError(404, "Actif introuvable.");
      return ok({ ok: true });
    }
  }
}
export async function mutateDomain(
  userId: number,
  action: MutationAction,
  input: unknown,
): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    await lockDomainWrites(tx);
    return executeDomainMutation(tx, userId, action, input);
  });
}
