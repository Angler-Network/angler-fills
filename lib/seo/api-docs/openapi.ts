import { z } from "zod";
import { apiErrorSchema } from "@/lib/api/errors/error-body";
import { API_ERRORS } from "@/lib/api/errors/error-codes";
import { HTTP_SERVICE_UNAVAILABLE, HTTP_TOO_MANY_REQUESTS } from "@/lib/shared/http-status";
import type { ApiRouteDoc } from "./api-docs-types";
import { PROVENANCE_FIELDS } from "./field-docs";

type Json = Record<string, unknown>;

const OPENAPI_VERSION = "3.1.0";
const SCHEMAS_REF = "#/components/schemas/";
const DEFS_REF = "#/$defs/";

/** The unit of a field, from its name: the answers name a unit in the field (`costBps`, `sizeUsd`). */
function unitOf(key: string, schema: Json): string | undefined {
  if (schema["format"] === "date-time") return "ISO 8601 UTC time";
  if (key.endsWith("Bps")) return "basis points";
  if (key.endsWith("Usd")) return "USD";
  if (key.endsWith("Lamports")) return "lamports";
  if (key.endsWith("Minutes")) return "minutes";
  if (key.endsWith("Seconds")) return "seconds";
  if (UNIX_SECOND_FIELDS.has(key)) return "Unix seconds";
  return undefined;
}

const UNIX_SECOND_FIELDS = new Set(["time", "timestamp", "candleTime", "newestCandleTime"]);

/** Takes out what zod adds to every integer and date, which says nothing to a reader, and names the unit of a field that has none. */
function tidy({ jsonSchema, path }: { jsonSchema: unknown; path: readonly (string | number)[] }): void {
  const json = jsonSchema as Json;
  if (json["format"] === "date-time") delete json["pattern"];
  if (json["type"] === "integer") {
    if (json["minimum"] === -Number.MAX_SAFE_INTEGER) delete json["minimum"];
    if (json["maximum"] === Number.MAX_SAFE_INTEGER) delete json["maximum"];
  }
  const key = path.at(-2) === "properties" ? path.at(-1) : undefined;
  if (typeof key === "string" && json["description"] === undefined) {
    const unit = unitOf(key, json);
    if (unit !== undefined) json["description"] = unit;
  }
}

/** A zod schema as a JSON Schema (2020-12, the dialect of OpenAPI 3.1) with its shared parts split into `$defs`. */
function jsonSchemaOf(schema: z.ZodType, io: "input" | "output"): { root: Json; defs: Json } {
  const {
    $schema: _dialect,
    $defs,
    ...root
  } = z.toJSONSchema(schema, {
    io,
    unrepresentable: "any",
    override: tidy,
  }) as Json & { $defs?: Json };
  return { root, defs: $defs ?? {} };
}

/**
 * Writes the described fields into the properties of an object schema, or of each variant of a union (the gauge
 * answers one shape per `status`). A field that is not there is left out.
 */
function describeFields(schema: Json, fields: Record<string, string>): Json {
  for (const union of ["oneOf", "anyOf"]) {
    const variants = schema[union] as Json[] | undefined;
    if (variants !== undefined)
      return { ...schema, [union]: variants.map((variant) => describeFields(variant, fields)) };
  }
  const properties = { ...(schema["properties"] as Record<string, Json>) };
  for (const [key, description] of Object.entries(fields)) {
    if (properties[key] !== undefined) properties[key] = { ...properties[key], description };
  }
  return { ...schema, properties };
}

/** `{ id: converted }` for the schema and the shared parts it refers to, with their references moved to `components`. */
function componentsOf(name: string, schema: z.ZodType, fields: Record<string, string>): Json {
  const { root, defs } = jsonSchemaOf(schema, "output");
  const provenance = defs["Provenance"] as Json | undefined;
  return {
    [name]: describeFields(root, fields),
    ...defs,
    ...(provenance !== undefined && { Provenance: describeFields(provenance, PROVENANCE_FIELDS) }),
  };
}

