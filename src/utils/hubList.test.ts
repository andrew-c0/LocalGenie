import { describe, expect, it } from "vitest";
import { hubDetailStatusOf } from "./hubList";

describe("hubDetailStatusOf", () => {
  it("is ready once the item is in the list", () => {
    expect(hubDetailStatusOf({ hasItem: true, error: "offline", isListRead: true })).toBe("ready");
  });

  it("is an error while the list failed and has no such item", () => {
    expect(hubDetailStatusOf({ hasItem: false, error: "offline", isListRead: false })).toBe(
      "error",
    );
  });

  it("is loading until the list has been read once", () => {
    expect(hubDetailStatusOf({ hasItem: false, error: null, isListRead: false })).toBe("loading");
  });

  it("is not found when the list was read and has no such item", () => {
    expect(hubDetailStatusOf({ hasItem: false, error: null, isListRead: true })).toBe("notFound");
  });
});
