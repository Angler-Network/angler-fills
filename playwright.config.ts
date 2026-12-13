import { rmSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import {
  BLOCKED_HOSTS_FILE,
  DEMO_PORT,
  DEMO_URL,
  OFFLINE_PRELOAD,
  SIGNING_PORT,
  SIGNING_URL,
} from "./e2e/support/servers";

// The e2e layer runs the built app on recorded fixtures: `pnpm test:e2e`. Two servers, both with a preload that blocks
// every live call (e2e/support/offline-upstreams.ts):
// - demo mode (`cp .env.example .env.local`, no keys), for every page;
// - a server with a fake Coingecko key, so the swap card is not in demo mode, for the wallet signing flows. The browser
//   fakes every /api route those flows use (page.route); the preload answers the one RPC read the page makes.
// A call the preload blocks is written to BLOCKED_HOSTS_FILE, and the global teardown fails the run when there is one.
const SIGNING_SPEC = /(wallet|live-read|live-replay)\.spec\.ts$/;
/** The overlay audit runs in its own projects: WebKit and Chromium, at a laptop's width and a phone's. */
const OVERLAY_SPEC = /overlays\.spec\.ts$/;
const LAPTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// The same limits as production, raised: one test run asks for more in a minute than one client may.
const RATE_LIMITS = Object.fromEntries(
  ["REPORT", "REPORT_BUILDS_GLOBAL", "SWAP", "BACKTEST", "GAUGE", "ARM", "GUARD", "SPOT", "PRETRADE"].map((route) => [
    `RATE_LIMIT_${route}`,
    "1000",
  ]),
);

// Workers load this file too: only the main process clears the list of the run before.
if (process.env["TEST_WORKER_INDEX"] === undefined) rmSync(BLOCKED_HOSTS_FILE, { force: true });

// next is started directly: pnpm would run under the preload too.
const serverEnv = (port: number) => ({
  PORT: String(port),
  NODE_OPTIONS: `--import=${OFFLINE_PRELOAD}`,
  E2E_BLOCKED_HOSTS_FILE: BLOCKED_HOSTS_FILE,
  NEXT_TELEMETRY_DISABLED: "1",
  // The live warm-up at start reads the providers, which this run blocks.
  HEADLINE_WARM_AT_START: "false",
  // Each test stubs its own quote answers; a quote kept from the test before would answer in their place.
  QUOTE_SHARE_SECONDS: "0",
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
  globalTeardown: "./e2e/support/global-teardown.ts",
  use: {
    baseURL: DEMO_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The checks were written against the dark default; a browser's own default scheme would switch them to light.
    colorScheme: "dark",
    launchOptions: { args: GPU_ARGS },
  },
  projects: [
    {
      name: "desktop",
      testIgnore: [SIGNING_SPEC, OVERLAY_SPEC],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
    {
      name: "phone",
      testIgnore: [SIGNING_SPEC, OVERLAY_SPEC],
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: "overlays-chromium-1440",
      testMatch: OVERLAY_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: LAPTOP },
    },
    {
      name: "overlays-chromium-390",
      testMatch: OVERLAY_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: PHONE, isMobile: true, hasTouch: true },
    },
    {
      name: "overlays-webkit-1440",
      testMatch: OVERLAY_SPEC,
      use: { ...devices["Desktop Safari"], viewport: LAPTOP, launchOptions: {} },
    },
    {
      name: "overlays-webkit-390",
      testMatch: OVERLAY_SPEC,
      use: { ...devices["iPhone 15"], viewport: PHONE, launchOptions: {} },
    },
    {
      name: "signing",
      testMatch: SIGNING_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 }, baseURL: SIGNING_URL },
    },
  ],
  webServer: [
    {
      command: "node_modules/.bin/next start",
      url: `${DEMO_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: serverEnv(DEMO_PORT),
    },
    {
      command: "node_modules/.bin/next start",
      url: `${SIGNING_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      // Live mode, so the star count read is turned off: the e2e layer calls nothing outside.
      env: {
        ...serverEnv(SIGNING_PORT),
        DEMO_MODE: "false",
        COINGECKO_API_KEY: "fake",
        GITHUB_STARS_CACHE_SECONDS: "0",
      },
    },
  ],
});
