import { describe, expect, it } from "vitest";
import type { StoredModelSettings } from "../types";
import { applyChatOverrides } from "./chatOverrides";
import {
  DISPATCH_CONTEXT_RANGE,
  DISPATCH_MIN_CONTEXT,
  DISPATCH_SAMPLING_DEFAULTS,
  type DispatchSampling,
  dispatchFieldProblem,
  dispatchSamplingProblem,
  dispatchWindowOf,
  dispatchWindowReason,
  parseDispatchSampling,
  sameDispatchSampling,
  withDispatchSampling,
  withDispatchWindow,
} from "./dispatchSampling";

const MODEL: StoredModelSettings = {
  temperature: 0.8,
  topP: 0.95,
  topK: 20,
  minP: 0.1,
  repetitionPenalty: 1.2,
  maxTokens: 4096,
  nctx: 8192,
  ngl: 20,
  think: false,
};

describe("DISPATCH_SAMPLING_DEFAULTS", () => {
  it("is 0.3 temperature, 0.9 top P and 1.05 repetition penalty, with no optional field", () => {
    expect(DISPATCH_SAMPLING_DEFAULTS).toEqual({
      temperature: 0.3,
      topP: 0.9,
      repetitionPenalty: 1.05,
    });
  });

  it("is valid under the same bounds the model settings use", () => {
    expect(dispatchSamplingProblem(DISPATCH_SAMPLING_DEFAULTS)).toBeNull();
  });
});

describe("dispatchSamplingProblem", () => {
  it("accepts a profile at the edges of the bounds", () => {
    expect(
      dispatchSamplingProblem({
        temperature: 2,
        topP: 0,
        repetitionPenalty: 1,
        topK: 100,
        minP: 1,
        maxTokens: 256,
      }),
    ).toBeNull();
  });

  it("rejects a required field that is missing or out of range", () => {
    expect(dispatchSamplingProblem({ topP: 0.9, repetitionPenalty: 1.05 })).toBe(
      "Temperature must be between 0 and 2.",
    );
    expect(dispatchSamplingProblem({ temperature: 0.3, topP: 1.5, repetitionPenalty: 1.05 })).toBe(
      "Top P must be between 0 and 1.",
    );
    expect(dispatchSamplingProblem({ temperature: 0.3, topP: 0.9, repetitionPenalty: 0.5 })).toBe(
      "Repetition penalty must be between 1 and 2.",
    );
  });

  it("rejects an optional field that is set and out of range, but allows it unset", () => {
    const base = { temperature: 0.3, topP: 0.9, repetitionPenalty: 1.05 };
    expect(dispatchSamplingProblem({ ...base, topK: 0 })).toBe(
      "Top K must be between 1 and 100 (a whole number).",
    );
    expect(dispatchSamplingProblem({ ...base, maxTokens: 300.5 })).toBe(
      "Max tokens must be between 256 and 32768 (a whole number).",
    );
    expect(dispatchSamplingProblem({ ...base, minP: undefined })).toBeNull();
  });

  it("rejects text and non-finite numbers", () => {
    expect(
      dispatchSamplingProblem({ temperature: "hot", topP: 0.9, repetitionPenalty: 1 }),
    ).not.toBeNull();
    expect(
      dispatchSamplingProblem({ temperature: Number.NaN, topP: 0.9, repetitionPenalty: 1 }),
    ).not.toBeNull();
  });
});

describe("parseDispatchSampling", () => {
  it("reads a valid stored profile, keeping its optional fields", () => {
    expect(
      parseDispatchSampling({ temperature: 0.5, topP: 0.8, repetitionPenalty: 1.1, topK: 30 }),
    ).toEqual({ temperature: 0.5, topP: 0.8, repetitionPenalty: 1.1, topK: 30 });
  });

  it("reads as the defaults when nothing is stored", () => {
    expect(parseDispatchSampling(null)).toEqual(DISPATCH_SAMPLING_DEFAULTS);
    expect(parseDispatchSampling(undefined)).toEqual(DISPATCH_SAMPLING_DEFAULTS);
  });

  it("reads as the defaults for text, an array or an object with a bad field", () => {
    expect(parseDispatchSampling("0.3")).toEqual(DISPATCH_SAMPLING_DEFAULTS);
    expect(parseDispatchSampling([0.3, 0.9])).toEqual(DISPATCH_SAMPLING_DEFAULTS);
    expect(parseDispatchSampling({ temperature: 9, topP: 0.5, repetitionPenalty: 1 })).toEqual(
      DISPATCH_SAMPLING_DEFAULTS,
    );
  });

  it("does not mix a bad stored value with the good fields beside it", () => {
    expect(
      parseDispatchSampling({ temperature: 0.5, topP: 0.8, repetitionPenalty: 1.1, topK: 500 }),
    ).toEqual(DISPATCH_SAMPLING_DEFAULTS);
  });
});

