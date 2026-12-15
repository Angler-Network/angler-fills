import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { CoingeckoError } from "../errors";
import { COINGECKO_SUBDIR, readFixture, writeFixture } from "./fixtures";
import { fixtureName } from "../request";

const request = { path: `/onchain/networks/solana/pools/${sampleAddress(1)}`, query: { include: "dex", page: 2 } };
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "fills-fixtures-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function fixtureError(run: () => Promise<unknown>): Promise<CoingeckoError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof CoingeckoError) return error;
    throw error;
  }
  throw new Error("expected the read to fail");
}

async function plant(target: typeof request, text: string): Promise<void> {
  const file = path.join(dir, COINGECKO_SUBDIR, fixtureName(target));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
}

describe("fixtures", () => {
  it("reads back what was written, whatever the order of the query", async () => {
    const body = { data: [{ id: "x" }] };
    await writeFixture(request, body, dir);
    const reordered = { path: request.path, query: { page: 2, include: "dex" } };
    await expect(readFixture(reordered, dir)).resolves.toEqual(body);
  });

  it("names the request when no fixture is recorded", async () => {
    const error = await fixtureError(() => readFixture(request, dir));
    expect(error).toMatchObject({ kind: "fixture", endpoint: request.path });
    expect(error.message).toContain("pnpm fixtures:record");
  });

  it("refuses a fixture file that holds another request", async () => {
    const other = { path: request.path, query: { include: "dex", page: 3 } };
    await plant(request, `${JSON.stringify({ request: other, body: {} })}\n`);
    const error = await fixtureError(() => readFixture(request, dir));
    expect(error).toMatchObject({ kind: "fixture" });
    expect(error.message).toContain("another request");
  });

  it("reports a corrupt fixture as a fixture error, not a SyntaxError or ZodError", async () => {
    await plant(request, "{ not json");
    expect(await fixtureError(() => readFixture(request, dir))).toMatchObject({ kind: "fixture" });
    await plant(request, JSON.stringify({ body: {} }));
    expect(await fixtureError(() => readFixture(request, dir))).toMatchObject({ kind: "fixture" });
  });
});
