// Preloaded into the servers under test (NODE_OPTIONS --import). The e2e layer makes no live call: a server-side request
// to any host but this machine fails and its host is written to E2E_BLOCKED_HOSTS_FILE, which the global teardown reads.
// The exceptions are the two reads the spot page makes when it renders, answered from the recorded fixtures: the Solana
// RPC read of a mint's decimals, and the pools of the token that its head names (a 404 for a token that was not recorded).
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { z } from "zod";

const realFetch = globalThis.fetch;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const COINGECKO_FIXTURES = path.join(process.cwd(), "fixtures", "coingecko");

function block(host: string): never {
  const file = process.env["E2E_BLOCKED_HOSTS_FILE"];
  if (file !== undefined) appendFileSync(file, `${host}\n`);
  throw new Error(`e2e: a call to ${host} was blocked. The e2e layer uses fixtures and fakes only.`);
}

const tokenSchema = z.object({
  type: z.literal("token"),
  attributes: z.object({ address: z.string(), decimals: z.number().int() }),
});
const fixtureSchema = z.object({ body: z.object({ included: z.array(z.unknown()).optional() }) });
const poolsPath = /\/onchain\/networks\/solana\/tokens\/([1-9A-HJ-NP-Za-km-z]{32,44})\/pools$/;

let decimalsByMint: Map<string, number> | undefined;

/** The decimals Coingecko recorded for every token that the pool fixtures include. */
function recordedDecimals(): Map<string, number> {
  if (decimalsByMint) return decimalsByMint;
  const found = new Map<string, number>();
  for (const name of readdirSync(COINGECKO_FIXTURES).filter((file) => !file.includes("__ohlcv__"))) {
    const fixture = fixtureSchema.safeParse(JSON.parse(readFileSync(path.join(COINGECKO_FIXTURES, name), "utf8")));
    if (!fixture.success) continue;
    for (const item of fixture.data.body.included ?? []) {
      const token = tokenSchema.safeParse(item);
      if (token.success) found.set(token.data.attributes.address, token.data.attributes.decimals);
    }
  }
  decimalsByMint = found;
  return found;
}

const rpcRequestSchema = z.object({
  id: z.unknown(),
  method: z.literal("getAccountInfo"),
  params: z.tuple([z.string()]).rest(z.unknown()),
});

/** The RPC answer for a mint's account, or null when the body is not that read or the mint was never recorded. */
function mintAccountAnswer(body: unknown): Response | null {
  let json: unknown;
  try {
    json = JSON.parse(String(body));
  } catch {
    return null;
  }
  const request = rpcRequestSchema.safeParse(json);
  if (!request.success) return null;
  const decimals = recordedDecimals().get(request.data.params[0]);
  if (decimals === undefined) return null;
  return Response.json({
    jsonrpc: "2.0",
    id: request.data.id,
    result: {
      context: { slot: 1 },
      value: {
        lamports: 1,
        owner: TOKEN_PROGRAM,
        executable: false,
        rentEpoch: 0,
        space: 82,
        data: { program: "spl-token", space: 82, parsed: { type: "mint", info: { decimals } } },
      },
    },
  });
}

function rpcHost(): string | null {
  try {
    return new URL(process.env["SOLANA_RPC_URL"] ?? "").host;
  } catch {
    return null;
  }
}

function coingeckoHost(): string | null {
  try {
    return new URL(process.env["COINGECKO_PRO_BASE_URL"] ?? "").host;
  } catch {
    return null;
  }
}

/** The recorded pools of the token the page head names, or a 404 for a token that has no recording; null for any other read. */
function tokenPoolsAnswer(url: URL): Response | null {
  const mint = poolsPath.exec(url.pathname)?.[1];
  if (mint === undefined) return null;
  const name = readdirSync(COINGECKO_FIXTURES).find((file) =>
    file.startsWith(`onchain__networks__solana__tokens__${mint}__pools.`),
  );
  if (name === undefined) return Response.json({ status: { error_message: "not found" } }, { status: 404 });
  return Response.json(JSON.parse(readFileSync(path.join(COINGECKO_FIXTURES, name), "utf8")).body);
}

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (LOCAL_HOSTS.has(url.hostname)) return realFetch(input, init);
  if (url.host === rpcHost()) {
    const answer = mintAccountAnswer(init?.body);
    if (answer !== null) return answer;
  }
  if (url.host === coingeckoHost()) {
    const answer = tokenPoolsAnswer(url);
    if (answer !== null) return answer;
  }
  return block(url.host);
};

function hostnameOf(args: readonly unknown[]): string {
  const [first, second] = args;
  if (typeof first === "string") return new URL(first).hostname;
  if (first instanceof URL) return first.hostname;
  const options = (first ?? second) as { hostname?: string; host?: string } | undefined;
  return (options?.hostname ?? options?.host ?? "localhost").split(":")[0] ?? "localhost";
}

// Libraries that skip fetch reach the network through node:http and node:https.
for (const transport of [http, https]) {
  for (const name of ["request", "get"] as const) {
    const original = transport[name];
    Reflect.set(transport, name, (...args: unknown[]) => {
      const host = hostnameOf(args);
      if (!LOCAL_HOSTS.has(host)) block(host);
      return Reflect.apply(original, transport, args);
    });
  }
}
