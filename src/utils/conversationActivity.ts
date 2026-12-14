import { countLabel } from "./format";

/** The tool calls of a Dispatch conversation in words, for its activity bar: "No tool calls", "1 tool call", "4 tool calls". */
export function toolCallsLabel(count: number): string {
  return count === 0 ? "No tool calls" : countLabel(count, "tool call", "tool calls");
}
