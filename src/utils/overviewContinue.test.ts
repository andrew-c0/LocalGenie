import { describe, expect, it } from "vitest";
import type { DispatchStatus } from "../types";
import type { ConversationEntry } from "./conversationEntries";
import {
  CONTINUE_MAX,
  continueEntriesOf,
  continueMetaOf,
  continueRouteOf,
} from "./overviewContinue";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);

function entry(
  id: string,
  updatedAt: number,
  status: DispatchStatus | null = null,
): ConversationEntry {
  return {
    id,
    sessionId: id,
    title: id,
    snippet: "",
    updatedAt,
    pinned: false,
    hasFiles: false,
    messageCount: 2,
    modelId: null,
    status,
    scheduleId: null,
    searchText: "",
  };
}

describe("continueEntriesOf", () => {
  it("takes the most recent conversations across chat and Dispatch, newest first", () => {
    const entries = [
      entry("old", NOW - 5 * HOUR),
      entry("task", NOW - 1 * HOUR, "running"),
      entry("chat", NOW - 2 * HOUR),
      entry("newest", NOW - 10 * 60_000),
    ];
    const picked = continueEntriesOf(entries).map((e) => e.id);
    expect(picked).toEqual(["newest", "task", "chat"]);
    expect(picked).toHaveLength(CONTINUE_MAX);
  });

  it("leaves out a conversation that waits on the user", () => {
    const entries = [entry("waiting", NOW, "needs_you"), entry("chat", NOW - HOUR)];
    expect(continueEntriesOf(entries).map((e) => e.id)).toEqual(["chat"]);
  });

  it("leaves out a scheduled run, which the recent activity lists", () => {
    const entries = [{ ...entry("run", NOW, "done"), scheduleId: "s1" }, entry("chat", NOW - HOUR)];
    expect(continueEntriesOf(entries).map((e) => e.id)).toEqual(["chat"]);
  });

  it("returns nothing for no conversations", () => {
    expect(continueEntriesOf([])).toEqual([]);
  });
});

describe("continueMetaOf", () => {
  it("names a chat by its age", () => {
    expect(continueMetaOf(entry("c", NOW - 2 * HOUR), NOW)).toBe("Chat · 2 h ago");
  });

  it("names a live Dispatch conversation by its status", () => {
    expect(continueMetaOf(entry("t", NOW - HOUR, "running"), NOW)).toBe("Dispatch · working");
    expect(continueMetaOf(entry("t", NOW - HOUR, "needs_you"), NOW)).toBe("Dispatch · needs you");
  });

  it("names a finished Dispatch conversation by its age", () => {
    expect(continueMetaOf(entry("t", NOW - 2 * HOUR, "done"), NOW)).toBe("Dispatch · 2 h ago");
  });
});

describe("continueRouteOf", () => {
  it("opens a chat under /chat and a Dispatch conversation under /dispatch", () => {
    expect(continueRouteOf(entry("c1", NOW))).toBe("/chat/c1");
    expect(continueRouteOf(entry("t1", NOW, "done"))).toBe("/dispatch/t1");
  });
});
