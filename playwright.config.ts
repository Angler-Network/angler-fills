import { defineConfig, devices } from "@playwright/test";

// The e2e layer runs the built app in demo mode (`cp .env.example .env.local`, no keys) on recorded fixtures: `pnpm test:e2e`.
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  // One browser at a time: the backtest route is rate limited per client and the machine runs one browser per repo.
  workers: 1,
  forbidOnly: Boolean(process.env["CI"]),
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"]],
  outputDir: "test-results",
  use: { baseURL: BASE_URL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } } },
    {
      name: "phone",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: "pnpm start",
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    // The test runs the backtest a few times a minute on each viewport, more than the production limit of one client.
    env: { PORT: String(PORT), RATE_LIMIT_BACKTEST: "100" },
  },
});
