/** The server chose not to make an upstream call now, and says in minutes when to ask again. */
export class BusyError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(message);
  }
}
