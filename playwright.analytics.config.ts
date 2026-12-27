import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "analytics.spec.ts",
  outputDir: ".context/analytics-browser-results",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3102",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command:
        "npm run dev -w @folioma/web -- --hostname 127.0.0.1 --port 3102",
      url: "http://127.0.0.1:3102/login",
      env: {
        NEXT_PUBLIC_API_URL: "https://api.folioma.com/api",
        NEXT_PUBLIC_ANALYTICS_ENABLED: "true",
        NEXT_PUBLIC_META_ENABLED: "false",
        NEXT_PUBLIC_GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com",
      },
      reuseExistingServer: false,
    },
    {
      command:
        "npm run dev -w @folioma/site-vitrine -- --host 127.0.0.1 --port 3103",
      url: "http://127.0.0.1:3103",
      env: {
        VITE_API_URL: "https://api.folioma.com/api",
        VITE_ANALYTICS_ENABLED: "true",
        VITE_META_ENABLED: "false",
      },
      reuseExistingServer: false,
    },
  ],
});