describe("withDispatchSampling", () => {
  const profile: DispatchSampling = {
    temperature: 0.3,
    topP: 0.9,
    repetitionPenalty: 1.05,
  };

  it("puts the three profile fields over the model's values", () => {
    const merged = withDispatchSampling(MODEL, profile);
    expect(merged).toMatchObject({ temperature: 0.3, topP: 0.9, repetitionPenalty: 1.05 });
  });

  it("keeps the model's topK, minP and maxTokens when the profile leaves them unset", () => {
    const merged = withDispatchSampling(MODEL, profile);
    expect(merged).toMatchObject({ topK: 20, minP: 0.1, maxTokens: 4096 });
  });

  it("uses the profile's optional fields when they are set", () => {
    const merged = withDispatchSampling(MODEL, { ...profile, topK: 5, minP: 0.2, maxTokens: 512 });
    expect(merged).toMatchObject({ topK: 5, minP: 0.2, maxTokens: 512 });
  });

  it("never touches load settings", () => {
    const merged = withDispatchSampling(MODEL, { ...profile, maxTokens: 512 });
    expect(merged).toMatchObject({ nctx: 8192, ngl: 20, think: false });
  });

  it("is applied under the chat's overrides, which still win", () => {
    const merged = applyChatOverrides(withDispatchSampling(MODEL, profile), {
      temperature: 0.9,
    });
    expect(merged.temperature).toBe(0.9);
    expect(merged.topP).toBe(0.9);
  });
});

describe("sameDispatchSampling", () => {
  it("is true for the same values, whatever the order of the keys", () => {
    expect(
      sameDispatchSampling(
        { temperature: 0.3, topP: 0.9, repetitionPenalty: 1.05, topK: 20 },
        { topK: 20, repetitionPenalty: 1.05, topP: 0.9, temperature: 0.3 },
      ),
    ).toBe(true);
  });

  it("is true when both leave an optional field unset, and false when one sets it", () => {
    expect(
      sameDispatchSampling(DISPATCH_SAMPLING_DEFAULTS, {
        ...DISPATCH_SAMPLING_DEFAULTS,
        minP: undefined,
      }),
    ).toBe(true);
    expect(
      sameDispatchSampling(DISPATCH_SAMPLING_DEFAULTS, {
        ...DISPATCH_SAMPLING_DEFAULTS,
        minP: 0.1,
      }),
    ).toBe(false);
  });

  it("is false for a changed required value", () => {
    expect(
      sameDispatchSampling(DISPATCH_SAMPLING_DEFAULTS, {
        ...DISPATCH_SAMPLING_DEFAULTS,
        temperature: 0.5,
      }),
    ).toBe(false);
  });

  it("is false when one side sets the context window and the other leaves it unset", () => {
    expect(
      sameDispatchSampling(DISPATCH_SAMPLING_DEFAULTS, {
        ...DISPATCH_SAMPLING_DEFAULTS,
        contextWindow: 4096,
      }),
    ).toBe(false);
  });
});

describe("the Dispatch context window in the profile", () => {
  const base = { temperature: 0.3, topP: 0.9, repetitionPenalty: 1.05 };

  it("has a minimum of 8192 tokens, a multiple of the 512 step", () => {
    expect(DISPATCH_MIN_CONTEXT).toBe(8192);
    expect(DISPATCH_CONTEXT_RANGE).toEqual({ min: 8192, max: 131072, step: 512 });
    expect(DISPATCH_CONTEXT_RANGE.min % DISPATCH_CONTEXT_RANGE.step).toBe(0);
  });

  it("accepts a window at the edges of its bounds, 8192 and 131072 tokens", () => {
    expect(dispatchSamplingProblem({ ...base, contextWindow: 8192 })).toBeNull();
    expect(dispatchSamplingProblem({ ...base, contextWindow: 131072 })).toBeNull();
  });

  it("rejects a window below the minimum, with the message the card shows", () => {
    expect(dispatchSamplingProblem({ ...base, contextWindow: 4096 })).toBe(
      "Context window must be between 8192 and 131072 (a whole number).",
    );
    expect(dispatchSamplingProblem({ ...base, contextWindow: 8191 })).not.toBeNull();
  });

  it("rejects a window above the maximum, or one that is not a whole number", () => {
    expect(dispatchSamplingProblem({ ...base, contextWindow: 131073 })).not.toBeNull();
    expect(dispatchSamplingProblem({ ...base, contextWindow: 8192.5 })).not.toBeNull();
  });

  it("allows the window to be left unset", () => {
    expect(dispatchSamplingProblem({ ...base, contextWindow: undefined })).toBeNull();
  });

  it("parses a stored window at or above the minimum as it is", () => {
    expect(parseDispatchSampling({ ...base, contextWindow: 8192 })).toEqual({
      ...base,
      contextWindow: 8192,
    });
  });

  it("raises a stored window below the minimum to it, and keeps the rest of the profile", () => {
    const stored = {
      temperature: 0.5,
      topP: 0.8,
      repetitionPenalty: 1.1,
      topK: 30,
      contextWindow: 4096,
    };
    expect(parseDispatchSampling(stored)).toEqual({
      temperature: 0.5,
      topP: 0.8,
      repetitionPenalty: 1.1,
      topK: 30,
      contextWindow: DISPATCH_MIN_CONTEXT,
    });
  });

  it("still reads a bad field beside a raised window as the defaults as a whole", () => {
    expect(parseDispatchSampling({ ...base, topK: 500, contextWindow: 4096 })).toEqual(
      DISPATCH_SAMPLING_DEFAULTS,
    );
  });

  it("reads a window of a wrong type as the defaults, not as a raised one", () => {
    expect(parseDispatchSampling({ ...base, contextWindow: "4096" })).toEqual(
      DISPATCH_SAMPLING_DEFAULTS,
    );
  });

  it("leaves the window unset when the stored profile has none", () => {
    expect(parseDispatchSampling(base).contextWindow).toBeUndefined();
  });
});

