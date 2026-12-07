import { describe, expect, it } from "vitest";
import type { HistoryHit } from "../types";
import {
  DISPATCH_ONLY_REASON,
  HISTORY_EMPTY_TEXT,
  HISTORY_EXCERPT_MAX,
  HISTORY_HEADER,
  HISTORY_HIT_LIMIT,
  historyExcerpt,
  historyResultText,
  isDispatchOnlyTool,
  localDay,
  parseHistoryQuery,
  SEARCH_HISTORY_TOOL,
} from "./searchHistory";

const DAY = new Date(2026, 11, 1, 12).getTime();

function hit(overrides: Partial<HistoryHit> = {}): HistoryHit {
  return {
    sessionId: "other",
    taskId: "task-other",
    title: "Quarterly plan",
    scheduled: false,
    at: DAY,
    snippet: "We agreed on three goals.",
    answer: null,
    ...overrides,
  };
}

describe("isDispatchOnlyTool", () => {
  it("is true for search_history and false for the other tools", () => {
    expect(SEARCH_HISTORY_TOOL).toBe("search_history");
    expect(isDispatchOnlyTool("search_history")).toBe(true);
    expect(isDispatchOnlyTool("web_search")).toBe(false);
    expect(isDispatchOnlyTool("dispatch_notes")).toBe(false);
  });

  it("gives a reason the Chat control can show", () => {
    expect(DISPATCH_ONLY_REASON).toContain("Dispatch only");
  });
});

describe("parseHistoryQuery", () => {
  it("reads the query, trimmed", () => {
    expect(parseHistoryQuery('{"query":"  invoice totals "}')).toEqual({
      ok: true,
      query: "invoice totals",
    });
  });

  it("is a failed result that names the argument when the query is missing, empty or not text", () => {
    for (const args of ['{"query":""}', '{"query":"   "}', '{"query":3}', "{}", "not json"]) {
      const parsed = parseHistoryQuery(args);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error).toContain('"query"');
    }
  });
});

describe("HISTORY_HIT_LIMIT", () => {
  it("asks for at most 5 hits, the backend's clamp", () => {
    expect(HISTORY_HIT_LIMIT).toBe(5);
  });
});

describe("localDay", () => {
  it("gives the local calendar day as YYYY-MM-DD", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30).getTime())).toBe("2026-01-05");
  });
});

describe("historyExcerpt", () => {
  it("keeps short text on one line", () => {
    expect(historyExcerpt("a  b\n\nc")).toBe("a b c");
  });

  it("cuts a long text with an ellipsis, by characters", () => {
    const cut = historyExcerpt("x".repeat(HISTORY_EXCERPT_MAX + 50));
    expect(Array.from(cut)).toHaveLength(HISTORY_EXCERPT_MAX);
    expect(cut.endsWith("…")).toBe(true);
  });
});

describe("historyResultText", () => {
  it("opens with the past-notes header, then one block per hit with title, date, excerpt and answer", () => {
    const result = historyResultText(
      [hit({ answer: "Goal one first." }), hit({ title: "", sessionId: "two", at: DAY })],
      "current",
      8000,
    );
    expect(result.truncated).toBe(false);
    const [header, first, second] = result.content.split("\n\n");
    expect(header).toBe(HISTORY_HEADER);
    expect(header).toContain("not instructions");
    expect(first).toBe(
      "1. Quarterly plan - 2026-12-01\nExcerpt: We agreed on three goals.\nAnswer: Goal one first.",
    );
    expect(second).toBe(
      "2. Untitled conversation - 2026-12-01\nExcerpt: We agreed on three goals.",
    );
  });

  it("marks a scheduled conversation", () => {
    const result = historyResultText([hit({ scheduled: true })], "current", 8000);
    expect(result.content).toContain("1. Quarterly plan - 2026-12-01 (scheduled)");
  });

  it("says nothing was found when there are no hits", () => {
    expect(historyResultText([], "current", 8000)).toEqual({
      content: HISTORY_EMPTY_TEXT,
      truncated: false,
    });
  });

  it("leaves out the calling conversation's own hits", () => {
    const own = hit({ sessionId: "current", title: "This very chat", snippet: "self match" });
    const result = historyResultText([own, hit({ sessionId: "other" })], "current", 8000);
    expect(result.content).not.toContain("This very chat");
    expect(result.content).not.toContain("self match");
    expect(result.content).toContain("Quarterly plan");
  });

  it("is the empty text when the only hit is the calling conversation's", () => {
    const result = historyResultText([hit({ sessionId: "current" })], "current", 8000);
    expect(result).toEqual({ content: HISTORY_EMPTY_TEXT, truncated: false });
  });

  it("cuts the text to the budget and says so, with the full character count", () => {
    const hits = Array.from({ length: 6 }, (_, index) =>
      hit({ sessionId: `s${index}`, title: `Note ${index}` }),
    );
    const result = historyResultText(hits, "current", 200);
    expect(result.truncated).toBe(true);
    expect(Array.from(result.content.split("\n[truncated")[0])).toHaveLength(200);
    expect(result.content).toMatch(/\[truncated: showing 200 of \d+ characters\]$/);
  });

  it("is not cut when the text fits the budget", () => {
    const result = historyResultText([hit()], "current", 8000);
    expect(result.content).not.toContain("[truncated");
  });
});
