import { analyticsRoutes, adminAnalyticsRoutes } from "./routes/analytics.routes.js";
import { adminUsersRoutes } from "./routes/admin-users.routes.js";
import express from "express";
import { createEtfCompositionRoutes } from "./routes/etf-compositions.routes.js";
import { createPremiumAnalysisRoutes } from "./routes/premium-analysis.routes.js";
import { createContributionPlanRoutes } from "./routes/contribution-plans.routes.js";
import { wealthRoutes } from "./routes/wealth.routes.js";
import cors from "cors";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { config } from "./config.js";
import { swaggerDocument } from "./swagger.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { authRoutes } from "./routes/auth.routes.js";
import { portfolioRoutes } from "./routes/portfolio.routes.js";
import { historyRoutes } from "./routes/history.routes.js";
import { quotesRoutes } from "./routes/quotes.routes.js";
import { instrumentsRoutes } from "./routes/instruments.routes.js";
import { stripeRouter, stripeWebhook } from "./routes/stripe.routes.js";
import { syncRoutes } from "./routes/sync.routes.js";
import { articlesRoutes } from "./routes/articles.routes.js";
import { dividendRoutes } from "./routes/dividend.routes.js";
import { earnRoutes } from "./routes/earn.routes.js";
import { shareRoutes } from "./routes/share.routes.js";
import { exchangeRatesRoutes } from "./routes/exchange-rates.routes.js";
import { goalsRoutes } from "./routes/goals.routes.js";
import { contributionsRoutes } from "./routes/contributions.routes.js";
import { bankImportRoutes } from "./routes/bank-import.routes.js";
import { benchmarkRoutes } from "./routes/benchmark.routes.js";
import { sectorRoutes } from "./routes/sector.routes.js";
import { createIntegrationManagementRoutes, createIntegrationApiRoutes } from "./routes/integrations.routes.js";
import { createIntegrationOAuth, mcpResource, oauthInteractionRoutes, READ_SCOPE, WRITE_SCOPE } from "./services/integration-oauth.service.js";
import { integrationAuth, integrationAccountLimit, integrationCredentialLimit } from "./middleware/integration.middleware.js";
import { createMcpRoutes } from "./routes/mcp.routes.js";

export function createApp() {
  const app = express();

  // Trust the reverse proxy (Caddy, nginx…)
  app.set("trust proxy", 1);

  // Stripe webhook needs raw body — must come BEFORE express.json()
  if (config.BILLING_ENABLED) app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhook);

  const allowedOrigins =
    config.CORS_ORIGIN === "*"
      ? "*"
      : config.CORS_ORIGIN.split(",").map((o) => o.trim());
  const analyticsOrigins = config.ANALYTICS_ORIGINS.split(",").map(origin => origin.trim());

  app.use(
    cors((req, callback) => callback(null, {
      origin: req.url.startsWith("/oauth/interaction/") ? new URL(config.SITE_URL).origin : req.url.startsWith("/api/analytics/") ? analyticsOrigins : allowedOrigins,
      credentials: req.url.startsWith("/oauth/interaction/"),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "MCP-Protocol-Version", "Mcp-Method", "Mcp-Name", "Mcp-Session-Id"],
      exposedHeaders: ["WWW-Authenticate", "Retry-After"],
    }))
  );

  const oauth = createIntegrationOAuth();
  // oidc-provider must read its own registration and token request bodies.
  if (oauth) {
    // RFC 8414 path discovery and the origin-level fallback used by 2025 clients.
    app.get(["/.well-known/oauth-authorization-server/oauth", "/.well-known/oauth-authorization-server"], (req, res) => {
      req.url = "/.well-known/oauth-authorization-server";
      req.originalUrl = `/oauth${req.url}`;
      void oauth.callback()(req, res);
    });
    app.use("/oauth/interaction", express.json(), oauthInteractionRoutes(oauth));
    app.use("/oauth", rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false }), oauth.callback());
  }
  app.use(express.json());
  const accountLimit = integrationAccountLimit();
  const credentialLimit = integrationCredentialLimit();
  app.use("/api/integrations", createIntegrationManagementRoutes(oauth ? mcpResource : null));
  app.use("/api/v1", integrationAuth("key"), accountLimit, credentialLimit, createIntegrationApiRoutes());
  app.use("/mcp", integrationAuth("key_or_oauth", oauth), accountLimit, credentialLimit, createMcpRoutes());
  app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"], (_req, res) => {
    res.json({ resource: mcpResource, authorization_servers: [`${config.INTEGRATIONS_ORIGIN}/oauth`], scopes_supported: [READ_SCOPE, WRITE_SCOPE], bearer_methods_supported: ["header"] });
  });

  // Rate limiting on auth routes: 10 requests per minute per IP
  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { error: "Trop de tentatives, réessayez dans une minute" },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Routes
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/admin/analytics", adminAnalyticsRoutes);
  app.use("/api/admin/users", adminUsersRoutes);
  app.use("/api/auth", authLimiter, authRoutes);
  app.use("/api/portfolios", portfolioRoutes);
  app.use("/api/wealth", wealthRoutes);
  app.use("/api/history", historyRoutes);
  app.use("/api/quotes", quotesRoutes);
  app.use("/api/instruments", instrumentsRoutes);
  app.use("/api/etf-compositions", createEtfCompositionRoutes());
  app.use("/api/contribution-plans", createContributionPlanRoutes());
  app.use("/api/premium-analysis", createPremiumAnalysisRoutes());
  app.use("/api/stripe", stripeRouter);
  app.use("/api/sync", syncRoutes);
  app.use("/api/articles", articlesRoutes);
  app.use("/api/dividends", dividendRoutes);
  app.use("/api/earn", earnRoutes);
  app.use("/api/share", shareRoutes);
  app.use("/api/exchange-rates", exchangeRatesRoutes);
  app.use("/api/goals", goalsRoutes);
  app.use("/api/contributions", contributionsRoutes);
  app.use("/api/bank-import", bankImportRoutes);
  app.use("/api/benchmarks", benchmarkRoutes);
  app.use("/api/sectors", sectorRoutes);

  // Swagger UI
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Stripe redirect pages
  app.get("/success", (_req, res) => {
    res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Folioma — Paiement réussi</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #0d1117; color: #ecf0f1; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { text-align: center; max-width: 400px; padding: 40px; }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 24px; margin-bottom: 8px; }
    p { color: #8b949e; font-size: 14px; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🎉</div>
    <h1>Bienvenue dans Folioma Premium !</h1>
    <p>Votre paiement a été confirmé. Vous pouvez fermer cet onglet et retourner sur Folioma pour profiter de toutes les fonctionnalités Premium.</p>
  </div>
</body>
</html>`);
  });

  app.get("/cancel", (_req, res) => {
    res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Folioma — Paiement annulé</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #0d1117; color: #ecf0f1; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { text-align: center; max-width: 400px; padding: 40px; }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 24px; margin-bottom: 8px; }
    p { color: #8b949e; font-size: 14px; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">↩️</div>
    <h1>Paiement annulé</h1>
    <p>Pas de souci ! Vous pouvez fermer cet onglet et revenir quand vous le souhaitez. Votre portefeuille gratuit reste disponible.</p>
  </div>
</body>
</html>`);
  });

  // Global error handler (must be last)
  app.use(errorMiddleware);

  return app;
}
