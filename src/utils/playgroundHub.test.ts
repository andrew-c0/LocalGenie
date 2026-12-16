import { describe, expect, it } from "vitest";
import type { ModelListRowData } from "./modelListRow";
import {
  hubPlaygroundPathOf,
  hubToolOf,
  isHubTool,
  NEEDS_ACCESS_REASON,
  withSupportReason,
} from "./playgroundHub";

const NONE = { imageGeneration: 0, imageToImage: 0, ocr: 0 };

describe("isHubTool", () => {
  it("is true for the image tools and OCR only", () => {
    expect(isHubTool("imageGeneration")).toBe(true);
    expect(isHubTool("imageToImage")).toBe(true);
    expect(isHubTool("ocr")).toBe(true);
    expect(isHubTool("all")).toBe(false);
    expect(isHubTool("upscale")).toBe(false);
    expect(isHubTool("stt")).toBe(false);
  });
});

describe("hubToolOf", () => {
  it("keeps the tool the URL names", () => {
    expect(hubToolOf("ocr", { imageGeneration: 3, imageToImage: 0, ocr: 0 })).toBe("ocr");
    expect(hubToolOf("stt", NONE)).toBe("stt");
  });

  it("takes the first hub tool with results when the URL names none", () => {
    expect(hubToolOf("all", { imageGeneration: 0, imageToImage: 2, ocr: 5 })).toBe("imageToImage");
    expect(hubToolOf("all", { imageGeneration: 0, imageToImage: 0, ocr: 5 })).toBe("ocr");
  });

  it("takes text to image when no hub tool has results yet", () => {
    expect(hubToolOf("all", NONE)).toBe("imageGeneration");
  });
});

describe("hubPlaygroundPathOf", () => {
  it("encodes the repo so its slash stays in one segment, under the tool", () => {
    expect(hubPlaygroundPathOf("imageGeneration", "black-forest-labs/FLUX.1-schnell")).toBe(
      "/models/playground/imageGeneration/hub/black-forest-labs%2FFLUX.1-schnell",
    );
    expect(hubPlaygroundPathOf("ocr", "owner/ocr")).toBe("/models/playground/ocr/hub/owner%2Focr");
  });
});

describe("withSupportReason", () => {
  const row: ModelListRowData = {
    name: "owner/model",
    capabilityBadges: [],
    facts: "4B · Q4_0",
    states: [],
  };

  it("leaves the row as it is when there is no reason", () => {
    expect(withSupportReason(row, null)).toBe(row);
  });

  it("greys the row and puts the reason first in its facts", () => {
    const result = withSupportReason(row, NEEDS_ACCESS_REASON);
    expect(result.unavailable).toBe(true);
    expect(result.facts).toBe(`${NEEDS_ACCESS_REASON} · 4B · Q4_0`);
  });
});
