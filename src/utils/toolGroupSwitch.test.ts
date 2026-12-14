import { describe, expect, it } from "vitest";
import type { ToolSpec } from "../types";
import { ASK_USER } from "./askUser";
import { SEARCH_HISTORY_TOOL } from "./searchHistory";
import {
  canTurnOnInScope,
  categoryGroupKey,
  defaultOnState,
  groupCanTurnOn,
  groupIsOn,
  groupOffChanges,
  groupOnChanges,
  groupStatesOf,
  parseGroupMemory,
  restoredState,
  serializeGroupMemory,
  serverGroupKey,
  toolGroupMemoryKey,
} from "./toolGroupSwitch";

function spec(name: string, source: ToolSpec["source"] = "native"): ToolSpec {
  return { id: name, name, description: `${name} tool.`, parameters: {}, risk: "read", source };
}

const nothingLocked = () => false;
const webSearchLocked = (tool: ToolSpec) => tool.name === "web_search";

describe("groupIsOn", () => {
  it("is on when one tool is not off in the scope", () => {
    const tools = [spec("web_fetch"), spec("web_search")];
    expect(groupIsOn(tools, "chat", { web_fetch: "ask" }, {})).toBe(true);
  });

  it("is off when every tool is off in the scope", () => {
    const tools = [spec("web_fetch"), spec("web_search")];
    expect(groupIsOn(tools, "chat", { web_fetch: "off" }, {})).toBe(false);
  });

  it("reads Dispatch states in the Dispatch scope", () => {
    const tools = [spec("web_fetch")];
    expect(groupIsOn(tools, "dispatch", { web_fetch: "on" }, { web_fetch: "off" })).toBe(false);
  });

  it("ignores a stored chat state for a Dispatch-only tool", () => {
    expect(
      groupIsOn([spec(SEARCH_HISTORY_TOOL)], "chat", { [SEARCH_HISTORY_TOOL]: "on" }, {}),
    ).toBe(false);
  });
});

describe("canTurnOnInScope and groupCanTurnOn", () => {
  it("refuses a locked tool", () => {
    expect(canTurnOnInScope(spec("web_search"), "chat", webSearchLocked)).toBe(false);
  });

  it("refuses a Dispatch-only tool in chats but not in Dispatch", () => {
    const tool = spec(SEARCH_HISTORY_TOOL);
    expect(canTurnOnInScope(tool, "chat", nothingLocked)).toBe(false);
    expect(canTurnOnInScope(tool, "dispatch", nothingLocked)).toBe(true);
  });

  it("cannot turn on a group whose tools are all locked or Dispatch-only in chats", () => {
    const tools = [spec("web_search"), spec(SEARCH_HISTORY_TOOL)];
    expect(groupCanTurnOn(tools, "chat", webSearchLocked)).toBe(false);
  });

  it("can turn on a group with one tool that is free", () => {
    const tools = [spec("web_search"), spec("web_fetch")];
    expect(groupCanTurnOn(tools, "chat", webSearchLocked)).toBe(true);
  });
});

describe("groupStatesOf and groupOffChanges", () => {
  it("records each tool's state in the scope", () => {
    const tools = [spec("web_fetch"), spec("web_search")];
    expect(groupStatesOf(tools, "chat", { web_fetch: "ask" }, {})).toEqual({
      web_fetch: "ask",
      web_search: "off",
    });
  });

  it("sets every tool that is not off to off, and leaves the off ones out", () => {
    const tools = [spec("web_fetch"), spec("web_search")];
    expect(groupOffChanges(tools, "chat", { web_fetch: "on" }, {})).toEqual({ web_fetch: "off" });
  });

  it("writes nothing when every tool is already off", () => {
    expect(groupOffChanges([spec("web_fetch")], "chat", {}, {})).toEqual({});
  });
});

describe("defaultOnState", () => {
  it("is Ask in chats, and On for Ask the user", () => {
    expect(defaultOnState("web_fetch", "chat")).toBe("ask");
    expect(defaultOnState(ASK_USER, "chat")).toBe("on");
  });

  it("is the Dispatch default when it is not Off", () => {
    expect(defaultOnState("web_fetch", "dispatch")).toBe("on");
  });

  it("is Ask when the Dispatch default is Off, so a file-changing tool is never turned straight On", () => {
    expect(defaultOnState("write_text_file", "dispatch")).toBe("ask");
  });
});

describe("restoredState", () => {
  it("restores a remembered state that is not off", () => {
    expect(restoredState("web_fetch", "chat", { web_fetch: "on" })).toBe("on");
  });

  it("uses the default when the remembered state is off", () => {
    expect(restoredState("web_fetch", "chat", { web_fetch: "off" })).toBe("ask");
  });

  it("uses the default when nothing was remembered", () => {
    expect(restoredState("web_fetch", "chat", {})).toBe("ask");
  });
});

describe("groupOnChanges", () => {
  it("restores the remembered states", () => {
    const tools = [spec("web_fetch"), spec("web_search")];
    const changes = groupOnChanges(
      tools,
      "chat",
      { web_fetch: "on", web_search: "ask" },
      nothingLocked,
      {},
      {},
    );
    expect(changes).toEqual({ web_fetch: "on", web_search: "ask" });
  });

  it("does not write a tool that already has its restored state", () => {
    const changes = groupOnChanges(
      [spec("web_fetch")],
      "chat",
      { web_fetch: "ask" },
      nothingLocked,
      { web_fetch: "ask" },
      {},
    );
    expect(changes).toEqual({});
  });

  it("leaves a locked tool alone", () => {
    const changes = groupOnChanges(
      [spec("web_search"), spec("web_fetch")],
      "chat",
      { web_search: "on", web_fetch: "on" },
      webSearchLocked,
      {},
      {},
    );
    expect(changes).toEqual({ web_fetch: "on" });
  });

  it("leaves a Dispatch-only tool alone in chats", () => {
    const changes = groupOnChanges(
      [spec(SEARCH_HISTORY_TOOL)],
      "chat",
      { [SEARCH_HISTORY_TOOL]: "on" },
      nothingLocked,
      {},
      {},
    );
    expect(changes).toEqual({});
  });

  it("turns a Dispatch tool to its Dispatch default when nothing was remembered", () => {
    const changes = groupOnChanges(
      [spec("write_text_file"), spec("web_fetch")],
      "dispatch",
      {},
      nothingLocked,
      {},
      { web_fetch: "off" },
    );
    expect(changes).toEqual({ write_text_file: "ask", web_fetch: "on" });
  });
});

describe("group keys and memory", () => {
  it("keys a group per category and per MCP server, and per scope", () => {
    expect(categoryGroupKey("web")).toBe("category:web");
    expect(serverGroupKey("abc")).toBe("server:abc");
    expect(toolGroupMemoryKey("dispatch", "category:web")).toBe(
      "tool_group_memory_dispatch_category:web",
    );
  });

  it("reads back what was saved", () => {
    const memory = { web_fetch: "on" as const, web_search: "off" as const };
    expect(parseGroupMemory(serializeGroupMemory(memory))).toEqual(memory);
  });

  it("reads anything unreadable as nothing remembered", () => {
    expect(parseGroupMemory("not json")).toEqual({});
    expect(parseGroupMemory(null)).toEqual({});
    expect(parseGroupMemory(["on"])).toEqual({});
  });

  it("reads an invalid saved state as off", () => {
    expect(parseGroupMemory('{"web_fetch":"yes","web_search":"ask"}')).toEqual({
      web_fetch: "off",
      web_search: "ask",
    });
  });
});
