import { describe, expect, it } from "vitest";
import {
  memoryBlocked,
  memoryNeededBytes,
  parseSwapPolicy,
  planSwap,
  shouldSwap,
} from "./toolModelSwap";

const GIB = 1024 ** 3;
const MODEL = 2 * GIB;
/** Free memory at the edge of the rule: 1.5 times the model plus 1.5 GiB. */
const EDGE = MODEL * 1.5 + 1.5 * GIB;

describe("shouldSwap", () => {
  it("always swaps under the always policy, however much memory is free", () => {
    expect(shouldSwap("always", MODEL, 64 * GIB)).toBe(true);
  });

  it("swaps under whenShort when free memory is below the edge", () => {
    expect(shouldSwap("whenShort", MODEL, EDGE - 1)).toBe(true);
  });

  it("keeps the chat model under whenShort when free memory is at or above the edge", () => {
    expect(shouldSwap("whenShort", MODEL, EDGE)).toBe(false);
    expect(shouldSwap("whenShort", MODEL, EDGE + GIB)).toBe(false);
  });
});

describe("planSwap", () => {
  it("has nothing to swap when no chat model is loaded", () => {
    expect(planSwap(null, "always", MODEL, 0)).toBe(false);
    expect(planSwap(null, "whenShort", MODEL, 0)).toBe(false);
  });

  it("swaps the loaded chat model by the policy", () => {
    expect(planSwap("qwen", "always", MODEL, 64 * GIB)).toBe(true);
    expect(planSwap("qwen", "whenShort", MODEL, 64 * GIB)).toBe(false);
  });

  it("frees the chat model when free memory is unknown, to be safe", () => {
    expect(planSwap("qwen", "whenShort", MODEL, null)).toBe(true);
  });
});

describe("memoryBlocked", () => {
  it("blocks a job with no chat model to free when free memory is below what it needs", () => {
    expect(memoryBlocked(null, MODEL, memoryNeededBytes(MODEL) - 1)).toBe(true);
  });

  it("does not block when the memory fits, or when a chat model can be freed", () => {
    expect(memoryBlocked(null, MODEL, memoryNeededBytes(MODEL))).toBe(false);
    expect(memoryBlocked("qwen", MODEL, 0)).toBe(false);
  });

  it("never blocks when free memory is unknown", () => {
    expect(memoryBlocked(null, MODEL, null)).toBe(false);
  });
});

describe("parseSwapPolicy", () => {
  it("reads always, and reads anything else as the default whenShort", () => {
    expect(parseSwapPolicy("always")).toBe("always");
    expect(parseSwapPolicy("whenShort")).toBe("whenShort");
    expect(parseSwapPolicy("sometimes")).toBe("whenShort");
    expect(parseSwapPolicy(null)).toBe("whenShort");
  });
});
