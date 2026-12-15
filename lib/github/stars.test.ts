import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";

vi.mock("server-only", () => ({}));

// Live mode: demo mode reads nothing outside.
const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-coingecko" });
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

async function read(fetcher: () => Promise<Response>) {
  const fetchMock = vi.fn((_url: string) => fetcher());
  vi.stubGlobal("fetch", fetchMock);
  const { readRepoStars } = await import("./stars");
  return { readRepoStars, fetchMock };
}

describe("readRepoStars", () => {
  it("reads the count once and keeps it for the next visits", async () => {
    const { readRepoStars, fetchMock } = await read(() => Promise.resolve(answer(200, { stargazers_count: 42 })));
    expect(await readRepoStars(config)).toBe(42);
    expect(await readRepoStars(config)).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.github.com/repos/Angler-Network/angler-fills");
  });

  it.each([
    ["GitHub's rate limit", () => Promise.resolve(answer(403, { message: "API rate limit exceeded" }))],
    ["an answer of another shape", () => Promise.resolve(answer(200, { stars: "many" }))],
    ["no network", () => Promise.reject(new TypeError("fetch failed"))],
  ])("gives no count, never a 0, on %s", async (_name, fetcher) => {
    const { readRepoStars } = await read(fetcher);
    expect(await readRepoStars(config)).toBeNull();
  });

  it("shows a real count of 0 as 0", async () => {
    const { readRepoStars } = await read(() => Promise.resolve(answer(200, { stargazers_count: 0 })));
    expect(await readRepoStars(config)).toBe(0);
  });

  it("reads nothing in demo mode", async () => {
    const { readRepoStars, fetchMock } = await read(() => Promise.resolve(answer(200, { stargazers_count: 42 })));
    expect(await readRepoStars(parseConfig(reportEnv))).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads nothing when the setting is 0", async () => {
    const { readRepoStars, fetchMock } = await read(() => Promise.resolve(answer(200, { stargazers_count: 42 })));
    expect(await readRepoStars({ ...config, githubStarsCacheSeconds: 0 })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
