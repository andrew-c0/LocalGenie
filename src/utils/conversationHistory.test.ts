import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "./conversationEntries";
import {
  filterConversations,
  keepsChatEntry,
  keepsDispatchEntry,
  normalizeQuery,
} from "./conversationHistory";

function entryOf(overrides: Partial<ConversationEntry> & { id: string }): ConversationEntry {
  return {
    sessionId: overrides.id,
    title: overrides.id,
    snippet: "",
    updatedAt: 0,
    pinned: false,
    hasFiles: false,
    messageCount: 1,
    modelId: null,
    status: null,
    scheduleId: null,
    searchText: overrides.id,
    ...overrides,
  };
}

describe("keepsChatEntry", () => {
  const pinned = entryOf({ id: "p", pinned: true });
  const withFile = entryOf({ id: "f", hasFiles: true });
  const plain = entryOf({ id: "x" });

  it("keeps everything under All", () => {
    expect([pinned, withFile, plain].every((entry) => keepsChatEntry(entry, "all"))).toBe(true);
  });

  it("keeps the pinned ones under Pinned, and those with files under With files", () => {
    expect(keepsChatEntry(pinned, "pinned")).toBe(true);
    expect(keepsChatEntry(plain, "pinned")).toBe(false);
    expect(keepsChatEntry(withFile, "files")).toBe(true);
    expect(keepsChatEntry(plain, "files")).toBe(false);
  });
});

describe("keepsDispatchEntry", () => {
  it("keeps the conversations that need the user under Needs you, and the working ones under Working", () => {
    const needs = entryOf({ id: "n", status: "needs_you" });
    const working = entryOf({ id: "w", status: "running" });
    expect(keepsDispatchEntry(needs, "needs_you")).toBe(true);
    expect(keepsDispatchEntry(working, "needs_you")).toBe(false);
    expect(keepsDispatchEntry(working, "running")).toBe(true);
    expect(keepsDispatchEntry(needs, "running")).toBe(false);
    expect(keepsDispatchEntry(needs, "all")).toBe(true);
  });

  it("keeps the pinned conversations under Pinned, whatever their status", () => {
    const pinnedWorking = entryOf({ id: "p", status: "running", pinned: true });
    const plain = entryOf({ id: "q", status: "done", pinned: false });
    expect(keepsDispatchEntry(pinnedWorking, "pinned")).toBe(true);
    expect(keepsDispatchEntry(plain, "pinned")).toBe(false);
  });
});

describe("normalizeQuery", () => {
  it("trims and lower-cases the search", () => {
    expect(normalizeQuery("  Hello World ")).toBe("hello world");
    expect(normalizeQuery("   ")).toBe("");
  });
});

describe("filterConversations", () => {
  const entries = [
    entryOf({ id: "a", searchText: "trip planning\nbring a jacket" }),
    entryOf({ id: "b", searchText: "budget\nrent and food", pinned: true }),
    entryOf({ id: "c", searchText: "jacket shopping" }),
  ];

  it("keeps every entry for an empty search and no filter", () => {
    expect(filterConversations(entries, "", () => true).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("matches the title and the message text, case-insensitively", () => {
    expect(filterConversations(entries, "JACKET", () => true).map((e) => e.id)).toEqual(["a", "c"]);
    expect(filterConversations(entries, "  food ", () => true).map((e) => e.id)).toEqual(["b"]);
  });

  it("applies the filter as well as the search", () => {
    const pinnedOnly = (entry: ConversationEntry) => keepsChatEntry(entry, "pinned");
    expect(filterConversations(entries, "", pinnedOnly).map((e) => e.id)).toEqual(["b"]);
    expect(filterConversations(entries, "jacket", pinnedOnly)).toEqual([]);
  });

  it("also matches an entry whose session the backend search found, by its session id", () => {
    const unloaded = [entryOf({ id: "d", sessionId: "session-d", searchText: "title only" })];
    const found = new Set(["session-d"]);
    expect(filterConversations(unloaded, "rent", () => true, found).map((e) => e.id)).toEqual([
      "d",
    ]);
    expect(filterConversations(unloaded, "rent", () => true).map((e) => e.id)).toEqual([]);
  });

  it("keeps the filter over the backend matches", () => {
    const pinnedOnly = (entry: ConversationEntry) => keepsChatEntry(entry, "pinned");
    const found = new Set(["a", "c"]);
    expect(filterConversations(entries, "zzz", pinnedOnly, found)).toEqual([]);
  });
});
