import { describe, expect, it } from "vitest";
import { toolLabel } from "./toolLines";
import { toolSettingsName } from "./toolSettingsNames";

describe("toolSettingsName", () => {
  it("names each built-in tool for its settings card", () => {
    expect(toolSettingsName("list_directory")).toBe("List folder");
    expect(toolSettingsName("read_text_file")).toBe("Read text file");
    expect(toolSettingsName("read_image")).toBe("Look at images");
    expect(toolSettingsName("web_search")).toBe("Web search");
    expect(toolSettingsName("web_fetch")).toBe("Fetch web page");
    expect(toolSettingsName("system_info")).toBe("System info");
    expect(toolSettingsName("ask_user")).toBe("Ask the user");
  });

  it("does not use the past-tense tool-line labels", () => {
    expect(toolSettingsName("web_fetch")).not.toBe(toolLabel("web_fetch"));
    expect(toolSettingsName("list_directory")).not.toBe(toolLabel("list_directory"));
  });

  it("keeps the server and tool name for an MCP tool", () => {
    expect(toolSettingsName("mcp__files__read_file", "Files server")).toBe(
      "Files server · read_file",
    );
  });

  it("shows a name it does not know as it is", () => {
    expect(toolSettingsName("future_tool")).toBe("future_tool");
  });
});
