import { Router, type Request, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getUserId } from "../utils/request.js";
import {
  createKey,
  externalMutation,
  integrationSettings,
  revokeCredential,
} from "../services/integration-access.service.js";
import {
  readActions,
  readIntegration,
  searchIntegrationInstruments,
  type ReadAction,
} from "../services/integration-read.service.js";
import type { MutationAction } from "../services/domain-write.service.js";

export function createIntegrationManagementRoutes(mcpUrl: string | null) {
  const router = Router();
  router.use(requireAuth);
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: 60,
      keyGenerator: (req) => req.user!.userId,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get("/", async (req, res, next) => {
    try {
      res.json(await integrationSettings(getUserId(req), mcpUrl));
    } catch (error) {
      next(error);
    }
  });
  router.post("/keys", async (req, res, next) => {
    try {
      res.status(201).json(await createKey(getUserId(req), req.body));
    } catch (error) {
      next(error);
    }
  });
  router.delete("/credentials/:id", async (req, res, next) => {
    try {
      await revokeCredential(getUserId(req), req.params.id as string);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
export function createIntegrationApiRoutes() {
  const router = Router();
  const read =
    (action: ReadAction): RequestHandler =>
    async (req, res, next) => {
      try {
        res.json(
          await readIntegration(req.integration!.userId, action, {
            ...req.query,
            ...(req.params.id ? { portfolioId: req.params.id } : {}),
          }),
        );
      } catch (error) {
        next(error);
      }
    };
  const write =
    (
      action: MutationAction,
      input: (req: Request) => unknown,
    ): RequestHandler =>
    async (req, res, next) => {
      try {
        const result = await externalMutation(
          req.integration!,
          action,
          input(req),
          req.headers["idempotency-key"],
        );
        res.status(result.status).json(result.body);
      } catch (error) {
        next(error);
      }
    };
  router.get("/portfolios", read("portfolios"));
  router.get("/portfolios/:id", read("portfolio"));
  for (const action of readActions.filter((action) =>
    [
      "holdings",
      "allocation",
      "history",
      "dividends",
      "contributions",
      "goal",
    ].includes(action),
  ))
    router.get(`/portfolios/:id/${action}`, read(action));
  router.get("/wealth", read("wealth"));
  router.get("/wealth/assets", read("assets"));
  router.get("/instruments/search", async (req, res, next) => {
    try {
      res.json(await searchIntegrationInstruments(req.query));
    } catch (error) {
      next(error);
    }
  });
  router.post(
    "/portfolios",
    write("create_portfolio", (req) => req.body),
  );
  router.patch(
    "/portfolios/:id",
    write("rename_portfolio", (req) => ({
      ...req.body,
      portfolioId: req.params.id,
    })),
  );
  router.delete(
    "/portfolios/:id",
    write("delete_portfolio", (req) => ({ portfolioId: req.params.id })),
  );
  router.post(
    "/portfolios/:id/holdings",
    write("add_holding", (req) => ({
      ...req.body,
      portfolioId: req.params.id,
    })),
  );
  router.patch(
    "/portfolios/:id/holdings/:holdingId",
    write("update_holding", (req) => ({
      portfolioId: req.params.id,
      holdingId: req.params.holdingId,
      changes: req.body,
    })),
  );
  router.delete(
    "/portfolios/:id/holdings/:holdingId",
    write("remove_holding", (req) => ({
      portfolioId: req.params.id,
      holdingId: req.params.holdingId,
    })),
  );
  router.put(
    "/portfolios/:id/goal",
    write("set_goal", (req) => ({
      portfolioId: req.params.id,
      goal: req.body,
    })),
  );
  router.delete(
    "/portfolios/:id/goal",
    write("delete_goal", (req) => ({ portfolioId: req.params.id })),
  );
  router.post(
    "/wealth/assets",
    write("create_manual_asset", (req) => req.body),
  );
  router.patch(
    "/wealth/assets/:id",
    write("update_manual_asset", (req) => ({
      assetId: req.params.id,
      changes: req.body,
    })),
  );
  router.delete(
    "/wealth/assets/:id",
    write("delete_manual_asset", (req) => ({ assetId: req.params.id })),
  );
  return router;
}
