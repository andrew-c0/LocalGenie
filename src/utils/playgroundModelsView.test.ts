import { describe, expect, it } from "vitest";
import {
  hubSourceLabelOf,
  playgroundModelsSourceOf,
  playgroundSubtitleOf,
  playgroundViewParams,
} from "./playgroundModelsView";

describe("playgroundModelsSourceOf", () => {
  it("reads huggingface as the Hugging Face view", () => {
    expect(playgroundModelsSourceOf("huggingface")).toBe("huggingface");
  });

  it("falls back to Recommended for no value or any other value", () => {
    expect(playgroundModelsSourceOf(null)).toBe("recommended");
    expect(playgroundModelsSourceOf("recommended")).toBe("recommended");
    expect(playgroundModelsSourceOf("hub")).toBe("recommended");
  });
});

describe("playgroundViewParams", () => {
  it("sets the Hugging Face view and keeps the tool", () => {
    const next = playgroundViewParams(new URLSearchParams("tool=ocr"), {
      source: "huggingface",
    });
    expect(next.toString()).toBe("tool=ocr&source=huggingface");
  });

  it("drops the source for Recommended and keeps the tool", () => {
    const next = playgroundViewParams(new URLSearchParams("source=huggingface&tool=ocr"), {
      source: "recommended",
    });
    expect(next.toString()).toBe("tool=ocr");
  });

  it("changes the tool and keeps the view", () => {
    const next = playgroundViewParams(new URLSearchParams("source=huggingface"), { tool: "ocr" });
    expect(next.get("source")).toBe("huggingface");
    expect(next.get("tool")).toBe("ocr");
  });

  it("leaves All tools out of the URL and keeps the view", () => {
    const next = playgroundViewParams(new URLSearchParams("source=huggingface&tool=ocr"), {
      tool: "all",
    });
    expect(next.toString()).toBe("source=huggingface");
  });

  it("does not change the URL it was given", () => {
    const current = new URLSearchParams("tool=ocr");
    playgroundViewParams(current, { source: "huggingface" });
    expect(current.toString()).toBe("tool=ocr");
  });
});

describe("hubSourceLabelOf", () => {
  it("names the speech tabs' second view GitHub and the other tabs' Hugging Face", () => {
    expect(hubSourceLabelOf("stt")).toBe("GitHub");
    expect(hubSourceLabelOf("tts")).toBe("GitHub");
    expect(hubSourceLabelOf("audioToAudio")).toBe("GitHub");
    expect(hubSourceLabelOf("ocr")).toBe("Hugging Face");
    expect(hubSourceLabelOf("imageGeneration")).toBe("Hugging Face");
    expect(hubSourceLabelOf("all")).toBe("Hugging Face");
  });
});

describe("playgroundSubtitleOf", () => {
  it("keeps the route's description off the speech tabs, which name no Hugging Face", () => {
    const route = "Hugging Face models for OCR and the image tools.";
    expect(playgroundSubtitleOf("tts", route)).not.toMatch(/Hugging Face/);
    expect(playgroundSubtitleOf("stt", route)).not.toMatch(/Hugging Face/);
    expect(playgroundSubtitleOf("ocr", route)).toBe(route);
  });
});
