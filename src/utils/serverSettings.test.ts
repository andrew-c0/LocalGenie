import { describe, expect, it } from "vitest";
import {
  isValidPort,
  keepaliveProblem,
  originsProblem,
  portInUseMessage,
  portProblem,
  serverSettingsChanged,
} from "./serverSettings";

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

describe("portInUseMessage", () => {
  it("names the port that is taken", () => {
    expect(portInUseMessage(8080)).toBe("Port 8080 is already in use by another process");
  });
});

describe("serverSettingsChanged", () => {
  const saved = { origins: "*", keepalive: 300 };

  it("is false for a patch that repeats the saved values", () => {
    expect(serverSettingsChanged(saved, { keepalive: 300 })).toBe(false);
    expect(serverSettingsChanged(saved, { origins: "*" })).toBe(false);
  });

  it("is true when any patched field differs", () => {
    expect(serverSettingsChanged(saved, { keepalive: 0 })).toBe(true);
    expect(serverSettingsChanged(saved, { origins: "http://a" })).toBe(true);
  });

  it("is false for an empty patch", () => {
    expect(serverSettingsChanged(saved, {})).toBe(false);
  });
});
