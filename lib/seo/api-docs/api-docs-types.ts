import type { z } from "zod";
import type { ApiErrorCode } from "@/lib/api/errors/error-codes";
import type { RateLimitGroup } from "@/lib/rate-limit/groups";

/** The values the example URLs of the documents are made of: this deployment's defaults, so every example is a request that works. */
export type ExampleInputs = {
  token: string;
  /** The network's native mint: the token the swap example sells. */
  solMint: string;
  /** What the search example looks for: the token's symbol when the recording names it, else its mint. */
  searchText: string;
  /** An example wallet of the deployment (or its demo wallet); null when it has none. */
  wallet: string | null;
  rule: { minImportance: number; sizeUsd: string; holdingMinutes: number; maxCostBps: string };
};

/** One read route of the public API, as both documents describe it. */
export type ApiRouteDoc = {
  operationId: string;
  /** OpenAPI path template, such as `/api/report/{wallet}`. */
  path: string;
  summary: string;
  description: string;
  /** The parts of the path, each described. */
  pathParams: readonly { name: string; description: string }[];
  /** The query as the route parses it; null for a route with none. */
  query: z.ZodType | null;
  answer: { name: string; schema: z.ZodType; fields: Record<string, string> };
  /** A working request, path and query, with this deployment's values. */
  example: string;
  /** The rate limit group the route is counted in. Null for a route that is not limited. */
  limit: RateLimitGroup | null;
  /** The error codes the route answers with. */
  errors: readonly ApiErrorCode[];
};
