import { describe, expect, it } from "vitest";
import { ASK_OPTION_MAX_CHARS, ASK_USER, isAskTool, parseAskCall } from "./askUser";

describe("isAskTool", () => {
  it("recognises only its own name", () => {
    expect(isAskTool("ask_user")).toBe(true);
    expect(isAskTool("dispatch_notes")).toBe(false);
  });
});

describe("parseAskCall", () => {
  const args = (value: unknown) => ({ arguments: JSON.stringify(value) });

  it("reads the question and the options", () => {
    expect(parseAskCall(args({ question: "Which file?", options: ["a.txt", "b.txt"] }))).toEqual({
      ok: true,
      ask: { question: "Which file?", options: ["a.txt", "b.txt"] },
    });
  });

  it("trims the question and each option", () => {
    const parsed = parseAskCall(args({ question: "  Ready?  ", options: [" Yes ", "No"] }));
    expect(parsed).toEqual({ ok: true, ask: { question: "Ready?", options: ["Yes", "No"] } });
  });

  it("accepts up to ten options", () => {
    const options = Array.from({ length: 10 }, (_, i) => `o${i}`);
    const parsed = parseAskCall(args({ question: "Q", options }));
    expect(parsed.ok).toBe(true);
  });

  it("cuts an option to the option limit by characters", () => {
    const long = "x".repeat(ASK_OPTION_MAX_CHARS + 20);
    const parsed = parseAskCall(args({ question: "Q", options: [long, "short"] }));
    expect(parsed).toMatchObject({
      ok: true,
      ask: { options: ["x".repeat(ASK_OPTION_MAX_CHARS), "short"] },
    });
  });

  it("refuses arguments that are not a JSON object", () => {
    const parsed = parseAskCall({ arguments: "not json" });
    expect(parsed).toMatchObject({ ok: false });
    if (parsed.ok) throw new Error("expected a failure");
    expect(parsed.error).toContain(ASK_USER);
  });

  it("refuses a missing or empty question", () => {
    for (const bad of [{ options: ["a", "b"] }, { question: "  ", options: ["a", "b"] }]) {
      const parsed = parseAskCall(args(bad));
      expect(parsed).toMatchObject({ ok: false });
      if (parsed.ok) throw new Error("expected a failure");
      expect(parsed.error).toContain('"question"');
    }
  });

  it("refuses fewer than two or more than ten options, and names the count", () => {
    const one = parseAskCall(args({ question: "Q", options: ["a"] }));
    const eleven = parseAskCall(
      args({ question: "Q", options: Array.from({ length: 11 }, (_, i) => `o${i}`) }),
    );
    expect(one).toMatchObject({ ok: false });
    expect(eleven).toMatchObject({ ok: false });
    if (one.ok || eleven.ok) throw new Error("expected failures");
    expect(one.error).toContain("got 1");
    expect(eleven.error).toContain("got 11");
  });

  it("refuses options that are not a list of texts", () => {
    expect(parseAskCall(args({ question: "Q", options: "yes" }))).toMatchObject({ ok: false });
    expect(parseAskCall(args({ question: "Q", options: ["a", 2] }))).toMatchObject({ ok: false });
  });

  it("refuses an empty option after trimming", () => {
    expect(parseAskCall(args({ question: "Q", options: ["a", "   "] }))).toMatchObject({
      ok: false,
    });
  });

  it("refuses repeated options, also after trimming", () => {
    expect(parseAskCall(args({ question: "Q", options: ["Yes", " Yes "] }))).toMatchObject({
      ok: false,
    });
  });
});
