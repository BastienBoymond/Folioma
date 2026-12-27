import { config } from "../config.js";
import { hasPremiumAccess } from "./premium-access.service.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { z } from "zod";
import type {
  IntegrationCredential,
  IntegrationPermission,
  IntegrationSettings,
} from "@folioma/shared-types";
import { db } from "../db/index.js";
import {
  integrationActivity,
  integrationCredentials,
  integrationOAuthStore,
  integrationOperations,
  users,
  portfolios,
  portfolioStocks,
  portfolioGoals,
} from "../db/schema.js";
import {
  serializeGoal,
  serializeHolding,
  serializePortfolio,
} from "./integration-read.service.js";
import {
  allocateId,
  domainError,
  executeDomainMutation,
  lockDomainWrites,
  mutationSchemas,
  type DomainTransaction,
  type MutationAction,
} from "./domain-write.service.js";

export type AccessRow = typeof integrationCredentials.$inferSelect;
export interface IntegrationPrincipal {
  userId: number;
  credentialId: string;
  permission: IntegrationPermission;
  name: string;
}
export const permissionSchema = z.enum(["read", "read_write"]);
export const createKeySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    permission: permissionSchema.default("read"),
    expiresInDays: z.number().int().min(1).max(365).default(90),
  })
  .strict();
export const hashSecret = (value: string): string =>
  createHash("sha256").update(value).digest("hex");
