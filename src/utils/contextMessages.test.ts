import { describe, expect, it } from "vitest";
import type { Message } from "../types";
import { latestSummary } from "./compaction";
import { compactNowBlocker } from "./compactNow";
import { contextMessagesOf, lastFreshRunIndex } from "./contextMessages";
import { SCHEDULED_RUN_CONTINUES, SCHEDULED_RUN_FRESH } from "./systemEvents";

function message(id: string, role: Message["role"] = "user"): Message {
  return { id, role, content: id, timestamp: 1 };
}

function divider(id: string, systemType: string): Message {
  return { id, role: "system", kind: "system", systemType, content: id, timestamp: 1 };
}

function summary(id: string): Message {
  return { id, role: "system", kind: "system", systemType: "summary", content: id, timestamp: 1 };
}

const ids = (messages: Message[]) => messages.map((m) => m.id);

describe("contextMessagesOf", () => {
  it("returns every message when no run starts fresh", () => {
    const messages = [message("a"), message("b", "assistant")];
    expect(contextMessagesOf(messages)).toBe(messages);
  });

  it("starts at the last fresh-run divider, the divider included", () => {
    const messages = [
      message("old"),
      divider("fresh-1", SCHEDULED_RUN_FRESH),
      message("run-1"),
      divider("fresh-2", SCHEDULED_RUN_FRESH),
      message("run-2"),
    ];
    expect(ids(contextMessagesOf(messages))).toEqual(["fresh-2", "run-2"]);
  });

  it("does not cut at a divider that continues the history", () => {
    const messages = [
      message("a"),
      divider("continue", SCHEDULED_RUN_CONTINUES),
      message("b", "assistant"),
    ];
    expect(ids(contextMessagesOf(messages))).toEqual(["a", "continue", "b"]);
  });

  it("drops a summary written before the cut, so the model does not see it", () => {
    const messages = [
      message("a"),
      summary("old-summary"),
      message("b"),
      divider("fresh", SCHEDULED_RUN_FRESH),
      message("c"),
    ];
    const context = contextMessagesOf(messages);
    expect(latestSummary(context)).toBeNull();
    expect(latestSummary(messages)?.id).toBe("old-summary");
  });

  it("keeps a summary written after the cut", () => {
    const messages = [
      divider("fresh", SCHEDULED_RUN_FRESH),
      message("c"),
      summary("new-summary"),
      message("d"),
    ];
    expect(latestSummary(contextMessagesOf(messages))?.id).toBe("new-summary");
  });

  it("does not change the transcript it is given", () => {
    const messages = [message("a"), divider("fresh", SCHEDULED_RUN_FRESH), message("b")];
    contextMessagesOf(messages);
    expect(messages).toHaveLength(3);
  });
});

describe("lastFreshRunIndex", () => {
  it("is -1 when there is no fresh divider", () => {
    expect(lastFreshRunIndex([message("a"), divider("c", SCHEDULED_RUN_CONTINUES)])).toBe(-1);
  });

  it("finds the last fresh divider", () => {
    const messages = [
      divider("f1", SCHEDULED_RUN_FRESH),
      message("a"),
      divider("f2", SCHEDULED_RUN_FRESH),
    ];
    expect(lastFreshRunIndex(messages)).toBe(2);
  });
});

describe("a fresh run and Compact now", () => {
  it("counts nothing to summarise when only messages before the cut are left", () => {
    const messages = [
      message("a"),
      message("b", "assistant"),
      divider("fresh", SCHEDULED_RUN_FRESH),
    ];
    const blocker = compactNowBlocker({
      modelId: "m",
      serverRunning: true,
      streaming: false,
      compacting: false,
      dispatchRunning: false,
      messages,
    });
    expect(blocker).toBe("Nothing to summarise yet: no messages since the last summary.");
  });
});
