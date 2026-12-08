import { describe, expect, it } from "vitest";
import { findTermOf } from "./webFetchFind";

describe("findTermOf", () => {
  it("returns the trimmed term when the call names one", () => {
    expect(findTermOf({ url: "https://x.test", find: "  pricing  " })).toBe("pricing");
  });

  it("returns null when the find argument is left out, blank or not a string", () => {
    expect(findTermOf({ url: "https://x.test" })).toBeNull();
    expect(findTermOf({ url: "https://x.test", find: "   " })).toBeNull();
    expect(findTermOf({ url: "https://x.test", find: "" })).toBeNull();
    expect(findTermOf({ url: "https://x.test", find: 3 })).toBeNull();
  });

  it("returns null for arguments that are not an object", () => {
    expect(findTermOf(null)).toBeNull();
  });
});
