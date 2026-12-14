import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "./conversationEntries";
import { LANDING_RECENT_MAX, landingPicksOf } from "./conversationLanding";

function entryOf(id: string, updatedAt: number, pinned = false): ConversationEntry {
  return {
    id,
    sessionId: id,
    title: id,
    snippet: "",
    updatedAt,
    pinned,
    hasFiles: false,
    messageCount: 1,
    modelId: null,
    status: null,
    scheduleId: null,
    searchText: id,
  };
}

describe("landingPicksOf", () => {
  it("has nothing to show for no conversations", () => {
    expect(landingPicksOf([])).toEqual({ latest: null, recent: [] });
  });

  it("takes the most recently active as the latest, and does not repeat it", () => {
    const picks = landingPicksOf([entryOf("a", 1), entryOf("b", 5), entryOf("c", 3)]);
    expect(picks.latest?.id).toBe("b");
    expect(picks.recent.map((entry) => entry.id)).toEqual(["c", "a"]);
  });

  it("lists pinned ones first among the recent, then the most recent", () => {
    const picks = landingPicksOf([
      entryOf("latest", 10),
      entryOf("old-pinned", 1, true),
      entryOf("newer", 8),
      entryOf("new-pinned", 4, true),
    ]);
    expect(picks.recent.map((entry) => entry.id)).toEqual(["new-pinned", "old-pinned", "newer"]);
  });

  it("shows at most the recent limit", () => {
    const entries = Array.from({ length: LANDING_RECENT_MAX + 3 }, (_, index) =>
      entryOf(`e${index}`, index),
    );
    const picks = landingPicksOf(entries);
    expect(picks.recent).toHaveLength(LANDING_RECENT_MAX);
    expect(picks.recent.some((entry) => entry.id === picks.latest?.id)).toBe(false);
  });

  it("leaves the input order alone", () => {
    const entries = [entryOf("a", 1), entryOf("b", 2)];
    landingPicksOf(entries);
    expect(entries.map((entry) => entry.id)).toEqual(["a", "b"]);
  });
});
