import { defineConfig } from "@playwright/test";

const external = process.env.STATIC_SITE_URL;
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "vitrine-static.spec.ts",
  outputDir: ".context/vitrine-static-results",
  workers: 2,
  timeout: 30000,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit", timezoneId: "America/Los_Angeles" } },
  ],
  use: { baseURL: external ?? "http://127.0.0.1:3110", ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  webServer: external ? undefined : {
    command: "npm run preview -w @folioma/site-vitrine -- --host 127.0.0.1 --port 3110",
    url: "http://127.0.0.1:3110/fr",
    reuseExistingServer: false,
  },
});
