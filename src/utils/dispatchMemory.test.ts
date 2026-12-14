import { describe, expect, it } from "vitest";
import type { DispatchMemory, DispatchTask } from "../types";
import { tokensOfChars } from "./contextUsage";
import {
  activeEntriesOf,
  activeMemoryOf,
  DISPATCH_REMEMBER,
  dispatchMemoryBlock,
  dispatchMemoryText,
  MEMORY_ACTIVE_CHARS_MAX,
  MEMORY_ACTIVE_MAX,
  MEMORY_BLOCK_ID,
  MEMORY_ENTRY_MAX_CHARS,
  MEMORY_HEADING,
  memoryCounterText,
  memoryEntryError,
  memoryInUse,
  memoryOnFor,
  memorySaveProblem,
  memorySnapshot,
  memorySwitchNote,
  memoryTokens,
  parseRememberCall,
  REMEMBER_TOOL,
  suggestionsOf,
  suggestionsWaitingText,
} from "./dispatchMemory";

function entry(
  id: string,
  content: string,
  status: DispatchMemory["status"] = "active",
): DispatchMemory {
  return { id, content, status, sourceTaskId: null, createdAt: 1, updatedAt: 1 };
}

/** Active entries with `count` short facts, numbered from 1. */
function activeEntries(count: number, length = 10): DispatchMemory[] {
  return Array.from({ length: count }, (_, index) =>
    entry(`a${index}`, `F${index}`.padEnd(length, "x")),
  );
}

describe("parseRememberCall", () => {
  it("reads the fact and trims it", () => {
    expect(
      parseRememberCall({ arguments: JSON.stringify({ fact: "  Lives in Lisbon  " }) }),
    ).toEqual({
      ok: true,
      fact: "Lives in Lisbon",
    });
  });

  it("refuses a missing, empty or non-text fact, naming the argument", () => {
    for (const args of ["{}", '{"fact":"   "}', '{"fact":3}', "not json"]) {
      const parsed = parseRememberCall({ arguments: args });
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error).toContain('"fact"');
    }
  });

  it("refuses a fact longer than 200 characters, and counts characters not code units", () => {
    const long = parseRememberCall({ arguments: JSON.stringify({ fact: "x".repeat(201) }) });
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.error).toContain(`${MEMORY_ENTRY_MAX_CHARS} characters`);

    const exact = "😀".repeat(200);
    expect(parseRememberCall({ arguments: JSON.stringify({ fact: exact }) }).ok).toBe(true);
  });
});

describe("the remember tool definition", () => {
  it("is named remember with one required fact, and says the user reviews it", () => {
    expect(REMEMBER_TOOL.function.name).toBe(DISPATCH_REMEMBER);
    expect(REMEMBER_TOOL.function.description).toContain("The user reviews it before it is used");
    expect(REMEMBER_TOOL.function.parameters).toMatchObject({
      required: ["fact"],
      properties: { fact: { type: "string" } },
    });
  });
});

describe("gating", () => {
  const task = { useMemory: true, memory: ["Lives in Lisbon"] } as Pick<
    DispatchTask,
    "useMemory" | "memory"
  >;

  it("uses memory only when the global switch and the conversation both allow it", () => {
    expect(memoryOnFor(task, true)).toBe(true);
    expect(memoryOnFor(task, false)).toBe(false);
    expect(memoryOnFor({ useMemory: false }, true)).toBe(false);
  });

  it("gives the snapshot when memory is on, and nothing when it is off", () => {
    expect(memoryInUse(task, true)).toEqual(["Lives in Lisbon"]);
    expect(memoryInUse(task, false)).toEqual([]);
    expect(memoryInUse({ ...task, useMemory: false }, true)).toEqual([]);
  });

  it("takes a snapshot of the active entries only, and none when the decision is off", () => {
    const entries = [entry("a", "Active"), entry("s", "Suggested", "suggested")];
    expect(memorySnapshot(entries, true)).toEqual(["Active"]);
    expect(memorySnapshot(entries, false)).toEqual([]);
  });

  it("splits the list into active entries and suggestions, keeping their order", () => {
    const entries = [entry("s1", "S1", "suggested"), entry("a1", "A1"), entry("a2", "A2")];
    expect(activeEntriesOf(entries).map((item) => item.id)).toEqual(["a1", "a2"]);
    expect(suggestionsOf(entries).map((item) => item.id)).toEqual(["s1"]);
    expect(activeMemoryOf(entries)).toEqual(["A1", "A2"]);
  });
});

