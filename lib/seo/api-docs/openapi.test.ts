import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { type z, ZodDiscriminatedUnion } from "zod";
import { API_ERRORS } from "@/lib/api/errors/error-codes";
import type { TradeResult } from "@/lib/headline/types";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { apiRouteDocs } from "./api-docs";
import { buildOpenApi } from "./openapi";

const WALLET = "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS";
const routes = apiRouteDocs({
  token: REPORT_USDC,
  solMint: REPORT_SOL,
  searchText: "USDC",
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

/** What a reader puts in place of a `{name}` of an example: a value taken from another answer. */
const FILLED: Record<string, string> = {
  pool: sampleAddress(1),
  published: "1765584000000",
  received: "1765584003000",
};

/** Every status a backtest trade can have. A status added to the engine and not here fails the typecheck. */
const TRADE_STATUSES = {
  taken: true,
  blocked_by_cost: true,
  blocked_no_edge: true,
  no_price: true,
  skipped_late: true,
  skipped_overlap: true,
} satisfies Record<TradeResult["status"], true>;

type Schema = { properties?: Record<string, Schema>; items?: Schema; anyOf?: Schema[]; oneOf?: Schema[] };

/** The object shapes of a schema: itself, or each variant of a union. */
function shapesOf(schema: Schema | undefined): Schema[] {
  if (schema === undefined) return [];
  const variants = schema.oneOf ?? schema.anyOf;
  return variants === undefined ? [schema] : variants.flatMap(shapesOf);
}

/** The top-level fields of a zod answer: of the object, or of each variant of a union. */
function zodShapes(schema: z.ZodType): string[][] {
  if (schema instanceof ZodDiscriminatedUnion)
    return schema.options.map((option) => Object.keys((option as z.ZodObject).shape));
  return [Object.keys((schema as z.ZodObject).shape)];
}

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
        const filled = route.example.replace(/\{(\w+)\}/g, (_text, name: string) => FILLED[name] ?? name);
        const example = Object.fromEntries(new URL(filled, "https://x").searchParams);
        expect(route.query.safeParse(example).success).toBe(true);
      }
      expect(parameters.filter((parameter) => parameter.in === "path").map((parameter) => parameter.name)).toEqual(
        route.pathParams.map(({ name }) => name),
      );
    },
  );

  it.each(routes)("$answer.name describes every top-level field of its zod answer", ({ answer }) => {
    const shapes = shapesOf(document.components.schemas[answer.name] as Schema | undefined);
    const fields = zodShapes(answer.schema);
    expect(shapes).toHaveLength(fields.length);
    shapes.forEach((shape, index) => {
      const properties = (shape.properties ?? {}) as Record<string, { description?: string }>;
      expect(Object.keys(properties)).toEqual(fields[index]);
      for (const field of fields[index] ?? [])
        expect(properties[field]?.description, `${answer.name}.${field}`).toMatch(/\S/);
    });
  });

  it("documents every read route, and no route that signs or sends", () => {
    expect(Object.keys(document.paths).sort()).toEqual([
      "/api/gauge",
      "/api/headline/backtest",
      "/api/headline/guard",
      "/api/headline/news-profile",
      "/api/headline/timeline",
      "/api/health",
      "/api/pretrade/pool",
      "/api/pretrade/prices",
      "/api/report/{wallet}",
      "/api/spot/candles",
      "/api/spot/pools",
      "/api/spot/search",
    ]);
  });

  it("lists every status a backtest trade can have", () => {
    const backtest = document.components.schemas["BacktestResponse"] as Schema;
    const trade = backtest.properties?.["result"]?.properties?.["trades"]?.items;
    const statuses = shapesOf(trade).flatMap((shape) => {
      const status = shape.properties?.["status"] as { const?: string; enum?: string[] } | undefined;
      return status?.enum ?? (status?.const === undefined ? [] : [status.const]);
    });
    expect(statuses.sort()).toEqual(Object.keys(TRADE_STATUSES).sort());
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
