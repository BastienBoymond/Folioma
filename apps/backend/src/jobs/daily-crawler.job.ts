import cron from "node-cron";
import { collectSectorIsins } from "@folioma/core";
import { crawlGlobalStockPool } from "../services/crawler.service.js";
import { computeAllSnapshots } from "../services/snapshot.service.js";
import { refreshAllDividends } from "../services/dividend.service.js";
import { getSectorsForIsins } from "../services/sector.service.js";

export function startDailyCrawlerJob(): void {
  // Midnight Paris time, every day (crypto is 24/7)
  cron.schedule(
    "0 0 * * *",
    async () => {
      console.log(`[Crawler] Starting daily crawl at ${new Date().toISOString()}`);
      try {
        const quotes = await crawlGlobalStockPool();
        console.log(`[Crawler] Fetched ${quotes.size} unique quotes`);

        await computeAllSnapshots(quotes);
        console.log(`[Crawler] All user snapshots computed`);

        // Warm the sector cache so request-time lookups are always hits.
        // Chunked to stay under the service's per-call lookup budget.
        const isins = collectSectorIsins(Array.from(quotes.values()));
        for (let i = 0; i < isins.length; i += 20) {
          await getSectorsForIsins(isins.slice(i, i + 20));
        }
        console.log(`[Crawler] Sector cache warmed for ${isins.length} ISINs`);
      } catch (err) {
        console.error("[Crawler] Job failed:", err);
      }
    },
    { timezone: "Europe/Paris" },
  );

  // Daily refresh; request-time expiry also catches up after a missed run.
  let dividendRefreshRunning = false;
  cron.schedule(
    "0 3 * * *",
    async () => {
      if (dividendRefreshRunning) return;
      dividendRefreshRunning = true;
      console.log(`[Dividends] Starting daily refresh at ${new Date().toISOString()}`);
      try {
        await refreshAllDividends();
      } catch (err) {
        console.error("[Dividends] Job failed:", err);
      } finally {
        dividendRefreshRunning = false;
      }
    },
    { timezone: "Europe/Paris" },
  );

  console.log("[Crawler] Daily job scheduled at 00:00 Paris time (every day)");
  console.log("[Dividends] Daily job scheduled at 03:00 Paris time (every day)");
}
