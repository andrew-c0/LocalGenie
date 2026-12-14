import { describe, expect, it } from "vitest";
import { numberProblem, withProblem } from "./settingProblems";

const TOKENS = { label: "Max tokens", min: 256, max: 32768, whole: true };

describe("numberProblem", () => {
  it("accepts a whole number inside the range", () => {
    expect(numberProblem(TOKENS, 2048, true)).toBeNull();
    expect(numberProblem(TOKENS, 256, true)).toBeNull();
    expect(numberProblem(TOKENS, 32768, true)).toBeNull();
  });

  it("rejects a number outside the range instead of clamping it", () => {
    expect(numberProblem(TOKENS, 100, true)).toBe("Max tokens must be between 256 and 32768.");
    expect(numberProblem(TOKENS, 99999, true)).toBe("Max tokens must be between 256 and 32768.");
  });

  it("rejects a fraction where a whole number is needed", () => {
    expect(numberProblem(TOKENS, 300.5, true)).toBe(
      "Max tokens must be a whole number from 256 to 32768.",
    );
  });

  it("accepts a fraction where the range is not whole", () => {
    const probability = { label: "Min draft probability", min: 0, max: 1 };
    expect(numberProblem(probability, 0.35, true)).toBeNull();
  });

  it("treats an empty value as valid only for an optional setting", () => {
    expect(numberProblem(TOKENS, null, true)).toBeNull();
    expect(numberProblem(TOKENS, null, false)).toBe("Enter a number from 256 to 32768.");
  });

  it("rejects a value that is not finite", () => {
    expect(numberProblem(TOKENS, Number.NaN, true)).toBe("Enter a number from 256 to 32768.");
    expect(numberProblem(TOKENS, Number.POSITIVE_INFINITY, true)).toBe(
      "Enter a number from 256 to 32768.",
    );
  });

  it("accepts the bounds of a negative range", () => {
    const penalty = { label: "Presence penalty", min: -2, max: 2 };
    expect(numberProblem(penalty, -2, true)).toBeNull();
    expect(numberProblem(penalty, -2.5, true)).toBe("Presence penalty must be between -2 and 2.");
  });
});

describe("withProblem", () => {
  it("sets one key and keeps the others", () => {
    const before: Partial<Record<"topK" | "seed", string>> = { topK: "Top K is wrong." };
    expect(withProblem(before, "seed", "Seed is wrong.")).toEqual({
      topK: "Top K is wrong.",
      seed: "Seed is wrong.",
    });
  });

  it("clears one key and keeps the others", () => {
    const before: Partial<Record<"topK" | "seed", string>> = {
      topK: "Top K is wrong.",
      seed: "Seed is wrong.",
    };
    expect(withProblem(before, "topK", null)).toEqual({ seed: "Seed is wrong." });
  });

  it("does not change the map it was given", () => {
    const before: Partial<Record<"topK", string>> = { topK: "Top K is wrong." };
    withProblem(before, "topK", null);
    expect(before).toEqual({ topK: "Top K is wrong." });
  });
});
