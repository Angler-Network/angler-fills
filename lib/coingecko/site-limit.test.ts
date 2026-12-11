import { beforeEach, describe, expect, it } from "vitest";
import { resetSiteLimit, SiteLimitError, takeSiteCall } from "./site-limit";

const T0 = 1_800_000_000_000;

beforeEach(resetSiteLimit);

describe("takeSiteCall", () => {
  it("lets the calls of one minute through up to the limit and refuses the next with the seconds to wait", () => {
    for (let call = 0; call < 3; call += 1) takeSiteCall(3, "/x", T0 + call * 1000);
    const refused = (() => {
      try {
        takeSiteCall(3, "/x", T0 + 10_000);
        return null;
      } catch (error) {
        return error;
      }
    })();
    expect(refused).toBeInstanceOf(SiteLimitError);
    expect(refused).toMatchObject({ kind: "rate_limit", retryAfterSeconds: 50 });
  });

  it("frees a call when its minute has passed", () => {
    takeSiteCall(1, "/x", T0);
    expect(() => takeSiteCall(1, "/x", T0 + 59_999)).toThrow(SiteLimitError);
    expect(() => takeSiteCall(1, "/x", T0 + 60_000)).not.toThrow();
  });

  it("counts nothing for a refused call", () => {
    takeSiteCall(1, "/x", T0);
    expect(() => takeSiteCall(1, "/x", T0 + 1)).toThrow(SiteLimitError);
    expect(() => takeSiteCall(1, "/x", T0 + 60_000)).not.toThrow();
    expect(() => takeSiteCall(1, "/x", T0 + 60_001)).toThrow(SiteLimitError);
  });
});
