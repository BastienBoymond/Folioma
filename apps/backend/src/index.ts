// Override native fetch (undici/WASM) with node-fetch (pure JS)
// to avoid "Out of memory: Cannot allocate Wasm memory" on shared hosting
import nodeFetch from "node-fetch";
Object.assign(globalThis, { fetch: nodeFetch });

import { createApp } from "./app.js";
import { connectDB } from "./db/index.js";
import { config } from "./config.js";
import { startAnalyticsJob } from "./jobs/analytics.job.js";
import { startDailyCrawlerJob } from "./jobs/daily-crawler.job.js";
import { startIntegrationCleanupJob } from "./jobs/integration-cleanup.job.js";

async function main() {
  await connectDB();

  const app = createApp();
  startDailyCrawlerJob();
  startIntegrationCleanupJob();
  startAnalyticsJob();

  app.listen(config.PORT, () => {
    console.log(`Backend running on port ${config.PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
