import { describe, expect, it } from "vitest";
import { corsHeaders } from "../next.config";

describe("the read API's CORS headers", () => {
  it("let any origin GET the API, the OpenAPI document and llms.txt, and allow no other method", async () => {
    const rules = await corsHeaders();
    expect(rules.map((rule) => rule.source)).toEqual(["/api/:path*", "/openapi.json", "/llms.txt"]);
    for (const rule of rules) {
      expect(rule.headers).toEqual([
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Access-Control-Allow-Methods", value: "GET" },
      ]);
    }
  });
});
