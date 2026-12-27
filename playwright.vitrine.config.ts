import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "vitrine.spec.ts",
  outputDir: ".context/vitrine-browser-results",
  timeout: 45_000,
  workers: 2,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  use: { baseURL: "http://127.0.0.1:3105", viewport: { width: 1440, height: 1000 }, trace: "retain-on-failure" },
  webServer: {
    command: "npm run dev -w @folioma/site-vitrine -- --host 127.0.0.1 --port 3105",
    url: "http://127.0.0.1:3105/fr",
    env: { VITE_API_URL: "http://127.0.0.1:3105/api", VITE_ANALYTICS_ENABLED: "false", VITE_META_ENABLED: "false" },
    reuseExistingServer: false,
  },
});
