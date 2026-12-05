import { describe, expect, it } from "vitest";
import { audioReferenceLine, isWavName, notWavText, transcribeAvailable } from "./transcribeInput";

describe("isWavName", () => {
  it("accepts a WAV name in any letter case, with spaces around it", () => {
    expect(isWavName("clip.wav")).toBe(true);
    expect(isWavName("CLIP.WAV")).toBe(true);
    expect(isWavName("  C:/a/clip.Wav ")).toBe(true);
  });

  it("refuses other audio, a name without an extension, and a WAV in the middle of the name", () => {
    expect(isWavName("clip.mp3")).toBe(false);
    expect(isWavName("wav")).toBe(false);
    expect(isWavName("clip.wav.mp3")).toBe(false);
    expect(isWavName("clip.wavx")).toBe(false);
  });
});

describe("notWavText", () => {
  it("names the path and says only WAV can be transcribed", () => {
    expect(notWavText(" C:/clips/a.mp3 ")).toBe(
      "Only WAV audio can be transcribed. C:/clips/a.mp3 is not a .wav file.",
    );
  });
});

describe("transcribeAvailable", () => {
  it("is on when the tool is On or Request approval and the chat has it", () => {
    expect(transcribeAvailable("on", true)).toBe(true);
    expect(transcribeAvailable("ask", true)).toBe(true);
  });

  it("is off when the tool is Off, or the chat has it switched off", () => {
    expect(transcribeAvailable("off", true)).toBe(false);
    expect(transcribeAvailable("on", false)).toBe(false);
  });
});

describe("audioReferenceLine", () => {
  it("gives the name, the full path and the tool to call with it", () => {
    expect(audioReferenceLine({ name: "a.wav", path: "C:/in/a.wav" })).toBe(
      "[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
  });
});
