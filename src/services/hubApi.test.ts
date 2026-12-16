import { describe, expect, it } from "vitest";
import { buildHubQuery } from "./hubApi";

describe("buildHubQuery", () => {
  it("lists the card fields and no file list by default", () => {
    const params = new URLSearchParams(buildHubQuery({ tags: ["gguf"] }));
    expect(params.getAll("filter")).toEqual(["gguf"]);
    expect(params.getAll("expand[]")).toEqual([
      "downloads",
      "likes",
      "tags",
      "lastModified",
      "gated",
      "safetensors",
      "gguf",
    ]);
  });

  it("asks for the file list only when the query says so", () => {
    const params = new URLSearchParams(buildHubQuery({ siblings: true }));
    expect(params.getAll("expand[]")).toContain("siblings");
    expect(params.getAll("expand[]")).toContain("gated");
  });

  it("sends the search, the sort and the direction", () => {
    const params = new URLSearchParams(
      buildHubQuery({ search: "ocr", sort: "downloads", ascending: false, limit: 30 }),
    );
    expect(params.get("search")).toBe("ocr");
    expect(params.get("sort")).toBe("downloads");
    expect(params.get("direction")).toBe("-1");
    expect(params.get("limit")).toBe("30");
  });
});
