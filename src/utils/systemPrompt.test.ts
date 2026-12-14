import { describe, expect, it } from "vitest";
import type { SystemPromptBlock } from "../types";
import {
  blocksOf,
  composeSystemPrompt,
  estimateTokens,
  fileSection,
  formatSize,
  knownBlocks,
  removalNeedsConfirm,
  withSystemBlocks,
} from "./systemPrompt";

/** Reads succeed for known paths and fail for everything else. */
const files: Record<string, string> = { "C:/notes/persona.md": "  Be terse.  " };
const readFile = async (path: string) => {
  if (path in files) return files[path];
  throw new Error("not found");
};

function compose(blocks: SystemPromptBlock[]) {
  return composeSystemPrompt(blocks, { readFile });
}

/** Blocks saved by an older version: the removed kinds the type no longer has. */
const OLD_BLOCKS = [
  { id: "d", kind: "datetime" },
  { id: "p", kind: "platform" },
] as unknown as SystemPromptBlock[];

describe("composeSystemPrompt", () => {
  it("joins blocks in order with a blank line", async () => {
    const result = await compose([
      { id: "1", kind: "text", text: "You are helpful." },
      { id: "2", kind: "text", text: "Answer in French." },
    ]);
    expect(result.prompt).toBe("You are helpful.\n\nAnswer in French.");
    expect(result.skipped).toEqual([]);
  });

  it("skips empty and whitespace-only text blocks", async () => {
    const result = await compose([
      { id: "1", kind: "text", text: "   " },
      { id: "2", kind: "text", text: "Keep this." },
      { id: "3", kind: "text", text: "" },
    ]);
    expect(result.prompt).toBe("Keep this.");
  });

  it("adds no date, time or platform line", async () => {
    const result = await compose([{ id: "1", kind: "text", text: "Base." }]);
    expect(result.prompt).toBe("Base.");
    expect(result.prompt).not.toMatch(/\d{4}/);
    expect(result.prompt).not.toMatch(/Current date|Platform:/);
  });

  it("drops saved date and platform blocks from the prompt", async () => {
    const result = await compose([{ id: "1", kind: "text", text: "Base." }, ...OLD_BLOCKS]);
    expect(result.prompt).toBe("Base.");
  });

  it("wraps file contents in delimiters and reads them on every send", async () => {
    const result = await compose([
      { id: "1", kind: "file", path: "C:/notes/persona.md", name: "persona.md" },
    ]);
    expect(result.prompt).toBe("--- file: persona.md ---\nBe terse.\n--- end of file ---");
  });

  it("skips a file that cannot be read and reports its name", async () => {
    const result = await compose([
      { id: "1", kind: "text", text: "Base." },
      { id: "2", kind: "file", path: "C:/gone.txt", name: "gone.txt" },
    ]);
    expect(result.prompt).toBe("Base.");
    expect(result.skipped).toEqual(["gone.txt"]);
  });
});

describe("saved blocks of a removed kind", () => {
  it("drops blocks whose kind is no longer known and keeps the rest in order", () => {
    const blocks = [
      { id: "a", kind: "text", text: "Hi." },
      { id: "d", kind: "datetime" },
      { id: "p", kind: "platform" },
      { id: "f", kind: "file", path: "C:/a.md", name: "a.md" },
    ];
    expect(knownBlocks(blocks)).toEqual([
      { id: "a", kind: "text", text: "Hi." },
      { id: "f", kind: "file", path: "C:/a.md", name: "a.md" },
    ]);
  });

  it("drops anything that is not a block object", () => {
    expect(knownBlocks([null, "text", 3, { id: "x" }])).toEqual([]);
  });

  it("drops the removed kinds from saved blocks", () => {
    expect(blocksOf({ systemBlocks: OLD_BLOCKS })).toEqual([]);
  });

  it("keeps the text block next to a removed one when settings are read", () => {
    const blocks: SystemPromptBlock[] = [
      { id: "t", kind: "text", text: "Be brief." },
      ...OLD_BLOCKS,
    ];
    expect(withSystemBlocks({ systemBlocks: blocks, temperature: 0.2 }).systemBlocks).toEqual([
      { id: "t", kind: "text", text: "Be brief." },
    ]);
  });
});

describe("legacy system prompt", () => {
  it("turns a saved single-text prompt into one text block", () => {
    expect(blocksOf({ systemPrompt: "Be brief." })).toEqual([
      { id: "legacy-text", kind: "text", text: "Be brief." },
    ]);
  });

  it("returns no blocks for an empty legacy prompt", () => {
    expect(blocksOf({ systemPrompt: "   " })).toEqual([]);
  });

  it("prefers saved blocks over the legacy field", () => {
    const blocks: SystemPromptBlock[] = [{ id: "a", kind: "text", text: "new" }];
    expect(blocksOf({ systemPrompt: "old", systemBlocks: blocks })).toEqual(blocks);
  });

  it("drops the legacy field when settings are migrated", () => {
    const migrated = withSystemBlocks({ systemPrompt: "Be brief.", temperature: 0.2 });
    expect(migrated).not.toHaveProperty("systemPrompt");
    expect(migrated.temperature).toBe(0.2);
    expect(migrated.systemBlocks).toHaveLength(1);
  });
});

describe("removalNeedsConfirm", () => {
  it("asks for a text block that holds text", () => {
    expect(removalNeedsConfirm({ id: "1", kind: "text", text: "Be brief." })).toBe(true);
  });

  it("does not ask for an empty or whitespace-only text block", () => {
    expect(removalNeedsConfirm({ id: "1", kind: "text", text: "" })).toBe(false);
    expect(removalNeedsConfirm({ id: "2", kind: "text", text: "  \n " })).toBe(false);
  });

  it("always asks for an attached file", () => {
    expect(removalNeedsConfirm({ id: "3", kind: "file", path: "C:/a.md", name: "a.md" })).toBe(
      true,
    );
  });
});

describe("helpers", () => {
  it("estimates about four characters per token", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });

  it("formats file sizes", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(1536)).toBe("1.5 KB");
  });

  it("builds the file section", () => {
    expect(fileSection("a.md", "x\n")).toBe("--- file: a.md ---\nx\n--- end of file ---");
  });
});
