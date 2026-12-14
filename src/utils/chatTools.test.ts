import { describe, expect, it } from "vitest";
import type { ToolSpec } from "../types";
import { chatStateOf, chatToolRows, chatToolStateText, chatToolsLabel } from "./chatTools";

function spec(name: string): ToolSpec {
  return { id: name, name, description: "", parameters: {}, risk: "read", source: "native" };
}

const tools = [spec("list_directory"), spec("read_text_file"), spec("web_fetch")];

describe("Dispatch-only tools in a chat", () => {
  const withHistory = [...tools, spec("search_history")];

  it("is off in a chat whatever its saved state is", () => {
    expect(chatStateOf("search_history", { search_history: "on" })).toBe("off");
    expect(chatStateOf("search_history", { search_history: "ask" })).toBe("off");
  });

  it("is never listed by the chip", () => {
    const rows = chatToolRows(withHistory);
    expect(rows.map((tool) => tool.name)).not.toContain("search_history");
  });

  it("keeps the chat state of the other tools", () => {
    expect(chatStateOf("read_text_file", { read_text_file: "ask" })).toBe("ask");
    expect(chatStateOf("read_text_file", {})).toBe("off");
  });
});

describe("chatToolRows", () => {
  it("lists every tool a chat can have, off or not, in registry order", () => {
    expect(chatToolRows(tools).map((tool) => tool.name)).toEqual([
      "list_directory",
      "read_text_file",
      "web_fetch",
    ]);
  });
});

describe("chatToolStateText", () => {
  it("shows the global state in the words the popover uses", () => {
    expect(chatToolStateText("ask", true)).toBe("Asks first");
    expect(chatToolStateText("on", true)).toBe("On");
  });

  it("says no search source is on for a tool that cannot be offered", () => {
    expect(chatToolStateText("on", false)).toBe("No search source on");
    expect(chatToolStateText("ask", false)).toBe("No search source on");
  });
});

describe("chatToolsLabel", () => {
  it("names the count of active tools for screen readers", () => {
    expect(chatToolsLabel(3)).toBe("Tools for this chat, 3 active");
    expect(chatToolsLabel(0)).toBe("Tools for this chat, 0 active");
  });
});
