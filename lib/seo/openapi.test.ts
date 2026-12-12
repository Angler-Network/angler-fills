import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { API_ERRORS } from "@/lib/api/error-codes";
import { REPORT_USDC } from "@/lib/test/report-env";
import { apiRouteDocs } from "./api-docs";
import { buildOpenApi } from "./openapi";

const WALLET = "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS";
const routes = apiRouteDocs({
  token: REPORT_USDC,
  wallet: WALLET,
  rule: { minImportance: 20, sizeUsd: "1000", holdingMinutes: 60, maxCostBps: "100" },
});
const document = buildOpenApi({ baseUrl: "https://app.example.test", routes }) as {
  paths: Record<
    string,
    { get: { parameters: { name: string; in: string; required: boolean; description?: string }[] } }
  >;
  components: { schemas: Record<string, { properties: Record<string, { description?: string }> }> };
};

/** The fields zod itself refuses a missing value for: the query parameters that are required. */
function requiredByZod(schema: z.ZodType): string[] {
  const result = schema.safeParse({});
  return result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
}

describe("the OpenAPI document", () => {
  it("is a valid OpenAPI 3.1 document", async () => {
    const { valid, errors } = await validate(document);
    expect(errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  it.each(routes)(
    "$path lists the query of its zod schema, each field described, and an example the route accepts",
    (route) => {
      const parameters = document.paths[route.path]?.get.parameters ?? [];
      const query = parameters.filter((parameter) => parameter.in === "query");
      if (route.query === null) {
        expect(query).toEqual([]);
      } else {
        expect(
          query
            .filter((parameter) => parameter.required)
            .map((parameter) => parameter.name)
            .sort(),
        ).toEqual(requiredByZod(route.query).sort());
        for (const parameter of query) expect(parameter.description, parameter.name).toMatch(/\S/);
        const example = Object.fromEntries(new URL(route.example, "https://x").searchParams);
        expect(route.query.safeParse(example).success).toBe(true);
      }
      expect(parameters.filter((parameter) => parameter.in === "path").map((parameter) => parameter.name)).toEqual(
        route.pathParams.map(({ name }) => name),
      );
    },
  );

  it.each(routes)("$answer.name describes every top-level field of its zod answer", ({ answer }) => {
    const schema = document.components.schemas[answer.name];
    const fields = Object.keys((answer.schema as z.ZodObject).shape);
    expect(Object.keys(schema?.properties ?? {})).toEqual(fields);
    for (const field of fields) expect(schema?.properties[field]?.description, `${answer.name}.${field}`).toMatch(/\S/);
  });

  it.each(routes)("$path answers each of its error codes with the status of that code", (route) => {
    const responses = (
      document.paths[route.path]?.get as unknown as { responses: Record<string, { description: string }> }
    ).responses;
    for (const code of route.errors) {
      expect(responses[String(API_ERRORS[code].status)]?.description, code).toContain(`\`${code}\``);
    }
  });

  it("documents every error code with its status", () => {
    const codes = (
      document.components.schemas["ApiError"]?.properties["error"] as unknown as {
        oneOf: { const: string; description: string }[];
      }
    ).oneOf;
    expect(codes.map(({ const: code }) => code)).toEqual(Object.keys(API_ERRORS));
    for (const [code, { status }] of Object.entries(API_ERRORS)) {
      expect(codes.find((entry) => entry.const === code)?.description).toContain(`HTTP ${status}`);
    }
  });
});
