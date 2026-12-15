import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { anglerGet } from "./client";
import { AnglerError } from "./errors";
import { writeFixture } from "./fixtures";
import { getNews, newsPageSchema, newsRequest } from "./news/news";

const KEY = "fakefakefakefakefake";
const from = new Date("2026-11-09T00:00:00.000Z");
const to = new Date("2026-12-08T00:00:00.000Z");
const page = {
  items: [
    {
      id: 1,
      title: "Headline",
      importance_score: 50,
      coins: ["JUP"],
      published_at: "2026-12-01T10:00:00Z",
      ingested_at: "2026-12-01T10:00:03Z",
      late: false,
    },
  ],
};

function configWith(extra: Record<string, string>): AppConfig {
  return parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-coingecko", ...extra });
}

const live = configWith({ ANGLER_API_KEY: KEY });
const request = newsRequest({ coin: "JUP", from, to });

function respond(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status, statusText: "Nope" })),
  );
}

async function failure(run: () => Promise<unknown>): Promise<AnglerError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof AnglerError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

afterEach(() => vi.unstubAllGlobals());

describe("anglerGet live", () => {
  it("sends the key as a bearer token, not in the url", async () => {
    respond(200, JSON.stringify(page));
    const result = await getNews({ coin: "JUP", from, to }, live);
    expect(result.items[0]?.title).toBe("Headline");
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://angler.example.test/v1/news?coin=JUP&from=2026-11-09T00%3A00%3A00.000Z&limit=200&to=2026-12-08T00%3A00%3A00.000Z",
    );
    expect(String(url)).not.toContain(KEY);
    expect(init).toMatchObject({ headers: { authorization: `Bearer ${KEY}` } });
  });

  it("fails without a call when there is no key and demo mode is off", async () => {
    respond(200, "{}");
    const error = await failure(() => anglerGet(request, newsPageSchema, configWith({})));
    expect(error.kind).toBe("config");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [401, "http"],
    [403, "http"],
    [429, "rate_limit"],
    [500, "http"],
  ])("maps status %i to a %s error that holds no key", async (status, kind) => {
    respond(status, JSON.stringify({ message: `bad key ${KEY}` }));
    const error = await failure(() => anglerGet(request, newsPageSchema, live));
    expect(error).toMatchObject({ kind, status });
    expect(error.message).not.toContain(KEY);
  });

  it("fails with a schema error on a body that is not a page, naming the field", async () => {
    respond(200, JSON.stringify({ items: [{ ...page.items[0], importance_score: 500 }] }));
    const error = await failure(() => anglerGet(request, newsPageSchema, live));
    expect(error.kind).toBe("schema");
    expect(error.message).toContain("items.0.importance_score");
  });

  it("fails with a schema error on a body that is not JSON", async () => {
    respond(200, "<html>");
    expect((await failure(() => anglerGet(request, newsPageSchema, live))).kind).toBe("schema");
  });

  it("drops a response that echoes the key", async () => {
    respond(200, JSON.stringify({ ...page, note: KEY }));
    const error = await failure(() => anglerGet(request, newsPageSchema, live));
    expect(error.kind).toBe("http");
    expect(error.message).not.toContain(KEY);
  });

  it("reports a timeout as a timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("slow", "TimeoutError");
      }),
    );
    expect((await failure(() => anglerGet(request, newsPageSchema, live))).kind).toBe("timeout");
  });
});

describe("anglerGet in demo mode", () => {
  let dir: string;
  const demo = configWith({ DEMO_MODE: "true" });

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "fills-angler-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("reads the recorded news with no key and no network", async () => {
    respond(200, "{}");
    await writeFixture(request, page, dir);
    const result = await anglerGet(request, newsPageSchema, demo, dir);
    expect(result.items.map((entry) => entry.title)).toEqual(["Headline"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("also reads fixtures when the Coingecko key is missing and an Angler key is set", async () => {
    await writeFixture(request, page, dir);
    const keyless = parseConfig({ ...reportEnv, ANGLER_API_KEY: KEY });
    await expect(anglerGet(request, newsPageSchema, keyless, dir)).resolves.toMatchObject({ nextCursor: null });
  });

  it("names the request when the news of a coin was not recorded", async () => {
    const error = await failure(() => anglerGet(request, newsPageSchema, demo, dir));
    expect(error).toMatchObject({ kind: "fixture", endpoint: "/v1/news" });
    expect(error.message).toContain("coin=JUP");
  });

  it("refuses a recorded page that no longer fits the schema", async () => {
    await writeFixture(request, { items: [{ id: "x" }] }, dir);
    expect((await failure(() => anglerGet(request, newsPageSchema, demo, dir))).kind).toBe("schema");
  });
});
