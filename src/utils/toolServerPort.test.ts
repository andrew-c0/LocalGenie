import { describe, expect, it } from "vitest";
import {
  parseToolServerPort,
  TOOL_SERVER_PORT_DEFAULT,
  TOOL_SERVER_PORT_SAME_MESSAGE,
  toolServerPortProblem,
} from "./toolServerPort";

describe("toolServerPortProblem", () => {
  it("accepts a port in the settings range that differs from the main port", () => {
    expect(toolServerPortProblem(TOOL_SERVER_PORT_DEFAULT, 18181)).toBeNull();
    expect(toolServerPortProblem(1024, 18181)).toBeNull();
    expect(toolServerPortProblem(65535, 18181)).toBeNull();
  });

  it("refuses a port below or above the range", () => {
    expect(toolServerPortProblem(1023, 18181)).toBe("Port must be 1024–65535");
    expect(toolServerPortProblem(65536, 18181)).toBe("Port must be 1024–65535");
  });

  it("refuses a port that is not a whole number", () => {
    expect(toolServerPortProblem(18182.5, 18181)).toBe("Port must be 1024–65535");
    expect(toolServerPortProblem(Number.NaN, 18181)).toBe("Port must be 1024–65535");
  });

  it("refuses the main server's port", () => {
    expect(toolServerPortProblem(18181, 18181)).toBe(TOOL_SERVER_PORT_SAME_MESSAGE);
  });
});

describe("parseToolServerPort", () => {
  it("keeps a saved usable port", () => {
    expect(parseToolServerPort(19000)).toBe(19000);
  });

  it("falls back to the default when nothing usable is saved", () => {
    expect(parseToolServerPort(null)).toBe(TOOL_SERVER_PORT_DEFAULT);
    expect(parseToolServerPort("19000")).toBe(TOOL_SERVER_PORT_DEFAULT);
    expect(parseToolServerPort(80)).toBe(TOOL_SERVER_PORT_DEFAULT);
  });

  it("has 18182 as its default", () => {
    expect(TOOL_SERVER_PORT_DEFAULT).toBe(18182);
  });
});
