import { describe, expect, it } from "vitest";
import type { ChatToolCall, Message, ToolRecord } from "../types";
import {
  groupToolRuns,
  hasAnswerText,
  isCallingTurn,
  type ToolRun,
  toolRunCallCount,
  toolRunDurationMs,
  toolRunHeaderText,
  toolRunProblem,
} from "./toolRuns";

function msg(id: string, patch: Partial<Message> = {}): Message {
  return { id, role: "user", content: id, timestamp: 1, ...patch };
}

function calling(id: string, calls: string[] = ["c1"], patch: Partial<Message> = {}): Message {
  const toolCalls: ChatToolCall[] = calls.map((callId) => ({
    id: callId,
    name: "web_search",
    arguments: "{}",
  }));
  return msg(id, { role: "assistant", content: "", toolCalls, ...patch });
}

function row(id: string, record: Partial<ToolRecord> = {}): Message {
  const full: ToolRecord = {
    callId: id,
    name: "web_search",
    arguments: "{}",
    status: "ok",
    approval: "auto",
    ...record,
  };
  return msg(id, { role: "tool", kind: "tool", content: "result", toolRecord: full });
}

/** The run at `index`, asserting that the item is one. */
function runAt(items: ReturnType<typeof groupToolRuns>, index: number): ToolRun {
  const item = items[index];
  if (item?.kind !== "run") throw new Error(`item ${index} is not a run`);
  return item;
}

