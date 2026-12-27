import type { RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import {
  authenticateKey,
  type IntegrationPrincipal,
} from "../services/integration-access.service.js";
import {
  authenticateOAuth,
  mcpResource,
  READ_SCOPE,
  WRITE_SCOPE,
} from "../services/integration-oauth.service.js";
import type Provider from "oidc-provider";
declare global {
  namespace Express {
    interface Request {
      integration?: IntegrationPrincipal;
    }
  }
}
export const integrationAccountLimit = () =>
  rateLimit({
    windowMs: 60000,
    limit: 120,
    keyGenerator: (req) => String(req.integration!.userId),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: "Limite de 120 appels par minute atteinte pour ce compte.",
    },
  });
export const integrationCredentialLimit = () =>
  rateLimit({
    windowMs: 60000,
    limit: 60,
    keyGenerator: (req) => req.integration!.credentialId,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: "Limite de 60 appels par minute atteinte pour cette connexion.",
    },
  });
export function integrationAuth(
  kind: "key" | "oauth" | "key_or_oauth",
  provider?: Provider,
): RequestHandler {
  return async (req, res, next) => {
    const started = Date.now();
    res.setHeader("Cache-Control", "no-store");
    res.on("finish", () => {
      if (res.statusCode >= 400)
        console.warn("[Integrations] request_failed", {
          transport: kind,
          status: res.statusCode,
          durationMs: Date.now() - started,
        });
    });
    try {
      const header = req.headers.authorization;
      const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
      // The prefix selects the existing validator; it does not validate the key.
      // A refused credential must not fall back to another authentication method.
      const useKey =
        kind === "key" ||
        (kind === "key_or_oauth" && token.startsWith("folioma_"));
      req.integration = useKey
        ? await authenticateKey(token)
        : await authenticateOAuth(provider, token);
      next();
    } catch (error) {
      // Keep OAuth discovery available even when an API key is refused.
      // Consent still requires an explicit choice to grant the write scope.
      if (kind !== "key")
        res.setHeader(
          "WWW-Authenticate",
          `Bearer resource_metadata="${new URL(mcpResource).origin}/.well-known/oauth-protected-resource/mcp", scope="${READ_SCOPE} ${WRITE_SCOPE}"`,
        );
      next(error);
    }
  };
}
