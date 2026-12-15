import type { z } from "zod";

type Issue = z.core.$ZodIssue;

/** The bound that was broken, in the unit of the value: "must be at most 100", "must have at most 8 characters". */
function boundReason(issue: Extract<Issue, { code: "too_small" | "too_big" }>): string {
  const small = issue.code === "too_small";
  const bound = small ? issue.minimum : issue.maximum;
  if (issue.origin === "string") {
    return small && Number(bound) === 1
      ? "must not be empty"
      : `must have at ${small ? "least" : "most"} ${bound} characters`;
  }
  const relation = small ? (issue.inclusive ? "at least" : "above") : issue.inclusive ? "at most" : "below";
  return `must be ${relation} ${bound}`;
}

const TYPE_WORDS: Record<string, string> = {
  string: "a string",
  number: "a number",
  int: "an integer",
  boolean: "true or false",
  object: "a JSON object",
  array: "an array",
};

/** A short reason for one broken rule, in the words of a reader of the API rather than of zod. */
function reasonOf(issue: Issue): string {
  switch (issue.code) {
    case "invalid_type":
      return `must be ${TYPE_WORDS[issue.expected] ?? issue.expected}`;
    case "invalid_value":
      return `must be one of ${issue.values.join(", ")}`;
    case "too_small":
    case "too_big":
      return boundReason(issue);
    default:
      return issue.message;
  }
}

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let value = input;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return value;
}

/**
 * One reason for each field a schema refused, by the field's path ("sizeUsd", "rule.token"). A field that is not in
 * `input` is "required", whatever rule it would have broken. The first reason of a field wins.
 */
export function fieldReasons(issues: readonly Issue[], input: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const name = issue.path.join(".") || "request";
    fields[name] ??= issue.path.length > 0 && valueAt(input, issue.path) === undefined ? "required" : reasonOf(issue);
  }
  return fields;
}
