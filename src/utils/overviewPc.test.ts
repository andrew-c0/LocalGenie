import { describe, expect, it } from "vitest";
import type { ChatSession, Message, ModelInfo } from "../types";
import { lastReplyTokensPerSec, loadedFactsLineOf, loadedModelOf, memoryUseOf } from "./overviewPc";

const GB = 1_073_741_824;

const MODELS: ModelInfo[] = [
  { name: "unsloth/gemma-4-E4B-it-GGUF:Q4_0", size: "2.5 GB", source: "hf", precisions: ["Q4_0"] },
  { name: "other/llama-GGUF", size: "1 GB", source: "hf", precisions: [] },
];

function reply(
  id: string,
  timestamp: number,
  modelId: string,
  tokens: number,
  ms: number,
): Message {
  return {
    id,
    role: "assistant",
    content: "hi",
    timestamp,
    modelId,
    stats: { timeToFirstToken: 100, totalTime: ms, tokenCount: tokens, promptChars: 4 },
  };
}

function session(messages: Message[]): ChatSession {
  return {
    id: "s",
    title: "t",
    messages,
    contextChars: 0,
    createdAt: 0,
    updatedAt: 0,
    pinned: false,
  };
}

describe("loadedModelOf", () => {
  it("is null when nothing is loaded", () => {
    expect(loadedModelOf([], null, MODELS)).toBeNull();
  });

  it("uses the active model, else the first loaded one", () => {
    expect(loadedModelOf(["a", "b"], "b", MODELS)?.name).toBe("b");
    expect(loadedModelOf(["a", "b"], null, MODELS)?.name).toBe("a");
  });

  it("reads the precision from the id suffix, else from the installed model", () => {
    expect(loadedModelOf(["gemma-4-E4B-it-GGUF:Q4_K_M"], null, MODELS)?.precision).toBe("Q4_K_M");
    expect(loadedModelOf(["gemma-4-E4B-it-GGUF"], null, MODELS)?.precision).toBe("Q4_0");
    expect(loadedModelOf(["llama-GGUF"], null, MODELS)?.precision).toBeNull();
  });

  it("compares by key, so a path and a precision do not matter", () => {
    expect(loadedModelOf(["gemma-4-E4B-it-GGUF"], null, MODELS)?.key).toBe("gemma-4-E4B-it-GGUF");
  });
});

describe("lastReplyTokensPerSec", () => {
  it("reads the newest reply of the loaded model across conversations", () => {
    const sessions = [
      session([reply("old", 100, "org/gemma-4-E4B-it-GGUF", 100, 10_000)]),
      session([reply("new", 200, "gemma-4-E4B-it-GGUF:Q4_0", 380, 10_000)]),
    ];
    expect(lastReplyTokensPerSec(sessions, "gemma-4-E4B-it-GGUF")).toBeCloseTo(38);
  });

  it("ignores replies of another model and replies without stats", () => {
    const sessions = [
      session([
        reply("other", 300, "other/llama-GGUF", 500, 1000),
        { ...reply("bare", 400, "gemma-4-E4B-it-GGUF", 1, 1000), stats: undefined },
      ]),
    ];
    expect(lastReplyTokensPerSec(sessions, "gemma-4-E4B-it-GGUF")).toBeNull();
  });
});

describe("memoryUseOf", () => {
  it("gives the used bytes, the total and the share", () => {
    const use = memoryUseOf({ totalBytes: 32 * GB, availableBytes: 8 * GB });
    expect(use?.usedBytes).toBe(24 * GB);
    expect(use?.percent).toBeCloseTo(75);
  });

  it("is null while the total is unknown", () => {
    expect(memoryUseOf(null)).toBeNull();
    expect(memoryUseOf({ totalBytes: 0, availableBytes: 0 })).toBeNull();
  });
});

describe("loadedFactsLineOf", () => {
  it("joins the known facts", () => {
    expect(loadedFactsLineOf("gpu", "Q4_0", 38.4)).toBe("GPU · Q4_0 · 38 tok/s");
  });

  it("leaves out what is unknown", () => {
    expect(loadedFactsLineOf(null, null, null)).toBe("");
    expect(loadedFactsLineOf("npu", null, null)).toBe("NPU");
  });
});
