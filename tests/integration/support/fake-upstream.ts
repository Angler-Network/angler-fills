import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { envelopeSchema } from "@/lib/provider-read/fixtures";
import { requestKey } from "@/lib/coingecko/request";

export type UpstreamCall = { method: string; url: URL; headers: Headers; body: string | undefined };
export type UpstreamHandler = (call: UpstreamCall) => Response | Promise<Response>;

/** Handlers by host name. A call to any other host fails the test, whatever the app does with the error. */
export type Upstreams = Record<string, UpstreamHandler>;

const strayCalls: string[] = [];

/** The calls to hosts nobody faked since the last time this was read. `support/setup.ts` fails the test on any. */
export function takeStrayCalls(): string[] {
  return strayCalls.splice(0);
}

/** Replaces `fetch`: the app reaches no network in these tests, whatever its configuration says. */
export function installUpstreams(upstreams: Upstreams): { calls: UpstreamCall[] } {
  const calls: UpstreamCall[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    const handler = upstreams[url.hostname];
    if (handler === undefined) {
      strayCalls.push(url.href);
      throw new TypeError(`fetch failed: ${url.hostname} is not faked`);
    }
    const call: UpstreamCall = {
      method: init?.method ?? "GET",
      url,
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    calls.push(call);
    return handler(call);
  });
  return { calls };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** The error `AbortSignal.timeout` raises: the one branch the clients and the routes read as a timeout. */
export function timeout(): never {
  throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
}

/** A failure of an upstream, by the name the tests use. Each handler answers any request. */
export const FAILURES = {
  "answers 500": () => jsonResponse({ status: { error_message: "internal error" } }, 500),
  "rate limits": () => jsonResponse({ status: { error_message: "You've exceeded the Rate Limit." } }, 429),
  "times out": timeout,
  "sends a body the schema rejects": () => jsonResponse({ unexpected: true }),
} satisfies Record<string, UpstreamHandler>;

export type FailureName = keyof typeof FAILURES;

export function failureNames(): FailureName[] {
  return Object.keys(FAILURES) as FailureName[];
}

const FIXTURES_COINGECKO = path.join(process.cwd(), "fixtures", "coingecko");

type Recorded = { path: string; body: unknown };

let fixtureIndex: Map<string, Recorded> | undefined;

function readFixtureIndex(): Map<string, Recorded> {
  if (fixtureIndex === undefined) {
    fixtureIndex = new Map();
    for (const file of readdirSync(FIXTURES_COINGECKO)) {
      const envelope = envelopeSchema.parse(JSON.parse(readFileSync(path.join(FIXTURES_COINGECKO, file), "utf8")));
      fixtureIndex.set(requestKey(envelope.request), { path: envelope.request.path, body: envelope.body });
    }
  }
  return fixtureIndex;
}

/** Every recorded body of one endpoint path, for a test that needs the data behind an answer. */
export function fixtureBodies(endpointPath: string): unknown[] {
  return [...readFixtureIndex().values()].filter((entry) => entry.path === endpointPath).map((entry) => entry.body);
}

/** Coingecko as the recorder saw it: the committed fixture of the request, and 404 for any other request. */
export function coingeckoFromFixtures(basePath: string): UpstreamHandler {
  return ({ url }) => {
    const key = `${url.pathname.slice(basePath.length)}${url.search}`;
    const recorded = readFixtureIndex().get(key);
    return recorded === undefined
      ? jsonResponse({ status: { error_message: `no fixture for ${key}` } }, 404)
      : jsonResponse(recorded.body);
  };
}
