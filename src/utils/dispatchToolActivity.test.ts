import { describe, expect, it } from "vitest";
import type { Message, ToolRecord } from "../types";
import { activityOutcomeOf, toolActivityOf } from "./dispatchToolActivity";
import { TOOL_TEXT } from "./toolLoop";

const record = (name: string, status: ToolRecord["status"], args = "{}"): ToolRecord => ({
  callId: `call-${name}`,
  name,
  arguments: args,
  status,
  approval: "auto",
});

const reply = (id: string, toolCalls: string[]): Message => ({
  id,
  role: "assistant",
  content: "",
  timestamp: 1,
  toolCalls: toolCalls.map((callId) => ({ id: callId, name: "read_text_file", arguments: "{}" })),
});

const row = (id: string, rec: ToolRecord, content = "result", timestamp = 2): Message => ({
  id,
  role: "tool",
  content,
  timestamp,
  kind: "tool",
  toolRecord: rec,
});

describe("activityOutcomeOf", () => {
  it("maps the statuses", () => {
    expect(activityOutcomeOf({ status: "ok" }, "x")).toBe("ok");
    expect(activityOutcomeOf({ status: "error" }, "x")).toBe("failed");
    expect(activityOutcomeOf({ status: "cancelled" }, "x")).toBe("cancelled");
  });

  it("reads a denied row as skipped when the call did not run, and as denied otherwise", () => {
    expect(activityOutcomeOf({ status: "denied" }, TOOL_TEXT.skipped)).toBe("skipped");
    expect(activityOutcomeOf({ status: "denied" }, TOOL_TEXT.off)).toBe("skipped");
    expect(activityOutcomeOf({ status: "denied" }, TOOL_TEXT.denied)).toBe("denied");
  });
});

describe("toolActivityOf", () => {
  it("lists every tool call newest first, with the run it is shown in", () => {
    const messages: Message[] = [
      reply("r1", ["c1", "c2"]),
      row("t1", record("read_text_file", "ok", '{"path":"C:\\\\a.txt"}'), "text", 2),
      row("t2", record("web_fetch", "error", '{"url":"https://x.test"}'), "fail", 3),
    ];
    const entries = toolActivityOf(messages);
    expect(entries.map((entry) => entry.id)).toEqual(["t2", "t1"]);
    expect(entries[0]).toMatchObject({
      label: "Fetched page",
      target: "https://x.test",
      outcome: "failed",
      runKey: "r1",
    });
    expect(entries[1]).toMatchObject({ label: "Read file", outcome: "ok", timestamp: 2 });
  });

  it("uses the server name for an MCP tool when the caller knows it", () => {
    const messages: Message[] = [reply("r1", ["c1"]), row("t1", record("mcp__docs__search", "ok"))];
    const entries = toolActivityOf(messages, (name) =>
      name === "mcp__docs__search" ? "Docs" : undefined,
    );
    expect(entries[0].label).toBe("Docs · search");
  });

  it("leaves out a tool row with no record", () => {
    const damaged: Message = { id: "t9", role: "tool", content: "x", timestamp: 5, kind: "tool" };
    expect(toolActivityOf([damaged])).toEqual([]);
  });

  it("gives an answered question no run key, since it is drawn as a question", () => {
    const askArgs = '{"question":"Which one?","options":["A","B"]}';
    const messages: Message[] = [
      reply("r1", ["q1"]),
      row("q1", record("ask_user", "ok", askArgs)),
      { id: "u1", role: "user", content: "A", timestamp: 3 },
    ];
    expect(toolActivityOf(messages)[0]).toMatchObject({ id: "q1", runKey: null });
  });

  it("is empty for a conversation with no tool calls", () => {
    expect(toolActivityOf([{ id: "u", role: "user", content: "hi", timestamp: 1 }])).toEqual([]);
  });
});
