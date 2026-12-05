import { useMemo } from "react";
import { useToolStore } from "../../../stores/toolStore";
import type { Message } from "../../../types";
import { type ToolActivityEntry, toolActivityOf } from "../../../utils/dispatchToolActivity";

/** The tool calls of a conversation, newest first, with the MCP server names from the tool list. */
export function useToolActivity(messages: readonly Message[]): ToolActivityEntry[] {
  const tools = useToolStore((s) => s.tools);
  return useMemo(
    () => toolActivityOf(messages, (name) => tools.find((tool) => tool.name === name)?.serverName),
    [messages, tools],
  );
}
