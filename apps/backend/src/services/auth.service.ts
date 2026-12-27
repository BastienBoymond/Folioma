import { executeDomainMutation, lockDomainWrites } from "./domain-write.service.js";
import { allocateId } from "../db/ids.js";
import { recordAnalyticsSignup, updateAnalyticsIdentity, isAnalyticsAdmin } from "./analytics.service.js";
import type { AnalyticsContext } from "@folioma/shared-types";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { db, nextId } from "../db/index.js";
import { users, refreshTokens, portfolios, type User } from "../db/schema.js";
import { config } from "../config.js";
import { effectiveTier } from "./premium-access.service.js";
import type { AuthPayload } from "../middleware/auth.middleware.js";

const ACCESS_TOKEN_EXPIRY = "15m";

function signAccessToken(user: Pick<User, "id" | "email" | "tier">): string {
  const payload: AuthPayload = {
    userId: user.id.toString(),
    email: user.email,
    tier: effectiveTier(user.tier),
  };
  return jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY as string & jwt.SignOptions["expiresIn"],
  });
}

function generateRefreshToken(): string {
  return crypto.randomBytes(64).toString("hex");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createTokens(
  user: Pick<User, "id" | "email" | "tier">,
  deviceLabel?: string | null,
) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);

  await db.transaction(async tx => {
    const id = config.ANALYTICS_ENABLED ? await allocateId(tx, "refresh_tokens") : await nextId("refresh_tokens");
    await tx.insert(refreshTokens).values({ id, userId: user.id, tokenHash, deviceLabel: deviceLabel ?? null });
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    expiresIn: 900,
    user: { id: user.id, email: user.email, tier: effectiveTier(user.tier), isAdmin: isAnalyticsAdmin(user.email), billingEnabled: config.BILLING_ENABLED },
  };
}

export async function register(
  email: string,
  password: string,
  deviceLabel?: string,
  analytics?: AnalyticsContext,
  userAgent?: string,
) {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  if (existing) {
    throw Object.assign(new Error("Email déjà utilisé"), { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.transaction(async tx => {
    await lockDomainWrites(tx);
    const id = config.ANALYTICS_ENABLED ? await allocateId(tx, "users") : await nextId("users");
    const [created] = await tx.insert(users).values({ id, email: email.toLowerCase(), passwordHash })
      .returning({ id: users.id, email: users.email, tier: users.tier });
    await executeDomainMutation(tx, created.id, "create_portfolio", { name: "Mon portefeuille" });
    await recordAnalyticsSignup(tx, created.id, created.email, analytics, userAgent);
    return created;
  });

  return createTokens(user, deviceLabel);
}

export async function login(
  email: string,
  password: string,
  deviceLabel?: string,
  analytics?: AnalyticsContext,
  userAgent?: string,
) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  if (!user || !user.passwordHash) {
    throw Object.assign(new Error("Identifiants incorrects"), { status: 401 });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw Object.assign(new Error("Identifiants incorrects"), { status: 401 });
  }

  await updateAnalyticsIdentity(user.id, analytics, userAgent);
  return createTokens(user, deviceLabel);
}

export async function googleAuth(idToken: string, deviceLabel?: string, analytics?: AnalyticsContext, userAgent?: string) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`,
  );
  if (!res.ok) {
    throw Object.assign(new Error("Token Google invalide"), { status: 401 });
  }

  const payload = (await res.json()) as { sub: string; email: string };
  const { sub: googleId, email } = payload;

  if (config.GOOGLE_CLIENT_IDS.length > 0) {
    const { aud } = payload as { aud: string; sub: string; email: string };
    if (!config.GOOGLE_CLIENT_IDS.includes(aud)) {
      throw Object.assign(new Error("Token Google invalide"), { status: 401 });
    }
  }

  // Try to find by googleId
  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.googleId, googleId))
    .limit(1);

  if (!user) {
    // Try by email
    [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    if (user) {
      await db.update(users).set({ googleId }).where(eq(users.id, user.id));
    } else {
      user = await db.transaction(async tx => {
        await lockDomainWrites(tx);
        const newId = config.ANALYTICS_ENABLED ? await allocateId(tx, "users") : await nextId("users");
        const [created] = await tx.insert(users).values({ id: newId, email: email.toLowerCase(), googleId }).returning();
        await executeDomainMutation(tx, created.id, "create_portfolio", { name: "Mon portefeuille" });
        await recordAnalyticsSignup(tx, created.id, created.email, analytics, userAgent);
        return created;
      });
    }
  }

  await updateAnalyticsIdentity(user.id, analytics, userAgent);
  return createTokens(user, deviceLabel);
}

export async function refreshAccessToken(rawToken: string) {
  const hash = hashToken(rawToken);

  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, hash))
    .limit(1);

  if (!row) {
    throw Object.assign(new Error("Refresh token invalide"), { status: 401 });
  }

  // Delete the used token (rotation)
  await db.delete(refreshTokens).where(eq(refreshTokens.id, row.id));

  // Get the user
  const [user] = await db
    .select({ id: users.id, email: users.email, tier: users.tier })
    .from(users)
    .where(eq(users.id, row.userId))
    .limit(1);

  if (!user) {
    throw Object.assign(new Error("Utilisateur introuvable"), { status: 401 });
  }

  // Reuse device label from the old token
  return createTokens(user, row.deviceLabel);
}

export async function logout(userId: string, rawRefreshToken?: string) {
  const uid = parseInt(userId);
  if (rawRefreshToken) {
    // Delete only this device's token
    const hash = hashToken(rawRefreshToken);
    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.tokenHash, hash));
  } else {
    // No token provided → logout everywhere
    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, uid));
  }
}

export async function getMe(userId: string) {
  const [user] = await db
    .select({ id: users.id, email: users.email, tier: users.tier })
    .from(users)
    .where(eq(users.id, parseInt(userId)))
    .limit(1);

  if (!user) {
    throw Object.assign(new Error("Utilisateur introuvable"), { status: 404 });
  }
  return { ...user, tier: effectiveTier(user.tier), isAdmin: isAnalyticsAdmin(user.email), billingEnabled: config.BILLING_ENABLED };
}
