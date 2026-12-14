import { describe, expect, it } from "vitest";
import type { SearchSourceInfo, ToolSpec } from "../types";
import { DISPATCH_OFF_REASON } from "./dispatchTools";
import { groupPickItems } from "./pickList";
import type { ToolState } from "./toolAccess";
import { toolPickItems } from "./toolPickItems";
import { type ToolEntrySettings, toolEntriesOf } from "./toolsChip";

function spec(name: string, risk: ToolSpec["risk"] = "read"): ToolSpec {
  return {
    id: name,
    name,
    description: `Does ${name}.\nSecond line.`,
    parameters: {},
    risk,
    source: "native",
  };
}

function mcpSpec(name: string, serverName: string): ToolSpec {
  return {
    id: name,
    name,
    description: "External.",
    parameters: {},
    risk: "external",
    source: "mcp",
    serverId: serverName.toLowerCase(),
    serverName,
  };
}

const search: SearchSourceInfo = {
  id: "wikipedia",
  label: "Wikipedia",
  host: "en.wikipedia.org",
  description: "Facts.",
};

function chatEntries(
  tools: ToolSpec[],
  states: Record<string, ToolState>,
  settings: Partial<ToolEntrySettings> = {},
) {
  return toolEntriesOf(tools, {
    isDispatch: false,
    states,
    enabledSearchSources: [],
    searchSources: [search],
    disabled: [],
    ...settings,
  });
}

describe("toolPickItems", () => {
  it("names a built-in tool by its label and takes its first description line", () => {
    const [item] = toolPickItems(chatEntries([spec("read_text_file")], { read_text_file: "on" }));
    expect(item).toMatchObject({
      id: "read_text_file",
      name: "Read file",
      description: "Does read_text_file.",
      checked: true,
      available: true,
      reason: null,
    });
  });

  it("groups built-in tools by kind, in the settings order", () => {
    const tools = [spec("web_fetch", "network"), spec("list_directory"), spec("generate_image")];
    const items = toolPickItems(
      chatEntries(tools, { web_fetch: "on", list_directory: "on", generate_image: "on" }),
    );
    expect(items.map((item) => item.group)).toEqual(["Files", "Web", "Media"]);
  });

  it("groups an MCP tool under its server, after the built-in tools", () => {
    const tools = [mcpSpec("mcp__beta__ping", "Beta"), spec("list_directory")];
    const items = toolPickItems(
      chatEntries(tools, { list_directory: "on", mcp__beta__ping: "on" }),
    );
    expect(items.map((item) => [item.group, item.name])).toEqual([
      ["Files", "Listed folder"],
      ["Beta", "ping"],
    ]);
  });

  it("shows the approval glyph for a tool that asks first", () => {
    const [item] = toolPickItems(chatEntries([spec("web_fetch", "network")], { web_fetch: "ask" }));
    expect(item?.marks.map((mark) => mark.kind)).toEqual(["approval", "network"]);
  });

  it("marks a tool that reads private data, and one that writes files", () => {
    const items = toolPickItems(
      chatEntries([spec("read_text_file"), spec("write_text_file", "write")], {
        read_text_file: "on",
        write_text_file: "on",
      }),
    );
    expect(items[0]?.marks.map((mark) => mark.kind)).toEqual(["private"]);
    expect(items[1]?.marks.map((mark) => mark.kind)).toEqual(["write"]);
  });

  it("puts the search-source reason on a web search that cannot run", () => {
    const items = toolPickItems(chatEntries([spec("web_search", "network")], { web_search: "on" }));
    expect(items[0]).toMatchObject({
      available: false,
      checked: false,
      reason: "No search source on",
    });
    expect(groupPickItems(items).map((group) => group.title)).toEqual(["Unavailable"]);
  });

  it("gives a Dispatch tool that is Off the Dispatch reason and no tick", () => {
    const [item] = toolPickItems(
      toolEntriesOf([spec("list_directory")], {
        isDispatch: true,
        states: { list_directory: "off" },
        enabledSearchSources: [],
        searchSources: [],
        disabled: [],
      }),
    );
    expect(item).toMatchObject({ available: false, checked: false, reason: DISPATCH_OFF_REASON });
  });

  it("leaves a tool switched off in the conversation unticked but available", () => {
    const [item] = toolPickItems(
      chatEntries(
        [spec("list_directory")],
        { list_directory: "on" },
        { disabled: ["list_directory"] },
      ),
    );
    expect(item).toMatchObject({ available: true, checked: false, reason: null });
  });
});
