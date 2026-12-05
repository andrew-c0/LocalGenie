import { describe, expect, it } from "vitest";
import { type FileToolSettings, readableKindsFor, toolOnIn } from "./fileTools";
import type { ToolState } from "./toolAccess";

const OCR = "read_text_from_image";
const TRANSCRIBE = "transcribe_audio";

function settingsOf(
  states: Record<string, ToolState> = {},
  dispatchStates: Record<string, ToolState> = {},
): FileToolSettings {
  return { states, dispatchStates };
}

describe("toolOnIn for a chat", () => {
  it("is on when the chat state is On or Request approval and the chat has the tool", () => {
    expect(toolOnIn("chat", OCR, settingsOf({ [OCR]: "on" }), [])).toBe(true);
    expect(toolOnIn("chat", OCR, settingsOf({ [OCR]: "ask" }), [])).toBe(true);
  });

  it("is off when the chat state is Off, or the chat has the tool switched off", () => {
    expect(toolOnIn("chat", OCR, settingsOf({ [OCR]: "off" }), [])).toBe(false);
    expect(toolOnIn("chat", OCR, settingsOf({ [OCR]: "on" }), [OCR])).toBe(false);
  });

  it("ignores the Dispatch states", () => {
    expect(toolOnIn("chat", OCR, settingsOf({}, { [OCR]: "on" }), [])).toBe(false);
  });
});

describe("toolOnIn for Dispatch", () => {
  it("reads the Dispatch state, not the chat state", () => {
    expect(toolOnIn("dispatch", OCR, settingsOf({ [OCR]: "off" }, { [OCR]: "on" }), [])).toBe(true);
    expect(toolOnIn("dispatch", OCR, settingsOf({ [OCR]: "on" }, { [OCR]: "off" }), [])).toBe(
      false,
    );
  });

  it("is off by default for the file readers, whatever the chat state is", () => {
    expect(toolOnIn("dispatch", OCR, settingsOf({ [OCR]: "on" }), [])).toBe(false);
    expect(toolOnIn("dispatch", TRANSCRIBE, settingsOf({ [TRANSCRIBE]: "on" }), [])).toBe(false);
  });

  it("is off when the conversation has the tool switched off", () => {
    expect(toolOnIn("dispatch", OCR, settingsOf({}, { [OCR]: "on" }), [OCR])).toBe(false);
  });
});

describe("readableKindsFor", () => {
  it("lists a kind while its reader is on in the scope", () => {
    const settings = settingsOf({}, { [OCR]: "on" });
    expect(readableKindsFor("dispatch", settings, [])).toEqual(new Set(["image"]));
    expect(readableKindsFor("chat", settings, [])).toEqual(new Set());
  });

  it("lists both kinds when both readers are on, and none when the conversation switches them off", () => {
    const settings = settingsOf({ [OCR]: "on", [TRANSCRIBE]: "ask" });
    expect(readableKindsFor("chat", settings, [])).toEqual(new Set(["image", "audio"]));
    expect(readableKindsFor("chat", settings, [OCR, TRANSCRIBE])).toEqual(new Set());
  });
});
