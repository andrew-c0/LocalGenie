import { describe, expect, it } from "vitest";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import {
  formatElapsedPaddedClock,
  imageRunSummary,
  initialRunSummary,
  shortText,
} from "./runningTool";

describe("shortText", () => {
  it("keeps a short text as one line", () => {
    expect(shortText("  a red\n  fox ")).toBe("a red fox");
  });

  it("cuts a long text to 60 characters with an ellipsis", () => {
    const cut = shortText("word ".repeat(40));
    expect(cut.length).toBe(60);
    expect(cut.endsWith("…")).toBe(true);
  });
});

describe("initialRunSummary", () => {
  it("shows the prompt of an image call", () => {
    const args = JSON.stringify({ prompt: "a fox in snow" });
    expect(initialRunSummary(GENERATE_IMAGE_TOOL, args)).toBe("a fox in snow");
  });

  it("shows the file name of the picture an edit, upscale or OCR call reads", () => {
    const args = JSON.stringify({ path: "C:/pics/cat.png", prompt: "a hat" });
    expect(initialRunSummary(EDIT_IMAGE_TOOL, args)).toBe("cat.png");
    expect(initialRunSummary(UPSCALE_IMAGE_TOOL, JSON.stringify({ path: "C:/a/b.jpg" }))).toBe(
      "b.jpg",
    );
    expect(initialRunSummary(READ_TEXT_IMAGE_TOOL, JSON.stringify({ path: "C:/a/page.png" }))).toBe(
      "page.png",
    );
  });

  it("shows the file name of the audio a transcription reads", () => {
    expect(
      initialRunSummary(TRANSCRIBE_AUDIO_TOOL, JSON.stringify({ path: "C:/rec/talk.wav" })),
    ).toBe("talk.wav");
  });

  it("shows the start of the text a speech call speaks", () => {
    expect(initialRunSummary(SPEAK_TEXT_TOOL, JSON.stringify({ text: "Hello there" }))).toBe(
      "Hello there",
    );
  });

  it("is empty for a tool without such an argument, or arguments that do not parse", () => {
    expect(initialRunSummary("list_directory", JSON.stringify({ path: "C:/x" }))).toBe("");
    expect(initialRunSummary(GENERATE_IMAGE_TOOL, "not json")).toBe("");
  });
});

describe("imageRunSummary", () => {
  it("reads model · size · steps · prompt", () => {
    expect(
      imageRunSummary({
        modelName: "Z-Image Turbo",
        width: 1024,
        height: 1024,
        steps: 8,
        prompt: "a fox",
      }),
    ).toBe("Z-Image Turbo · 1024 × 1024 · 8 steps · a fox");
  });

  it("uses the singular for one step and leaves out an empty prompt", () => {
    expect(imageRunSummary({ modelName: "M", width: 64, height: 64, steps: 1, prompt: " " })).toBe(
      "M · 64 × 64 · 1 step",
    );
  });
});

describe("formatElapsedPaddedClock", () => {
  it("reads minutes and seconds as mm:ss", () => {
    expect(formatElapsedPaddedClock(0)).toBe("00:00");
    expect(formatElapsedPaddedClock(9_999)).toBe("00:09");
    expect(formatElapsedPaddedClock(64_000)).toBe("01:04");
    expect(formatElapsedPaddedClock(-5)).toBe("00:00");
  });
});
