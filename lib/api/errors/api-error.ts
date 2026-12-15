import "server-only";
import type { z } from "zod";
import { type ApiErrorBody } from "./error-body";
import { API_ERRORS, type ApiErrorCode } from "./error-codes";
import { fieldReasons } from "./field-reasons";
import { json } from "../json";

/** An error answer before it is sent: its status follows from the code. `headers` is `retry-after` when the answer says when to come back. */
export type ApiFailure = {
  status: number;
  body: ApiErrorBody;
  headers?: Record<string, string>;
};

type FailureExtras = Pick<ApiErrorBody, "fields" | "signature"> & { headers?: Record<string, string> };

export function apiFailure(code: ApiErrorCode, message: string, { headers, ...body }: FailureExtras = {}): ApiFailure {
  return {
    status: API_ERRORS[code].status,
    body: { error: code, message, ...body },
    ...(headers !== undefined && { headers }),
  };
}

export function failureResponse({ status, body, headers }: ApiFailure): ReturnType<typeof json> {
  return json(body, status, headers);
}

/** `name: reason; name: reason` */
function listFields(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([name, reason]) => `${name}: ${reason}`)
    .join("; ");
}

/** A request whose query or body (`input`) a schema refused: `fields` says what is wrong with each input. */
export function invalidInput(
  code: "invalid_query" | "invalid_body",
  issues: readonly z.core.$ZodIssue[],
  input: unknown,
): ApiFailure {
  const fields = fieldReasons(issues, input);
  return apiFailure(code, `The request is not valid: ${listFields(fields)}.`, { fields });
}

/** The same, for input lines that are already `name: reason`, like the issues of the headline engine. */
export function invalidQueryLines(lines: readonly string[]): ApiFailure {
  const fields = Object.fromEntries(
    lines.map((line) => {
      const colon = line.indexOf(": ");
      return colon === -1 ? ["request", line] : [line.slice(0, colon), line.slice(colon + 2)];
    }),
  );
  return apiFailure("invalid_query", `The request is not valid: ${listFields(fields)}.`, { fields });
}
