export type AnglerErrorKind = "http" | "rate_limit" | "timeout" | "network" | "schema" | "fixture" | "config" | "input";

/** Carries the failing path and status. It never carries the API key: the key travels in a header and is stripped from any text echoed back. */
export class AnglerError extends Error {
  readonly kind: AnglerErrorKind;
  readonly endpoint: string;
  readonly status: number | undefined;
  /** The cause alone, without the kind and the path. Our own text, never an upstream body. */
  readonly detail: string;

  constructor(kind: AnglerErrorKind, endpoint: string, detail: string, status?: number) {
    super(`Angler ${kind} error on ${endpoint}${status === undefined ? "" : ` (${status})`}: ${detail}`);
    this.name = "AnglerError";
    this.kind = kind;
    this.endpoint = endpoint;
    this.status = status;
    this.detail = detail;
  }
}
