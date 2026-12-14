import { describe, expect, it } from "vitest";
import { hubSearchUrlOf } from "./hubSearchLink";

describe("hubSearchUrlOf", () => {
  it("puts the trimmed text in the search parameter", () => {
    expect(hubSearchUrlOf("/models/huggingface", "  qwen 2.5 ")).toBe(
      "/models/huggingface?search=qwen%202.5",
    );
  });

  it("encodes characters that would end the parameter", () => {
    expect(hubSearchUrlOf("/models/huggingface", "a&b=c")).toBe(
      "/models/huggingface?search=a%26b%3Dc",
    );
  });

  it("gives null for a blank query", () => {
    expect(hubSearchUrlOf("/models/huggingface", "   ")).toBeNull();
    expect(hubSearchUrlOf("/models/huggingface", "")).toBeNull();
  });
});
