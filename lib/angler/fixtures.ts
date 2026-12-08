import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { envelopeSchema } from "@/lib/coingecko/fixtures";
import { fixtureName, requestKey } from "@/lib/coingecko/request";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { AnglerError } from "./errors";
import type { AnglerRequest } from "./request";

export const ANGLER_SUBDIR = "angler";

function fixturePath(request: AnglerRequest, fixturesDir: string): string {
  return path.join(fixturesDir, ANGLER_SUBDIR, fixtureName(request));
}

export async function readFixture(request: AnglerRequest, fixturesDir = FIXTURES_DIR): Promise<unknown> {
  const file = fixturePath(request, fixturesDir);
  const name = path.basename(file);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new AnglerError(
      "fixture",
      request.path,
      `no recorded fixture for ${requestKey(request)}. Run pnpm fixtures:record with ANGLER_API_KEY.`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AnglerError("fixture", request.path, `fixture ${name} is not JSON. Run pnpm fixtures:record.`);
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) {
    throw new AnglerError(
      "fixture",
      request.path,
      `fixture ${name} is not a { request, body } envelope. Run pnpm fixtures:record.`,
    );
  }
  if (requestKey(envelope.data.request) !== requestKey(request)) {
    throw new AnglerError("fixture", request.path, `fixture ${name} belongs to another request`);
  }
  return envelope.data.body;
}

export async function writeFixture(request: AnglerRequest, body: unknown, fixturesDir = FIXTURES_DIR): Promise<string> {
  const file = fixturePath(request, fixturesDir);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ request, body }, null, 2)}\n`);
  return file;
}