/** The parameters of a route as OpenAPI lists them: the path parts, then the query fields as the route parses them. */
export function parametersOf(route: ApiRouteDoc): Json[] {
  const path = route.pathParams.map(({ name, description }) => ({
    name,
    in: "path",
    required: true,
    description,
    schema: { type: "string" },
  }));
  if (route.query === null) return path;
  const { root } = jsonSchemaOf(route.query, "input");
  const required = new Set((root["required"] as string[] | undefined) ?? []);
  const query = Object.entries(root["properties"] as Record<string, Json>).map(([name, schema]) => {
    const { description, ...rest } = schema;
    return {
      name,
      in: "query",
      required: required.has(name),
      ...(description !== undefined && { description }),
      schema: rest,
    };
  });
  return [...path, ...query];
}

/** The errors that can say when to ask again. */
const RETRY_STATUSES = new Set<number>([HTTP_TOO_MANY_REQUESTS, HTTP_SERVICE_UNAVAILABLE]);

/** One response per status the route answers an error with, naming the codes it uses there. */
function errorResponses({ errors }: ApiRouteDoc): Json {
  const statuses = [...new Set(errors.map((code) => API_ERRORS[code].status))].sort();
  return Object.fromEntries(
    statuses.map((status) => {
      const codes = errors.filter((code) => API_ERRORS[code].status === status).map((code) => `\`${code}\``);
      return [
        `${status}`,
        {
          description: `Error. The \`error\` field is ${codes.join(" or ")}.`,
          ...(RETRY_STATUSES.has(status) && {
            headers: {
              "Retry-After": { description: "Seconds to wait before asking again.", schema: { type: "integer" } },
            },
          }),
          content: { "application/json": { schema: { $ref: `${SCHEMAS_REF}ApiError` } } },
        },
      ];
    }),
  );
}

/** The error body with each code documented: its meaning and the HTTP status it comes with. */
function apiErrorComponent(): Json {
  const { root } = jsonSchemaOf(apiErrorSchema, "output");
  const properties = root["properties"] as Record<string, Json>;
  properties["error"] = {
    type: "string",
    description: apiErrorSchema.shape.error.description ?? "",
    oneOf: Object.entries(API_ERRORS).map(([code, { status, meaning }]) => ({
      const: code,
      description: `HTTP ${status}. ${meaning}`,
    })),
  };
  return root;
}

type OpenApiInput = { baseUrl: string; routes: readonly ApiRouteDoc[] };

const INFO_DESCRIPTION = [
  "Read-only JSON routes of Angler Fills, a Solana trading screen. No key and no account.",
  "Every answer carries the source, the endpoint and the read time of its figures. Amounts are decimal strings, never floats; a field name carries its unit (`costBps` is basis points, `sizeUsd` is USD).",
  "Data by CoinGecko (https://www.coingecko.com/en/api). News by Angler.",
  "Every error is `{ error, message, fields? }`: `error` is a code from the table of error codes, `message` is one sentence for a person.",
].join("\n\n");

export function buildOpenApi({ baseUrl, routes }: OpenApiInput): Json {
  const answers = routes.map(({ answer }) => componentsOf(answer.name, answer.schema, answer.fields));
  const paths = Object.fromEntries(
    routes.map((route) => [
      route.path,
      {
        get: {
          operationId: route.operationId,
          summary: route.summary,
          description: `${route.description}\n\nExample: \`GET ${route.example}\``,
          tags: ["Read"],
          parameters: parametersOf(route),
          responses: {
            "200": {
              description: route.answer.name,
              content: { "application/json": { schema: { $ref: `${SCHEMAS_REF}${route.answer.name}` } } },
            },
            ...errorResponses(route),
          },
        },
      },
    ]),
  );
  const document = {
    openapi: OPENAPI_VERSION,
    info: {
      title: "Angler Fills API",
      version: "1",
      description: INFO_DESCRIPTION,
      license: { name: "MIT", identifier: "MIT" },
    },
    servers: [{ url: baseUrl }],
    tags: [{ name: "Read", description: "Read-only routes. Nothing here signs or sends a transaction." }],
    paths,
    components: { schemas: { ApiError: apiErrorComponent(), ...Object.assign({}, ...answers) } },
  };
  return JSON.parse(JSON.stringify(document).replaceAll(DEFS_REF, SCHEMAS_REF)) as Json;
}