describe("groupToolRuns", () => {
  it("keeps plain messages as they are", () => {
    const items = groupToolRuns([msg("u1"), msg("a1", { role: "assistant", content: "Hi" })]);
    expect(items.map((item) => item.kind)).toEqual(["message", "message"]);
  });

  it("groups a calling turn with the rows that answer it", () => {
    const items = groupToolRuns([
      msg("u1"),
      calling("a1"),
      row("r1"),
      msg("a2", { role: "assistant", content: "Done" }),
    ]);
    expect(items).toHaveLength(3);
    const run = runAt(items, 1);
    expect(run.key).toBe("a1");
    expect(run.rounds).toEqual([
      {
        calling: expect.objectContaining({ id: "a1" }),
        rows: [expect.objectContaining({ id: "r1" })],
      },
    ]);
    expect(items[2]).toEqual({ kind: "message", message: expect.objectContaining({ id: "a2" }) });
  });

  it("joins back-to-back rounds into one run", () => {
    const items = groupToolRuns([
      calling("a1"),
      row("r1"),
      calling("a2"),
      row("r2"),
      row("r3"),
      calling("a3"),
    ]);
    expect(items).toHaveLength(1);
    const run = runAt(items, 0);
    expect(run.rounds.map((round) => round.rows.length)).toEqual([1, 2, 0]);
    expect(run.rounds.map((round) => round.calling?.id)).toEqual(["a1", "a2", "a3"]);
  });

  it("ends a run at a system line or a summary, and a new run starts after it", () => {
    const items = groupToolRuns([
      calling("a1"),
      row("r1"),
      msg("s1", { role: "system", kind: "system", systemType: "summary" }),
      calling("a2"),
      row("r2"),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["run", "message", "run"]);
    expect(runAt(items, 2).key).toBe("a2");
  });

  it("ends a run at a user message or a final answer", () => {
    const items = groupToolRuns([
      msg("u1"),
      calling("a1"),
      row("r1"),
      msg("a2", { role: "assistant", content: "Answer" }),
      calling("a3"),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["message", "run", "message", "run"]);
  });

  it("draws a calling turn with answer text as a plain message, and starts a run for its calls", () => {
    const items = groupToolRuns([calling("a1", ["c1"], { content: "Let me check." }), row("r1")]);
    expect(items.map((item) => item.kind)).toEqual(["message", "run"]);
    expect(items[0]).toEqual({ kind: "message", message: expect.objectContaining({ id: "a1" }) });
    const run = runAt(items, 1);
    expect(run.key).toBe("r1");
    expect(run.rounds).toEqual([{ rows: [expect.objectContaining({ id: "r1" })] }]);
  });

  it("keeps order for a text turn at the start of a run", () => {
    const items = groupToolRuns([
      calling("a1", ["c1"], { content: "Let me check." }),
      row("r1"),
      calling("a2"),
      row("r2"),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["message", "run"]);
    expect(runAt(items, 1).rounds.map((round) => round.calling?.id)).toEqual([undefined, "a2"]);
  });

  it("keeps order for a text turn in the middle of a run", () => {
    const items = groupToolRuns([
      calling("a1"),
      row("r1"),
      calling("a2", ["c2"], { content: "Now the second." }),
      row("r2"),
      calling("a3"),
      row("r3"),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["run", "message", "run"]);
    expect(runAt(items, 0).rounds.map((round) => round.calling?.id)).toEqual(["a1"]);
    expect(items[1]).toEqual({ kind: "message", message: expect.objectContaining({ id: "a2" }) });
    const after = runAt(items, 2);
    expect(after.key).toBe("r2");
    expect(after.rounds.map((round) => round.calling?.id)).toEqual([undefined, "a3"]);
  });

  it("keeps each of two text turns in a row as its own plain message", () => {
    const items = groupToolRuns([
      calling("a1", ["c1"], { content: "First." }),
      calling("a2", ["c2"], { content: "Second." }),
      row("r1"),
      row("r2"),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["message", "message", "run"]);
    expect(
      items.slice(0, 2).map((item) => (item.kind === "message" ? item.message.id : "")),
    ).toEqual(["a1", "a2"]);
    expect(runAt(items, 2).rounds[0].rows).toHaveLength(2);
  });

  it("draws a text turn with no rows after it as a plain message only", () => {
    const items = groupToolRuns([calling("a1", ["c1"], { content: "Done." })]);
    expect(items.map((item) => item.kind)).toEqual(["message"]);
  });

  it("reports answer text only on a calling turn that has some", () => {
    expect(hasAnswerText(calling("a1", ["c1"], { content: "Let me check." }))).toBe(true);
    expect(hasAnswerText(calling("a2"))).toBe(false);
  });

  it("starts a run with a calling turn that has no rows yet", () => {
    const items = groupToolRuns([msg("u1"), calling("a1", ["c1", "c2"])]);
    const run = runAt(items, 1);
    expect(run.rounds).toEqual([{ calling: expect.objectContaining({ id: "a1" }), rows: [] }]);
  });

  it("gives a row with no turn before it a round without a turn", () => {
    const items = groupToolRuns([row("r1"), calling("a1"), row("r2")]);
    const run = runAt(items, 0);
    expect(run.rounds[0].calling).toBeUndefined();
    expect(run.rounds[0].rows).toHaveLength(1);
    expect(run.rounds[1].calling?.id).toBe("a1");
  });

  it("does not treat an error or a plain assistant turn as a calling turn", () => {
    const items = groupToolRuns([
      calling("a1", ["c1"], { isError: true }),
      msg("a2", { role: "assistant", content: "Hi" }),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["message", "message"]);
  });
});

describe("isCallingTurn", () => {
  it("is true for an assistant reply with tool calls only", () => {
    expect(isCallingTurn(calling("a1"))).toBe(true);
    expect(isCallingTurn(calling("a1", []))).toBe(false);
    expect(isCallingTurn(msg("a1", { role: "assistant", content: "" }))).toBe(false);
  });
});

describe("tool run summaries", () => {
  function runOf(...items: Message[]): ToolRun {
    return runAt(groupToolRuns(items), 0);
  }

  it("counts the rows, not the calls still running", () => {
    const run = runOf(calling("a1", ["c1", "c2"]), row("r1"));
    expect(toolRunCallCount(run)).toBe(1);
  });

  it("words the header for zero, one and many tools", () => {
    expect(toolRunHeaderText(0)).toBe("Calling tools");
    expect(toolRunHeaderText(1)).toBe("Used 1 tool");
    expect(toolRunHeaderText(3)).toBe("Used 3 tools");
  });

  it("sums the known durations and reads none when no call reports one", () => {
    expect(
      toolRunDurationMs(
        runOf(calling("a1"), row("r1", { durationMs: 400 }), row("r2", { durationMs: 600 })),
      ),
    ).toBe(1000);
    expect(toolRunDurationMs(runOf(calling("a1"), row("r1", { durationMs: 400 }), row("r2")))).toBe(
      400,
    );
    expect(toolRunDurationMs(runOf(calling("a1"), row("r1")))).toBeUndefined();
  });

  it("reports no problem when every call completed", () => {
    expect(toolRunProblem(runOf(calling("a1"), row("r1"), row("r2", { status: "ok" })))).toBeNull();
  });

  it("reads one failed call as its own status", () => {
    expect(toolRunProblem(runOf(calling("a1"), row("r1", { status: "denied" })))).toEqual({
      text: "Denied",
      warning: true,
    });
  });

  it("counts several calls that did not complete", () => {
    expect(
      toolRunProblem(
        runOf(calling("a1"), row("r1", { status: "error" }), row("r2", { status: "cancelled" })),
      ),
    ).toEqual({ text: "2 did not complete", warning: true });
  });

  it("ignores a row whose record is damaged", () => {
    const damaged = msg("r1", { role: "tool", kind: "tool", content: "x" });
    expect(toolRunProblem(runOf(calling("a1"), damaged))).toBeNull();
    expect(toolRunDurationMs(runOf(calling("a1"), damaged))).toBeUndefined();
  });
});

describe("groupToolRuns with an answered ask_user row", () => {
  const ask = (
    id: string,
    args: string = JSON.stringify({ question: "Which?", options: ["a", "b"] }),
    patch: Partial<ToolRecord> = {},
  ) => row(id, { name: "ask_user", arguments: args, ...patch });

  it("draws the row as its own question item, not in a run card", () => {
    const items = groupToolRuns([calling("a1", ["c1"]), ask("r1")]);
    expect(items.map((item) => item.kind)).toEqual(["question"]);
    const [question] = items;
    if (question.kind !== "question") throw new Error("expected a question");
    expect(question.key).toBe("r1");
    expect(question.ask).toEqual({ question: "Which?", options: ["a", "b"] });
  });

  it("ends the run before it: earlier rows stay in the run, a later row starts a new one", () => {
    const items = groupToolRuns([
      calling("a1", ["c1", "c2"]),
      row("r1"),
      ask("r2"),
      row("r3", { status: "cancelled" }),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["run", "question", "run"]);
    expect(runAt(items, 0).rounds[0].rows.map((item) => item.id)).toEqual(["r1"]);
    expect(runAt(items, 2).key).toBe("r3");
  });

  it("drops a run that has no tool row when a question ends it", () => {
    const items = groupToolRuns([calling("a1", ["c1"]), ask("r1")]);
    expect(items.some((item) => item.kind === "run")).toBe(false);
  });

  it("keeps a run that has rows when a question ends it", () => {
    const items = groupToolRuns([calling("a1"), row("r1"), calling("a2"), ask("r2")]);
    expect(items.map((item) => item.kind)).toEqual(["run", "question"]);
  });

  it("draws a row with damaged arguments as a normal tool row", () => {
    const items = groupToolRuns([calling("a1"), ask("r1", "{not json")]);
    expect(items.map((item) => item.kind)).toEqual(["run"]);
    expect(runAt(items, 0).rounds[0].rows.map((item) => item.id)).toEqual(["r1"]);
  });

  it("draws a row whose call did not run as a normal tool row", () => {
    const items = groupToolRuns([calling("a1"), ask("r1", undefined, { status: "denied" })]);
    expect(items.map((item) => item.kind)).toEqual(["run"]);
  });

  it("draws a row of another tool as a normal tool row", () => {
    const items = groupToolRuns([calling("a1"), row("r1")]);
    expect(items.map((item) => item.kind)).toEqual(["run"]);
  });
});
