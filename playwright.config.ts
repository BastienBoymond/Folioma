import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  testIgnore: ["**/analytics.spec.ts", "**/vitrine.spec.ts", "**/vitrine-static.spec.ts"],
  outputDir: ".context/playwright-results",
  timeout: 30_000,
  workers: 2,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", testMatch: "mobile*.spec.ts", use: { browserName: "webkit" } },
  ],
  use: { baseURL: "http://127.0.0.1:3101", viewport: { width: 1440, height: 1000 }, trace: "retain-on-failure" },
  webServer: {
    command: "npm run dev -w @folioma/web -- --hostname 127.0.0.1 --port 3101",
    url: "http://127.0.0.1:3101/login",
    env: { NEXT_PUBLIC_API_URL: "http://127.0.0.1:3101/api", NEXT_PUBLIC_GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com" },
    reuseExistingServer: false,
  },
});
