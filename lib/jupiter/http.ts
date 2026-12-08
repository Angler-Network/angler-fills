import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { JupiterError } from "./client";

const NO_STORE = { "cache-control": "no-store" };

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** Maps a failure to a response without leaking internals: Jupiter's own message for a rejected request, a fixed text otherwise. */
export function errorResponse(error: unknown) {
  if (error instanceof JupiterError) return json({ error: error.message }, error.status >= 500 ? 502 : 400);
  if (error instanceof ZodError)
    return json({ error: "Jupiter returned a response this app does not understand." }, 502);
  return json({ error: "The swap service is unavailable." }, 502);
}
