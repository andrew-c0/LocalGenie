import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatToolCall, HistoryHit } from "../types";
import { DEFAULT_RESULT_CHARS } from "../utils/resultBudget";
import { HISTORY_EMPTY_TEXT, HISTORY_HIT_LIMIT } from "../utils/searchHistory";
import { runHistorySearch } from "./historySearchTool";

const searchDispatchHistory = vi.fn<(search: unknown) => Promise<HistoryHit[]>>();
vi.mock("./dispatchHistory", () => ({
  searchDispatchHistory: (search: unknown) => searchDispatchHistory(search),
}));

function call(args: string): ChatToolCall {
  return { id: "call-1", name: "search_history", arguments: args };
}

function hit(sessionId: string, title: string): HistoryHit {
  return {
    sessionId,
    taskId: `task-${sessionId}`,
    title,
    scheduled: false,
    at: new Date(2026, 11, 1, 12).getTime(),
    snippet: `Notes about ${title}.`,
    answer: null,
  };
}

const run = { sessionId: "current", approval: "auto" as const };

describe("runHistorySearch", () => {
  beforeEach(() => {
    searchDispatchHistory.mockReset();
  });

  it("asks the backend with the query, the calling conversation left out and the hit limit", async () => {
    searchDispatchHistory.mockResolvedValue([]);
    await runHistorySearch(call('{"query":"budget"}'), run);
    expect(searchDispatchHistory).toHaveBeenCalledWith({
      query: "budget",
      excludeSessionId: "current",
      limit: HISTORY_HIT_LIMIT,
    });
  });

  it("gives an ok result with the formatted hits, and leaves out the calling conversation", async () => {
    searchDispatchHistory.mockResolvedValue([hit("current", "Self"), hit("old", "Budget review")]);
    const outcome = await runHistorySearch(call('{"query":"budget"}'), run);
    expect(outcome.status).toBe("ok");
    expect(outcome.content).toContain("1. Budget review - 2026-12-01");
    expect(outcome.content).not.toContain("Self");
    expect(outcome.truncated).toBeUndefined();
    expect(outcome.approval).toBe("auto");
  });

  it("gives the empty text, as an ok result, when nothing matched", async () => {
    searchDispatchHistory.mockResolvedValue([]);
    const outcome = await runHistorySearch(call('{"query":"nothing"}'), run);
    expect(outcome).toEqual({ status: "ok", content: HISTORY_EMPTY_TEXT, approval: "auto" });
  });

  it("cuts the result to the run's budget and sets truncated", async () => {
    searchDispatchHistory.mockResolvedValue(
      Array.from({ length: 5 }, (_, index) => hit(`s${index}`, `Note ${index}`)),
    );
    const outcome = await runHistorySearch(call('{"query":"note"}'), {
      ...run,
      resultMaxChars: 150,
    });
    expect(outcome.truncated).toBe(true);
    expect(outcome.content).toContain("[truncated: showing 150 of");
  });

  it("uses the default budget when the run sets none", async () => {
    searchDispatchHistory.mockResolvedValue([hit("old", "Short")]);
    const outcome = await runHistorySearch(call('{"query":"short"}'), run);
    expect(outcome.content.length).toBeLessThanOrEqual(DEFAULT_RESULT_CHARS);
    expect(outcome.truncated).toBeUndefined();
  });

  it("is a failed result the model can read when the query is bad, and does not call the backend", async () => {
    const outcome = await runHistorySearch(call('{"query":""}'), run);
    expect(outcome.status).toBe("error");
    expect(outcome.content).toContain('"query"');
    expect(searchDispatchHistory).not.toHaveBeenCalled();
  });

  it("turns a backend error into a failed result, not a rejection", async () => {
    searchDispatchHistory.mockRejectedValue("the history store is locked");
    const outcome = await runHistorySearch(call('{"query":"budget"}'), run);
    expect(outcome).toEqual({
      status: "error",
      content: "the history store is locked",
      approval: "auto",
    });
  });
});
