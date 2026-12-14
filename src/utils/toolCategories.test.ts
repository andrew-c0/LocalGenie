import { describe, expect, it } from "vitest";
import type { ToolSpec } from "../types";
import { groupToolsByCategory, toolCategoryOf, toolCategorySummary } from "./toolCategories";

function native(name: string): ToolSpec {
  return { id: name, name, description: "", parameters: {}, risk: "read", source: "native" };
}

describe("toolCategoryOf", () => {
  it("puts each built-in tool in its category", () => {
    expect(toolCategoryOf("list_directory").id).toBe("files");
    expect(toolCategoryOf("read_image").id).toBe("files");
    expect(toolCategoryOf("web_search").id).toBe("web");
    expect(toolCategoryOf("web_fetch").id).toBe("web");
    expect(toolCategoryOf("system_info").id).toBe("system");
    expect(toolCategoryOf("ask_user").id).toBe("system");
    expect(toolCategoryOf("search_history").id).toBe("system");
  });

  it("puts a tool no category lists in Other", () => {
    expect(toolCategoryOf("some_new_tool")).toMatchObject({ id: "other", title: "Other" });
  });
});

describe("groupToolsByCategory", () => {
  it("returns the groups in category order, whatever the order of the tools", () => {
    const groups = groupToolsByCategory([
      native("ask_user"),
      native("web_search"),
      native("read_text_file"),
    ]);
    expect(groups.map((group) => group.id)).toEqual(["files", "web", "system"]);
    expect(groups.map((group) => group.title)).toEqual(["Files", "Web", "System and conversation"]);
  });

  it("keeps the registry order inside a group", () => {
    const groups = groupToolsByCategory([native("read_image"), native("list_directory")]);
    expect(groups[0]?.tools.map((tool) => tool.name)).toEqual(["read_image", "list_directory"]);
  });

  it("leaves out an empty category", () => {
    const groups = groupToolsByCategory([native("web_fetch")]);
    expect(groups.map((group) => group.id)).toEqual(["web"]);
  });

  it("puts an unknown tool in an Other group, last", () => {
    const groups = groupToolsByCategory([native("mystery"), native("system_info")]);
    expect(groups.map((group) => group.id)).toEqual(["system", "other"]);
    expect(groups[1]?.tools.map((tool) => tool.name)).toEqual(["mystery"]);
  });

  it("returns no groups for no tools", () => {
    expect(groupToolsByCategory([])).toEqual([]);
  });
});

describe("toolCategorySummary", () => {
  it("names the tool count and how many are on in chats", () => {
    expect(toolCategorySummary(4, 2, "chat")).toBe("4 tools · 2 on in chats");
  });

  it("says on in Dispatch for the Dispatch scope", () => {
    expect(toolCategorySummary(2, 1, "dispatch")).toBe("2 tools · 1 on in Dispatch");
  });

  it("uses the singular for one tool and says none are on", () => {
    expect(toolCategorySummary(1, 0, "chat")).toBe("1 tool · 0 on in chats");
  });
});
