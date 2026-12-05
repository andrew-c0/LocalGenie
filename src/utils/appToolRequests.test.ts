import { describe, expect, it } from "vitest";
import type { OcrModel } from "../types";
import { ocrToolMode } from "./appToolRequests";

function model(modes: OcrModel["modes"]): Pick<OcrModel, "modes"> {
  return { modes };
}

describe("ocrToolMode", () => {
  const both = model([
    { id: "text", label: "Text" },
    { id: "table", label: "Table" },
  ]);

  it("uses the mode the model asked for when the picked model offers it", () => {
    expect(ocrToolMode(both, "table")).toBe("table");
  });

  it("uses the model's first mode when none was asked for", () => {
    expect(ocrToolMode(both, null)).toBe("text");
    expect(ocrToolMode(model([{ id: "table", label: "Table" }]), null)).toBe("table");
  });

  it("uses the model's first mode when the picked model does not offer the one asked for", () => {
    expect(ocrToolMode(model([{ id: "table", label: "Table" }]), "text")).toBe("table");
  });

  it("reads as text when the model lists no mode", () => {
    expect(ocrToolMode(model([]), null)).toBe("text");
  });
});
