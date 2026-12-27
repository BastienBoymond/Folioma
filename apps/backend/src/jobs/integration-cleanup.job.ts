import cron from "node-cron";
import { lt } from "drizzle-orm";
import { db } from "../db/index.js";
import { integrationOAuthStore, integrationOperations } from "../db/schema.js";

export function startIntegrationCleanupJob(): void {
  cron.schedule("*/15 * * * *", async () => {
    try {
      await db.transaction(async (tx) => {
        await tx
          .delete(integrationOperations)
          .where(lt(integrationOperations.expiresAt, new Date()));
        await tx
          .delete(integrationOAuthStore)
          .where(lt(integrationOAuthStore.expiresAt, new Date()));
      });
    } catch {
      console.warn("[Integrations] cleanup_failed");
    }
  });
}