describe("dispatchWindowOf", () => {
  const profile: DispatchSampling = { ...DISPATCH_SAMPLING_DEFAULTS };

  it("is the model's own window when the profile leaves the window unset", () => {
    expect(dispatchWindowOf(profile, 32768, null)).toBe(32768);
  });

  it("is 8K when the profile and the model leave it unknown", () => {
    expect(dispatchWindowOf(profile, null, null)).toBe(DISPATCH_MIN_CONTEXT);
  });

  it("is never below 8K, even for a smaller profile or model window", () => {
    expect(dispatchWindowOf({ ...profile, contextWindow: 4096 }, null, null)).toBe(8192);
    expect(dispatchWindowOf(profile, 4096, null)).toBe(8192);
  });

  it("is the profile's window when it is set and fits the model's native context", () => {
    expect(dispatchWindowOf({ ...profile, contextWindow: 16384 }, 8192, 32768)).toBe(16384);
  });

  it("is clamped to the model's native context when the window is larger", () => {
    expect(dispatchWindowOf({ ...profile, contextWindow: 16384 }, 8192, 8192)).toBe(8192);
  });

  it("is clamped to a native context below the minimum, so the turn can report it", () => {
    expect(dispatchWindowOf(profile, 4096, 4096)).toBe(4096);
  });
});

describe("withDispatchWindow", () => {
  const profile: DispatchSampling = { ...DISPATCH_SAMPLING_DEFAULTS, contextWindow: 16384 };

  it("replaces nctx with the Dispatch window, and keeps the other settings", () => {
    const merged = withDispatchWindow(MODEL, profile, null, false);
    expect(merged).toMatchObject({ nctx: 16384, ngl: 20, temperature: 0.8, think: false });
  });

  it("uses the model's own window, never below 8K, when the profile sets no window", () => {
    expect(
      withDispatchWindow({ ...MODEL, nctx: 4096 }, DISPATCH_SAMPLING_DEFAULTS, null, false).nctx,
    ).toBe(8192);
    expect(withDispatchWindow(MODEL, DISPATCH_SAMPLING_DEFAULTS, null, false).nctx).toBe(8192);
    expect(
      withDispatchWindow({ ...MODEL, nctx: 24576 }, DISPATCH_SAMPLING_DEFAULTS, null, false).nctx,
    ).toBe(24576);
  });

  it("clamps the window to the model's native context", () => {
    const merged = withDispatchWindow(MODEL, { ...profile, contextWindow: 65536 }, 4096, false);
    expect(merged.nctx).toBe(4096);
  });

  it("leaves a fixed window (a QAIRT bundle) alone", () => {
    const merged = withDispatchWindow(MODEL, profile, null, true);
    expect(merged).toBe(MODEL);
    expect(merged.nctx).toBe(8192);
  });

  it("does not copy the window through withDispatchSampling, which merges sampling only", () => {
    const merged = withDispatchSampling(MODEL, profile);
    expect(merged.nctx).toBe(8192);
  });
});

describe("dispatchWindowReason", () => {
  it("is null when the window is at least the minimum, or not known", () => {
    expect(dispatchWindowReason(8192, "m")).toBeNull();
    expect(dispatchWindowReason(32768, "m")).toBeNull();
    expect(dispatchWindowReason(null, "m")).toBeNull();
  });

  it("names the minimum and the model's window when the model supports less", () => {
    expect(dispatchWindowReason(4096, "Llama 3")).toBe(
      "Dispatch needs a context window of at least 8192 tokens, and Llama 3 supports only 4096.",
    );
  });
});

describe("dispatchFieldProblem", () => {
  it("accepts a value inside the bounds of its field", () => {
    expect(dispatchFieldProblem("topK", 40)).toBeNull();
    expect(dispatchFieldProblem("contextWindow", DISPATCH_MIN_CONTEXT)).toBeNull();
  });

  it("names a value outside the bounds of its own field", () => {
    expect(dispatchFieldProblem("contextWindow", 1024)).toContain("Context window");
    expect(dispatchFieldProblem("topK", 500)).toContain("Top K");
  });

  it("accepts an empty optional field, which unsets it", () => {
    expect(dispatchFieldProblem("maxTokens", null)).toBeNull();
    expect(dispatchFieldProblem("contextWindow", null)).toBeNull();
  });

  it("rejects an empty required field", () => {
    expect(dispatchFieldProblem("temperature", null)).toContain("Temperature");
  });
});
