/** The engine was given input it cannot run on. `issues` is one line per field, for the page to show. */
export class HeadlineInputError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid headline input: ${issues.join("; ")}`);
    this.name = "HeadlineInputError";
    this.issues = issues;
  }
}
