import "server-only";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { readFixtureIn, writeFixtureIn } from "@/lib/provider-read/fixtures";
import { AnglerError } from "./errors";
import type { AnglerRequest } from "./request";

export const ANGLER_SUBDIR = "angler";

export function readFixture(request: AnglerRequest, fixturesDir = FIXTURES_DIR): Promise<unknown> {
  return readFixtureIn({
    subdir: ANGLER_SUBDIR,
    request,
    fixturesDir,
    recordHint: "Run pnpm fixtures:record with ANGLER_API_KEY.",
    fail: (message) => new AnglerError("fixture", request.path, message),
  });
}

export function writeFixture(request: AnglerRequest, body: unknown, fixturesDir = FIXTURES_DIR): Promise<string> {
  return writeFixtureIn({ subdir: ANGLER_SUBDIR, request, fixturesDir }, body);
}
