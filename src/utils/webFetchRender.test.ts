import { describe, expect, it } from "vitest";
import { DEFAULT_RENDER_PAGES, parseRenderPages } from "./webFetchRender";

describe("parseRenderPages", () => {
  it("is on by default", () => {
    expect(DEFAULT_RENDER_PAGES).toBe(true);
  });

  it("reads a stored true and a stored false as saved", () => {
    expect(parseRenderPages(true)).toBe(true);
    expect(parseRenderPages(false)).toBe(false);
  });

  it("reads nothing saved as on", () => {
    expect(parseRenderPages(null)).toBe(true);
    expect(parseRenderPages(undefined)).toBe(true);
  });

  it("reads anything that is not a boolean as on", () => {
    expect(parseRenderPages("false")).toBe(true);
    expect(parseRenderPages("")).toBe(true);
    expect(parseRenderPages(0)).toBe(true);
    expect(parseRenderPages(1)).toBe(true);
    expect(parseRenderPages({ enabled: false })).toBe(true);
    expect(parseRenderPages([false])).toBe(true);
  });
});
