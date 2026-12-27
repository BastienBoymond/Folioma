import { randomUUID } from "node:crypto";
import Provider, {
  errors,
  type Adapter,
  type AdapterPayload,
  type Configuration,
} from "oidc-provider";
import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import { db } from "../db/index.js";
import {
  integrationCredentials,
  integrationOAuthStore,
  users,
} from "../db/schema.js";
import {
  allocateId,
  domainError,
  lockDomainWrites,
} from "./domain-write.service.js";
import {
  hashSecret,
  permissionSchema,
  requirePremium,
  touchCredential,
  verifyCredential,
} from "./integration-access.service.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getUserId } from "../utils/request.js";

export const READ_SCOPE = "folioma:read";
export const WRITE_SCOPE = "folioma:write";
export const mcpResource = `${config.INTEGRATIONS_ORIGIN}/mcp`;
export class PostgresOAuthAdapter implements Adapter {
  constructor(private readonly model: string) {}
  private key(id: string) {
    return hashSecret(`${this.model}:${id}`);
  }
  async upsert(
    id: string,
    payload: AdapterPayload,
    expiresIn?: number,
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const row = {
        model: this.model,
        storageKey: this.key(id),
        payload: { ...payload },
        grantId: payload.grantId ?? null,
        uid: payload.uid ?? null,
        userCode: payload.userCode ?? null,
        expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
      };
      await tx
        .insert(integrationOAuthStore)
        .values({ id: await allocateId(tx, "integration_oauth_store"), ...row })
        .onConflictDoUpdate({
          target: integrationOAuthStore.storageKey,
          set: row,
        });
    });
  }
  private async lookup(
    filter: ReturnType<typeof eq>,
  ): Promise<AdapterPayload | undefined> {
    const [row] = await db
      .select()
      .from(integrationOAuthStore)
      .where(
        and(
          eq(integrationOAuthStore.model, this.model),
          filter,
          or(
            isNull(integrationOAuthStore.expiresAt),
            gt(integrationOAuthStore.expiresAt, new Date()),
          ),
        ),
      );
    return row?.payload;
  }
  find(id: string) {
    return this.lookup(eq(integrationOAuthStore.storageKey, this.key(id)));
  }
  findByUid(uid: string) {
    return this.lookup(eq(integrationOAuthStore.uid, uid));
  }
  findByUserCode(code: string) {
    return this.lookup(eq(integrationOAuthStore.userCode, code));
  }
  async consume(id: string): Promise<void> {
    const consumed = await db
      .update(integrationOAuthStore)
      .set({
        payload: sql`${integrationOAuthStore.payload} || jsonb_build_object('consumed', floor(extract(epoch from now())))`,
      })
      .where(
        and(
          eq(integrationOAuthStore.storageKey, this.key(id)),
          sql`NOT (${integrationOAuthStore.payload} ? 'consumed')`,
        ),
      )
      .returning({ id: integrationOAuthStore.id });
    if (!consumed.length) {
      const row = await this.find(id);
      if (row?.grantId) await this.revokeByGrantId(row.grantId);
      throw new errors.InvalidGrant("grant already consumed");
    }
  }
  async destroy(id: string): Promise<void> {
    await db
      .delete(integrationOAuthStore)
      .where(eq(integrationOAuthStore.storageKey, this.key(id)));
  }
  async revokeByGrantId(id: string): Promise<void> {
    await db
      .delete(integrationOAuthStore)
      .where(
        or(
          eq(integrationOAuthStore.grantId, id),
          eq(integrationOAuthStore.storageKey, hashSecret(`Grant:${id}`)),
        ),
      );
    await db
      .update(integrationCredentials)
      .set({ revokedAt: new Date() })
      .where(eq(integrationCredentials.oauthGrantId, id));
  }
}
export function createIntegrationOAuth(): Provider | undefined {
  if (!config.OAUTH_JWKS && !config.OAUTH_COOKIE_KEYS) return undefined;
  if (
    !config.OAUTH_JWKS ||
    !config.OAUTH_COOKIE_KEYS ||
    config.OAUTH_COOKIE_KEYS.split(",").some((key) => key.length < 32)
  )
    throw new Error(
      "Configurez les clés de signature et des secrets de cookie OAuth d’au moins 32 caractères.",
    );
  const jwks: Configuration["jwks"] = JSON.parse(config.OAUTH_JWKS);
  const provider = new Provider(`${config.INTEGRATIONS_ORIGIN}/oauth`, {
    adapter: PostgresOAuthAdapter,
    jwks,
    cookies: {
      keys: config.OAUTH_COOKIE_KEYS.split(","),
      short: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.INTEGRATIONS_ORIGIN.startsWith("https:"),
      },
      long: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.INTEGRATIONS_ORIGIN.startsWith("https:"),
      },
    },
    features: {
      devInteractions: { enabled: false },
      registration: { enabled: true },
      revocation: { enabled: true },
      resourceIndicators: {
        enabled: true,
        defaultResource: () => mcpResource,
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx, resource) => {
          if (resource !== mcpResource) throw new errors.InvalidTarget();
          return {
            scope: `${READ_SCOPE} ${WRITE_SCOPE}`,
            audience: mcpResource,
            accessTokenFormat: "opaque",
            accessTokenTTL: 900,
          };
        },
      },
    },
    responseTypes: ["code"],
    scopes: ["openid", "offline_access", READ_SCOPE, WRITE_SCOPE],
    pkce: { required: () => true },
    ttl: {
      AccessToken: 900,
      AuthorizationCode: 60,
      Interaction: 600,
      RefreshToken: 30 * 86400,
      Grant: 30 * 86400,
      Session: 86400,
    },
    rotateRefreshToken: true,
    issueRefreshToken: (_ctx, client) =>
      client.grantTypeAllowed("refresh_token"),
    expiresWithSession: () => false,
    interactions: {
      url: (_ctx, interaction) =>
        `${config.INTEGRATIONS_ORIGIN}/oauth/interaction/${interaction.uid}`,
    },
    // Each new connection gets its own explicit permission selection.
    loadExistingGrant: async (ctx) => {
      const grantId: unknown = ctx.oidc.result?.consent?.grantId;
      return typeof grantId === "string"
        ? ctx.oidc.provider.Grant.find(grantId)
        : undefined;
    },
    findAccount: async (_ctx, id) => {
      const userId = Number(id);
      if (!Number.isSafeInteger(userId)) return undefined;
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(config.BILLING_ENABLED ? and(eq(users.id, userId), eq(users.tier, "paid")) : eq(users.id, userId));
      return user
        ? { accountId: id, claims: async () => ({ sub: id }) }
        : undefined;
    },
    renderError: async (ctx, out) => {
      ctx.type = "html";
      ctx.body = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Connexion Folioma</title><p>La connexion a échoué. Retournez dans votre assistant et recommencez.</p></html>`;
      console.warn("[OAuth] authorization_error", out.error);
    },
  });
  provider.proxy = true;
  provider.on("server_error", () => console.warn("[OAuth] server_error"));
  provider.on("grant.error", () => console.warn("[OAuth] grant_error"));
  return provider;
}
export async function authenticateOAuth(
  provider: Provider | undefined,
  secret: string,
) {
  if (!provider) domainError(503, "Connexion IA en cours de configuration.");
  const token = await provider.AccessToken.find(secret);
  if (
    !token ||
    token.isExpired ||
    token.aud !== mcpResource ||
    !token.scope?.split(" ").includes(READ_SCOPE)
  )
    domainError(401, "Jeton OAuth invalide.");
  const [row] = await db
    .select()
    .from(integrationCredentials)
    .where(
      and(
        eq(integrationCredentials.oauthGrantId, token.grantId),
        eq(integrationCredentials.kind, "oauth"),
      ),
    );
  const principal = await verifyCredential(row);
  if (String(principal.userId) !== token.accountId)
    domainError(401, "Jeton OAuth invalide.");
  if (!token.scope?.split(" ").includes(WRITE_SCOPE))
    principal.permission = "read";
  await touchCredential(principal.credentialId);
  return principal;
}

export function oauthInteractionRoutes(provider: Provider) {
  const router = Router();
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  router.get("/:uid", (req, res, next) => {
    if (!req.headers.authorization) {
      res.redirect(
        `${config.SITE_URL}/connect?request=${encodeURIComponent(req.params.uid as string)}`,
      );
      return;
    }
    next();
  });
  router.use(requireAuth);
  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.headers.origin !== new URL(config.SITE_URL).origin) {
      res.status(403).json({ error: "Origine de connexion invalide." });
      return;
    }
    next();
  });
  router.get("/:uid", async (req, res, next) => {
    try {
      const details = await provider.interactionDetails(req, res);
      if (details.uid !== req.params.uid)
        domainError(400, "Demande de connexion invalide.");
      const client = await provider.Client.find(
        String(details.params.client_id),
      );
      res.json({
        clientName: client?.clientName ?? "Assistant IA",
        writeRequested: String(details.params.scope)
          .split(" ")
          .includes(WRITE_SCOPE),
      });
    } catch (error) {
      next(error);
    }
  });
  router.post("/:uid", async (req, res, next) => {
    try {
      const { approved, permission } = z
        .object({
          approved: z.boolean(),
          permission: permissionSchema.default("read"),
        })
        .strict()
        .parse(req.body);
      const details = await provider.interactionDetails(req, res);
      if (details.uid !== req.params.uid)
        domainError(400, "Demande de connexion invalide.");
      if (!approved) {
        const redirectTo = await provider.interactionResult(req, res, {
          error: "access_denied",
          error_description: "Connexion refusée.",
        });
        res.json({ redirectTo });
        return;
      }
      const userId = getUserId(req);
      await requirePremium(userId);
      const requested = String(details.params.scope).split(" ");
      if (permission === "read_write" && !requested.includes(WRITE_SCOPE))
        domainError(400, "Cet assistant n’a pas demandé l’accès en écriture.");
      if (!requested.includes(READ_SCOPE))
        domainError(400, "L’assistant doit demander folioma:read.");
      const clientId = String(details.params.client_id);
      const client = await provider.Client.find(clientId);
      const grant = new provider.Grant({ accountId: String(userId), clientId });
      grant.addOIDCScope(
        requested.filter((scope) =>
          [
            "openid",
            "offline_access",
            READ_SCOPE,
            ...(permission === "read_write" ? [WRITE_SCOPE] : []),
          ].includes(scope),
        ),
      );
      grant.addResourceScope(
        mcpResource,
        permission === "read_write"
          ? `${READ_SCOPE} ${WRITE_SCOPE}`
          : READ_SCOPE,
      );
      if (permission === "read") {
        grant.rejectResourceScope(mcpResource, WRITE_SCOPE);
        grant.rejectOIDCScope(WRITE_SCOPE);
      }
      const grantId = await grant.save();
      await db.transaction(async (tx) => {
        await lockDomainWrites(tx);
        await requirePremium(userId, tx);
        // Reconnecting this assistant replaces its previous permissions, including
        // already issued access tokens. Other assistants and API keys are untouched.
        const previous = await tx
          .update(integrationCredentials)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(integrationCredentials.userId, userId),
              eq(integrationCredentials.oauthClientId, clientId),
              isNull(integrationCredentials.revokedAt),
            ),
          )
          .returning({ grantId: integrationCredentials.oauthGrantId });
        const grants = previous.flatMap((row) =>
          row.grantId ? [row.grantId] : [],
        );
        if (grants.length)
          await tx.delete(integrationOAuthStore).where(
            or(
              inArray(integrationOAuthStore.grantId, grants),
              inArray(
                integrationOAuthStore.storageKey,
                grants.map((id) => hashSecret(`Grant:${id}`)),
              ),
            ),
          );
        await tx
          .insert(integrationCredentials)
          .values({
            id: await allocateId(tx, "integration_credentials"),
            credentialId: randomUUID(),
            userId,
            kind: "oauth",
            name: (client?.clientName ?? "Assistant IA").slice(0, 100),
            permission,
            oauthGrantId: grantId,
            oauthClientId: clientId,
            expiresAt: new Date(Date.now() + 30 * 86400000),
          });
      });
      const redirectTo = await provider.interactionResult(
        req,
        res,
        { login: { accountId: String(userId) }, consent: { grantId } },
        { mergeWithLastSubmission: false },
      );
      res.json({ redirectTo });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
