import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { type CoingeckoRequest, fixtureName, requestKey } from "@/lib/coingecko/request";

/** One recorded response: the request it answers and its body. */
export const envelopeSchema = z.object({
  request: z.object({
    path: z.string(),
    query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  }),
  body: z.unknown(),
});

type FixtureLocation = { subdir: string; request: CoingeckoRequest; fixturesDir: string };

type ReadFixtureArgs = FixtureLocation & {
  /** Appended to the "no recorded fixture" message: how to record it. */
  recordHint: string;
  fail: (message: string) => Error;
};

function fixturePath({ subdir, request, fixturesDir }: FixtureLocation): string {
  return path.join(fixturesDir, subdir, fixtureName(request));
}

export async function readFixtureIn(args: ReadFixtureArgs): Promise<unknown> {
  const { request, recordHint, fail } = args;
  const file = fixturePath(args);
  const name = path.basename(file);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw fail(`no recorded fixture for ${requestKey(request)}. ${recordHint}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw fail(`fixture ${name} is not JSON. Run pnpm fixtures:record.`);
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) {
    throw fail(`fixture ${name} is not a { request, body } envelope. Run pnpm fixtures:record.`);
  }
  if (requestKey(envelope.data.request) !== requestKey(request)) {
    throw fail(`fixture ${name} belongs to another request`);
  }
  return envelope.data.body;
}

export async function writeFixtureIn(location: FixtureLocation, body: unknown): Promise<string> {
  const file = fixturePath(location);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ request: location.request, body }, null, 2)}\n`);
  return file;
}
