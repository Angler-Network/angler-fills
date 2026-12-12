import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { getApiJson, readApiJson } from "./read-json";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: "rate_limited", message: "Too many requests. Try again in a moment." }), {
    status,
    headers,
  });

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

describe("getApiJson when the request never reaches the server", () => {
  const schema = z.object({});
  const NO_SIGNAL = new AbortController().signal;

  it("says there is no connection in words, not the browser's text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    await expect(getApiJson("/api/x", schema, NO_SIGNAL, { failed: "f", unreadable: "u" })).rejects.toThrow(
      "No connection. Try again.",
    );
  });

  it("leaves an abort an abort, so a cancelled request is not shown as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new DOMException("aborted", "AbortError"))),
    );
    await expect(getApiJson("/api/x", schema, NO_SIGNAL, { failed: "f", unreadable: "u" })).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("keeps the message of any other rejection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("proxy refused"))),
    );
    await expect(getApiJson("/api/x", schema, NO_SIGNAL, { failed: "f", unreadable: "u" })).rejects.toThrow(
      "proxy refused",
    );
  });
});
