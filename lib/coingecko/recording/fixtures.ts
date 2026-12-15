import "server-only";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { readFixtureIn, writeFixtureIn } from "@/lib/provider-read/fixtures";
import { CoingeckoError } from "../errors";
import type { CoingeckoRequest } from "../request";

export const COINGECKO_SUBDIR = "coingecko";

export function readFixture(request: CoingeckoRequest, fixturesDir = FIXTURES_DIR): Promise<unknown> {
  return readFixtureIn({
    subdir: COINGECKO_SUBDIR,
    request,
    fixturesDir,
    recordHint: "Run pnpm fixtures:record.",
    fail: (message) => new CoingeckoError("fixture", request.path, message),
  });
}

export function writeFixture(request: CoingeckoRequest, body: unknown, fixturesDir = FIXTURES_DIR): Promise<string> {
  return writeFixtureIn({ subdir: COINGECKO_SUBDIR, request, fixturesDir }, body);
}