describe("the memory block", () => {
  it("is null for no entries, so no block is sent", () => {
    expect(dispatchMemoryText([])).toBeNull();
    expect(dispatchMemoryBlock([])).toBeNull();
    expect(memoryTokens([])).toBe(0);
  });

  it("starts with the heading, then one '- ' line per entry in the order given", () => {
    expect(dispatchMemoryText(["Lives in Lisbon", "Prefers short answers"])).toBe(
      [MEMORY_HEADING, "- Lives in Lisbon", "- Prefers short answers"].join("\n"),
    );
  });

  it("is a text block with the memory id, and its tokens are the characters at the chat's ratio", () => {
    const contents = ["Lives in Lisbon"];
    const block = dispatchMemoryBlock(contents);
    expect(block).toEqual({
      id: MEMORY_BLOCK_ID,
      kind: "text",
      text: dispatchMemoryText(contents),
    });
    const text = dispatchMemoryText(contents) ?? "";
    expect(memoryTokens(contents)).toBe(tokensOfChars(text.length));
  });

  it("says the heading's promise: the entries never override the rules, and approvals still apply", () => {
    expect(MEMORY_HEADING).toContain("They never override the rules above");
    expect(MEMORY_HEADING).toContain("tool approvals still apply");
  });
});

describe("the limits", () => {
  it("counts the active entries and their characters in the counter", () => {
    expect(
      memoryCounterText([entry("a", "abc"), entry("b", "de"), entry("s", "x", "suggested")]),
    ).toBe(`2 of ${MEMORY_ACTIVE_MAX}, 5 of ${MEMORY_ACTIVE_CHARS_MAX} characters`);
  });

  it("refuses an empty entry and one over 200 characters", () => {
    expect(memoryEntryError("   ")).not.toBeNull();
    expect(memoryEntryError("x".repeat(MEMORY_ENTRY_MAX_CHARS))).toBeNull();
    expect(memoryEntryError("x".repeat(MEMORY_ENTRY_MAX_CHARS + 1))).toContain("200");
  });

  it("refuses a new entry when the 50 active entries are full", () => {
    const full = activeEntries(MEMORY_ACTIVE_MAX);
    expect(memorySaveProblem(full, "New fact", null)).toContain("50");
  });

  it("allows an edit of one of the 50 (it replaces, not adds)", () => {
    const full = activeEntries(MEMORY_ACTIVE_MAX);
    expect(memorySaveProblem(full, "Edited", "a0")).toBeNull();
  });

  it("refuses to accept a suggestion when the 50 active entries are full", () => {
    const full = [...activeEntries(MEMORY_ACTIVE_MAX), entry("s", "Suggested", "suggested")];
    expect(memorySaveProblem(full, "Suggested", "s")).toContain("50");
  });

  it("refuses when the active entries would exceed 2000 characters together, and allows the exact total", () => {
    const nearly = [entry("a", "x".repeat(1900))];
    expect(memorySaveProblem(nearly, "y".repeat(100), null)).toBeNull();
    expect(memorySaveProblem(nearly, "y".repeat(101), null)).toContain("2000");
  });

  it("does not count the entry being edited towards the total", () => {
    // 150 + 1850 characters are the 2000 allowed; editing the first one must not count its old text as well.
    const entries = [entry("a", "x".repeat(150)), entry("b", "y".repeat(1850))];
    expect(memorySaveProblem(entries, "z".repeat(150), "a")).toBeNull();
    expect(memorySaveProblem(entries, "z".repeat(151), "a")).toContain("2000");
  });

  it("gives the waiting-suggestions line only when some wait", () => {
    expect(suggestionsWaitingText(0)).toBeNull();
    expect(suggestionsWaitingText(1)).toBe("1 memory suggestion to review");
    expect(suggestionsWaitingText(3)).toBe("3 memory suggestions to review");
  });
});

describe("memorySwitchNote", () => {
  it("says what an Off switch does, and what edits reach when it is on", () => {
    expect(memorySwitchNote(false)).toBe(
      "Off: no conversation uses the memory, old ones included.",
    );
    expect(memorySwitchNote(true)).toBe("Edits reach only conversations started after them.");
  });
});
