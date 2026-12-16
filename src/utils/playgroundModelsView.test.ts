import { describe, expect, it } from "vitest";
import { playgroundSourceOf, playgroundViewParams } from "./playgroundModelsView";

describe("playgroundSourceOf", () => {
  it("reads huggingface as the Hugging Face view", () => {
    expect(playgroundSourceOf("huggingface")).toBe("huggingface");
  });

  it("falls back to Recommended for no value or any other value", () => {
    expect(playgroundSourceOf(null)).toBe("recommended");
    expect(playgroundSourceOf("recommended")).toBe("recommended");
    expect(playgroundSourceOf("hub")).toBe("recommended");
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
