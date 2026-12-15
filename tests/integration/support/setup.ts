import { afterEach, expect, vi } from "vitest";
import { REPORT_CACHE_KEY } from "@/lib/report/ingest/cache/report-cache-key";
import { takeStrayCalls } from "./fake-upstream";

afterEach(() => {
  Reflect.deleteProperty(globalThis, REPORT_CACHE_KEY);
  const stray = takeStrayCalls();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(stray, "the app called a host the test did not fake").toEqual([]);
});
