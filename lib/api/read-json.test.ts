import { describe, expect, it } from "vitest";
import { readApiJson } from "./read-json";

const answer = (status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: "Too many requests. Try again in a moment." }), { status, headers });

describe("readApiJson", () => {
  it.each([
    [
      "a 429 with retry-after names the seconds",
      answer(429, { "retry-after": "35" }),
      "Too many requests. Try again in 35 s.",
    ],
    ["a 429 without retry-after keeps the server text", answer(429), "Too many requests. Try again in a moment."],
    [
      "a 429 with an HTTP-date retry-after keeps the server text",
      answer(429, { "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" }),
      "Too many requests. Try again in a moment.",
    ],
    [
      "another failure keeps the server text",
      answer(502, { "retry-after": "35" }),
      "Too many requests. Try again in a moment.",
    ],
  ])("%s", async (_name, response, text) => {
    await expect(readApiJson(response, "fallback")).rejects.toThrow(text);
  });
});
