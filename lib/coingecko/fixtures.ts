import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { CoingeckoError } from "./errors";
import { type CoingeckoRequest, fixtureName, requestKey } from "./request";

export const COINGECKO_SUBDIR = "coingecko";

export const envelopeSchema = z.object({
  request: z.object({
    path: z.string(),
    query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  }),
  body: z.unknown(),
});

function fixturePath(request: CoingeckoRequest, fixturesDir: string): string {
  return path.join(fixturesDir, COINGECKO_SUBDIR, fixtureName(request));
}

function parseEnvelope(text: string, request: CoingeckoRequest, file: string): z.infer<typeof envelopeSchema> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new CoingeckoError(
      "fixture",
      request.path,
      `fixture ${path.basename(file)} is not JSON. Run pnpm fixtures:record.`,
    );
  }
  const parsed = envelopeSchema.safeParse(json);
  if (!parsed.success) {
    throw new CoingeckoError(
      "fixture",
      request.path,
      `fixture ${path.basename(file)} is not a { request, body } envelope. Run pnpm fixtures:record.`,
    );
  }
  return parsed.data;
}

export async function readFixture(request: CoingeckoRequest, fixturesDir = FIXTURES_DIR): Promise<unknown> {
  const file = fixturePath(request, fixturesDir);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new CoingeckoError(
      "fixture",
      request.path,
      `no recorded fixture for ${requestKey(request)}. Run pnpm fixtures:record.`,
    );
  }
  const envelope = parseEnvelope(text, request, file);
  if (requestKey(envelope.request) !== requestKey(request)) {
    throw new CoingeckoError("fixture", request.path, `fixture ${path.basename(file)} belongs to another request`);
  }
  return envelope.body;
}

export async function writeFixture(
  request: CoingeckoRequest,
  body: unknown,
  fixturesDir = FIXTURES_DIR,
): Promise<string> {
  const file = fixturePath(request, fixturesDir);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ request, body }, null, 2)}\n`);
  return file;
}
