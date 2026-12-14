import { describe, expect, it } from "vitest";
import type { BenchmarkFile, BenchmarkPrompt, BenchmarkSuite } from "../types";
import {
  addKeyword,
  isPromptDraftDirty,
  isSuiteDraftDirty,
  moveItem,
  promptDraftOf,
  suiteDraftOf,
} from "./benchmarkDraft";

function file(id: string): BenchmarkFile {
  return {
    id,
    name: `${id}.txt`,
    kind: "text",
    size: 10,
    chars: 5,
    storedPath: `/lib/${id}`,
    sha256: id,
    createdAt: 0,
  };
}

const savedPrompt: BenchmarkPrompt = {
  id: "p1",
  name: "Capital",
  description: null,
  text: "What is the capital of France?",
  matchRule: "any",
  keywords: ["Paris"],
  files: [file("f1")],
  runCount: 2,
  createdAt: 0,
  updatedAt: 0,
};

const savedSuite: BenchmarkSuite = {
  id: "s1",
  name: "Smoke",
  description: null,
  mode: "conversation",
  warmupRuns: 1,
  repetitions: 3,
  steps: [
    { id: "st1", promptId: "p1", promptName: "Capital", promptFiles: [], files: [file("f2")] },
  ],
  runCount: 0,
  createdAt: 0,
  updatedAt: 0,
};

describe("isPromptDraftDirty", () => {
  it("is clean when the draft is the saved prompt", () => {
    expect(isPromptDraftDirty(promptDraftOf(savedPrompt), savedPrompt)).toBe(false);
  });

  it("is clean for a new prompt that has not been touched", () => {
    expect(isPromptDraftDirty(promptDraftOf(null), null)).toBe(false);
  });

  it("is dirty when any field differs", () => {
    const base = promptDraftOf(savedPrompt);
    expect(isPromptDraftDirty({ ...base, name: "Capitals" }, savedPrompt)).toBe(true);
    expect(isPromptDraftDirty({ ...base, text: "Other" }, savedPrompt)).toBe(true);
    expect(isPromptDraftDirty({ ...base, matchRule: "all" }, savedPrompt)).toBe(true);
    expect(isPromptDraftDirty({ ...base, description: "x" }, savedPrompt)).toBe(true);
  });

  it("is dirty when keywords change, including their order", () => {
    const base = promptDraftOf(savedPrompt);
    expect(isPromptDraftDirty({ ...base, keywords: [] }, savedPrompt)).toBe(true);
    expect(isPromptDraftDirty({ ...base, keywords: ["Paris", "France"] }, savedPrompt)).toBe(true);
  });

  it("is dirty when files are added or removed", () => {
    const base = promptDraftOf(savedPrompt);
    expect(isPromptDraftDirty({ ...base, files: [] }, savedPrompt)).toBe(true);
    expect(isPromptDraftDirty({ ...base, files: [...base.files, file("f9")] }, savedPrompt)).toBe(
      true,
    );
  });

  it("is dirty for a new prompt with a name typed", () => {
    expect(isPromptDraftDirty({ ...promptDraftOf(null), name: "A" }, null)).toBe(true);
  });
});

describe("isSuiteDraftDirty", () => {
  it("is clean when the draft is the saved suite", () => {
    expect(isSuiteDraftDirty(suiteDraftOf(savedSuite), savedSuite)).toBe(false);
  });

  it("is dirty when the mode or the counts change", () => {
    const base = suiteDraftOf(savedSuite);
    expect(isSuiteDraftDirty({ ...base, mode: "independent" }, savedSuite)).toBe(true);
    expect(isSuiteDraftDirty({ ...base, warmupRuns: 0 }, savedSuite)).toBe(true);
    expect(isSuiteDraftDirty({ ...base, repetitions: 5 }, savedSuite)).toBe(true);
  });

  it("is dirty when steps are added, removed, reordered or re-pointed", () => {
    const base = suiteDraftOf(savedSuite);
    const [step] = base.steps;
    expect(isSuiteDraftDirty({ ...base, steps: [] }, savedSuite)).toBe(true);
    expect(isSuiteDraftDirty({ ...base, steps: [...base.steps, step] }, savedSuite)).toBe(true);
    expect(isSuiteDraftDirty({ ...base, steps: [{ ...step, promptId: "p2" }] }, savedSuite)).toBe(
      true,
    );
    expect(isSuiteDraftDirty({ ...base, steps: [{ ...step, files: [] }] }, savedSuite)).toBe(true);
  });
});

describe("addKeyword", () => {
  it("adds a trimmed keyword", () => {
    expect(addKeyword(["Paris"], "  Lyon ")).toEqual(["Paris", "Lyon"]);
  });

  it("ignores a blank entry", () => {
    expect(addKeyword(["Paris"], "   ")).toEqual(["Paris"]);
  });

  it("ignores a keyword already there, whatever its case", () => {
    expect(addKeyword(["Paris"], "paris")).toEqual(["Paris"]);
  });
});

describe("moveItem", () => {
  it("swaps an item with its neighbour", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
  });

  it("leaves the order when moving past either end", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("returns a new array", () => {
    const list = ["a", "b"];
    expect(moveItem(list, 0, 1)).not.toBe(list);
    expect(list).toEqual(["a", "b"]);
  });
});
