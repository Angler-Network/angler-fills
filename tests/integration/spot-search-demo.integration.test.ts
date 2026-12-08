import { describe, expect, it } from "vitest";
import { useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

describe("spot/search in demo mode", () => {
  it("finds a recorded token by its symbol in any case: the fixture is named by the symbol", async () => {
    useDemoEnv();
    installUpstreams({});
    const { GET } = await loadRoute("spot/search");
    const lower = await answerOf(await GET(getRequest("/api/spot/search", { q: "jup" })));
    const upper = await answerOf(await GET(getRequest("/api/spot/search", { q: "JUP" })));
    expect(lower.status).toBe(200);
    expect(lower.body).toEqual(upper.body);
  });
});
