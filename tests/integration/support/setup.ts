import { afterEach, expect, vi } from "vitest";
import { takeStrayCalls } from "./fake-upstream";

afterEach(() => {
  const stray = takeStrayCalls();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(stray, "the app called a host the test did not fake").toEqual([]);
});
