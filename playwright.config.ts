import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The e2e layer runs the built app on recorded fixtures: `pnpm test:e2e`. Two servers, both with a preload that blocks
// every live call (e2e/support/offline-upstreams.ts):
// - demo mode (`cp .env.example .env.local`, no keys), for every page;
// - a server with a fake Coingecko key, so the swap card is not in demo mode, for the wallet signing flows. The browser
//   fakes every /api route those flows use (page.route); the preload answers the one RPC read the page makes.
const DEMO_PORT = 3100;
const SIGNING_PORT = 3101;
const DEMO_URL = `http://127.0.0.1:${DEMO_PORT}`;
const SIGNING_URL = `http://127.0.0.1:${SIGNING_PORT}`;
const SIGNING_SPEC = /wallet\.spec\.ts$/;

// The same limits as production, raised: one test run asks for more in a minute than one client may.
const RATE_LIMITS = Object.fromEntries(
  ["REPORT", "SWAP", "BACKTEST", "GAUGE", "ARM", "GUARD", "SPOT", "PRETRADE"].map((route) => [
    `RATE_LIMIT_${route}`,
    "1000",
  ]),
);

const serverEnv = (port: number) => ({
  PORT: String(port),
  NODE_OPTIONS: `--import=${path.join(process.cwd(), "e2e/support/offline-upstreams.ts")}`,
  ...RATE_LIMITS,
});

// Software WebGL, so the chart draws in headless Chromium on a runner with no GPU.
const GPU_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];

export default defineConfig({
  testDir: "e2e",
  // One browser at a time: the machine runs one browser per repo.
  workers: 1,
  forbidOnly: Boolean(process.env["CI"]),
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: DEMO_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: GPU_ARGS },
  },
  projects: [
    {
      name: "desktop",
      testIgnore: SIGNING_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
    {
      name: "phone",
      testIgnore: SIGNING_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: "signing",
      testMatch: SIGNING_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 }, baseURL: SIGNING_URL },
    },
  ],
  webServer: [
    {
      command: "pnpm start",
      url: `${DEMO_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: serverEnv(DEMO_PORT),
    },
    {
      command: "pnpm start",
      url: `${SIGNING_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { ...serverEnv(SIGNING_PORT), DEMO_MODE: "false", COINGECKO_API_KEY: "fake" },
    },
  ],
});
