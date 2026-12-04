import { describe, expect, it } from "vitest";
import { isValidPort, keepaliveProblem, originsProblem, portProblem } from "./serverSettings";

describe("isValidPort", () => {
  it("accepts the ends of the range", () => {
    expect(isValidPort(1024)).toBe(true);
    expect(isValidPort(65535)).toBe(true);
  });

  it("rejects ports outside the range and non-integers", () => {
    expect(isValidPort(1023)).toBe(false);
    expect(isValidPort(65536)).toBe(false);
    expect(isValidPort(8080.5)).toBe(false);
    expect(isValidPort(Number.NaN)).toBe(false);
  });
});

describe("portProblem", () => {
  it("is null for a valid port text", () => {
    expect(portProblem("8080")).toBeNull();
  });

  it("explains the range for empty or out-of-range text", () => {
    expect(portProblem("")).toBe("Port must be 1024–65535");
    expect(portProblem("80")).toBe("Port must be 1024–65535");
  });
});

describe("originsProblem", () => {
  it("accepts * or a list", () => {
    expect(originsProblem("*")).toBeNull();
    expect(originsProblem("http://localhost:1420")).toBeNull();
  });

  it("rejects blank origins", () => {
    expect(originsProblem("   ")).toBe("Enter * or at least one origin.");
  });
});

describe("keepaliveProblem", () => {
  it("accepts 0 and whole seconds", () => {
    expect(keepaliveProblem(0)).toBeNull();
    expect(keepaliveProblem(300)).toBeNull();
  });

  it("rejects negative and fractional values", () => {
    expect(keepaliveProblem(-1)).toBe("Keepalive must be 0 seconds or more.");
    expect(keepaliveProblem(1.5)).toBe("Keepalive must be 0 seconds or more.");
  });
});