export function serializeCredential(row: AccessRow): IntegrationCredential {
  return {
    id: row.credentialId,
    kind: row.kind,
    name: row.name,
    permission: row.permission,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}
export async function requirePremium(
  userId: number,
  executor: DomainTransaction | typeof db = db,
): Promise<void> {
  const [user] = await executor
    .select({ tier: users.tier })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) domainError(401, "Identifiants invalides.");
  if (!hasPremiumAccess(user.tier))
    domainError(403, "Abonnement premium requis pour les intégrations.");
}
export async function verifyCredential(
  row: AccessRow | undefined,
  executor: DomainTransaction | typeof db = db,
): Promise<IntegrationPrincipal> {
  if (!row || row.revokedAt || row.expiresAt.getTime() <= Date.now())
    domainError(401, "Accès expiré ou révoqué.");
  await requirePremium(row.userId, executor);
  return {
    userId: row.userId,
    credentialId: row.credentialId,
    permission: row.permission,
    name: row.name,
  };
}
export async function authenticateKey(
  secret: string,
): Promise<IntegrationPrincipal> {
  if (!/^folioma_[a-f0-9]{64}$/.test(secret))
    domainError(401, "Clé API invalide.");
  const [row] = await db
    .select()
    .from(integrationCredentials)
    .where(
      and(
        eq(integrationCredentials.tokenHash, hashSecret(secret)),
        eq(integrationCredentials.kind, "key"),
      ),
    );
  const principal = await verifyCredential(row);
  await touchCredential(principal.credentialId);
  return principal;
}
export async function touchCredential(id: string): Promise<void> {
  await db
    .update(integrationCredentials)
    .set({ lastUsedAt: new Date() })
    .where(eq(integrationCredentials.credentialId, id));
}
export async function recheckIntegrationPermission(
  principal: IntegrationPrincipal,
  write: boolean,
): Promise<void> {
  const [row] = await db
    .select()
    .from(integrationCredentials)
    .where(eq(integrationCredentials.credentialId, principal.credentialId));
  const current = await verifyCredential(row);
  if (current.userId !== principal.userId)
    domainError(401, "Identifiants invalides.");
  if (
    write &&
    (principal.permission !== "read_write" ||
      current.permission !== "read_write")
  )
    domainError(403, "Cette connexion est en lecture seule.");
}
export async function createKey(userId: number, input: unknown) {
  const data = createKeySchema.parse(input);
  const secret = `folioma_${randomBytes(32).toString("hex")}`;
  const row = await db.transaction(async (tx) => {
    await requirePremium(userId, tx);
    const [created] = await tx
      .insert(integrationCredentials)
      .values({
        id: await allocateId(tx, "integration_credentials"),
        credentialId: randomUUID(),
        userId,
        kind: "key",
        name: data.name,
        permission: data.permission,
        tokenHash: hashSecret(secret),
        prefix: secret.slice(0, 16),
        expiresAt: new Date(Date.now() + data.expiresInDays * 86400000),
      })
      .returning();
    return created;
  });
  return { credential: serializeCredential(row), secret };
}
export async function integrationSettings(
  userId: number,
  mcpUrl: string | null,
): Promise<IntegrationSettings> {
  const [user] = await db
    .select({ tier: users.tier })
    .from(users)
    .where(eq(users.id, userId));
  const credentials = await db
    .select()
    .from(integrationCredentials)
    .where(eq(integrationCredentials.userId, userId))
    .orderBy(desc(integrationCredentials.createdAt));
  const activity = await db
    .select()
    .from(integrationActivity)
    .where(eq(integrationActivity.userId, userId))
    .orderBy(desc(integrationActivity.id))
    .limit(50);
  return {
    premium: hasPremiumAccess(user?.tier),
    mcpUrl,
    apiUrl: `${config.INTEGRATIONS_ORIGIN}/api/v1`,
    credentials: credentials.map(serializeCredential),
    activity: activity.map((row) => ({
      id: String(row.id),
      credentialName: row.credentialName,
      action: row.action,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
export async function revokeCredential(
  userId: number,
  credentialId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDomainWrites(tx);
    const [row] = await tx
      .update(integrationCredentials)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(integrationCredentials.userId, userId),
          eq(integrationCredentials.credentialId, credentialId),
        ),
      )
      .returning();
    if (!row) domainError(404, "Connexion introuvable.");
    if (row.oauthGrantId)
      await tx
        .delete(integrationOAuthStore)
        .where(
          or(
            eq(integrationOAuthStore.grantId, row.oauthGrantId),
            eq(
              integrationOAuthStore.storageKey,
              hashSecret(`Grant:${row.oauthGrantId}`),
            ),
          ),
        );
  });
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
export async function externalMutation(
  principal: IntegrationPrincipal,
  action: MutationAction,
  input: unknown,
  requestKey: unknown,
) {
  if (principal.permission !== "read_write")
    domainError(403, "Cette connexion est en lecture seule.");
  const key = z
    .string()
    .min(1)
    .max(128)
    .regex(/^[\w.:-]+$/)
    .parse(requestKey);
  const parsed = mutationSchemas[action].parse(input);
  const requestHash = hashSecret(canonical({ action, input: parsed }));
  return db.transaction(async (tx) => {
    await lockDomainWrites(tx);
    const [credential] = await tx
      .select()
      .from(integrationCredentials)
      .where(eq(integrationCredentials.credentialId, principal.credentialId));
    const current = await verifyCredential(credential, tx);
    if (current.permission !== "read_write")
      domainError(403, "Cette connexion est en lecture seule.");
    await tx
      .delete(integrationOperations)
      .where(lt(integrationOperations.expiresAt, new Date()));
    const [previous] = await tx
      .select()
      .from(integrationOperations)
      .where(
        and(
          eq(integrationOperations.credentialId, current.credentialId),
          eq(integrationOperations.requestKey, key),
        ),
      );
    if (previous) {
      if (previous.requestHash !== requestHash)
        domainError(
          409,
          "Cet identifiant de requête a déjà été utilisé avec un autre contenu.",
        );
      return { status: previous.status, body: previous.response };
    }
    const result = await executeDomainMutation(
      tx,
      current.userId,
      action,
      parsed,
    );
    // The public API returns stable DTOs, without persistence-only account IDs.
    if (
      action === "create_portfolio" ||
      action === "rename_portfolio" ||
      action === "set_active_portfolio"
    )
      result.body = serializePortfolio(
        result.body as typeof portfolios.$inferSelect,
      );
    if (action === "add_holding" || action === "update_holding")
      result.body = serializeHolding(
        result.body as typeof portfolioStocks.$inferSelect,
      );
    if (action === "set_goal")
      result.body = serializeGoal(
        result.body as typeof portfolioGoals.$inferSelect,
      );
    await tx
      .insert(integrationActivity)
      .values({
        id: await allocateId(tx, "integration_activity"),
        userId: current.userId,
        credentialId: current.credentialId,
        credentialName: current.name,
        action,
      });
    await tx
      .insert(integrationOperations)
      .values({
        id: await allocateId(tx, "integration_operations"),
        credentialId: current.credentialId,
        requestKey: key,
        requestHash,
        status: result.status,
        response: result.body,
        expiresAt: new Date(Date.now() + 86400000),
      });
    return result;
  });
}
