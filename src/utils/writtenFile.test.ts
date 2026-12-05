import { describe, expect, it } from "vitest";
import type { Message, ToolRecord } from "../types";
import { writtenFilePath } from "./writtenFile";

function row(name: string, status: ToolRecord["status"], args: string, content: string): Message {
  const toolRecord: ToolRecord = {
    callId: "c1",
    name,
    arguments: args,
    status,
    approval: "once",
  };
  return { id: "t1", role: "tool", kind: "tool", content, timestamp: 1, toolRecord };
}

const WRITE_ARGS = '{"path":"C:/notes/a.md","content":"hi"}';

describe("writtenFilePath", () => {
  it("returns the path of a successful write", () => {
    const message = row(
      "write_text_file",
      "ok",
      WRITE_ARGS,
      "Created C:/notes/a.md (2 characters).",
    );
    expect(writtenFilePath(message)).toBe("C:/notes/a.md");
  });

  it("accepts a replaced file", () => {
    const message = row(
      "write_text_file",
      "ok",
      WRITE_ARGS,
      "Replaced C:/notes/a.md (2 characters).",
    );
    expect(writtenFilePath(message)).toBe("C:/notes/a.md");
  });

  it("returns null for a failed, denied or stopped write", () => {
    for (const status of ["error", "denied", "cancelled"] as const) {
      const message = row(
        "write_text_file",
        status,
        WRITE_ARGS,
        "Created C:/notes/a.md (2 characters).",
      );
      expect(writtenFilePath(message)).toBeNull();
    }
  });

  it("returns null for a result that does not report a write", () => {
    const message = row("write_text_file", "ok", WRITE_ARGS, "Refused: a program.");
    expect(writtenFilePath(message)).toBeNull();
  });

  it("returns null for other tools, even with a path argument", () => {
    const message = row(
      "read_text_file",
      "ok",
      WRITE_ARGS,
      "Created C:/notes/a.md (2 characters).",
    );
    expect(writtenFilePath(message)).toBeNull();
  });

  it("returns null when the row has no record or the arguments have no path", () => {
    const damaged: Message = {
      id: "t2",
      role: "tool",
      kind: "tool",
      content: "Created x",
      timestamp: 1,
    };
    expect(writtenFilePath(damaged)).toBeNull();
    const noPath = row("write_text_file", "ok", '{"content":"hi"}', "Created x (2 characters).");
    expect(writtenFilePath(noPath)).toBeNull();
    const blank = row("write_text_file", "ok", '{"path":"  "}', "Created x (2 characters).");
    expect(writtenFilePath(blank)).toBeNull();
  });
});
