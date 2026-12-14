import { describe, expect, it } from "vitest";
import { toolCallsLabel } from "./conversationActivity";

describe("toolCallsLabel", () => {
  it("says there are no tool calls, then counts them in the singular or the plural", () => {
    expect(toolCallsLabel(0)).toBe("No tool calls");
    expect(toolCallsLabel(1)).toBe("1 tool call");
    expect(toolCallsLabel(4)).toBe("4 tool calls");
  });
});
