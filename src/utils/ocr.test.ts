import { describe, expect, it } from "vitest";
import type { OcrJob, OcrModel, OcrResult } from "../types";
import {
  buildOcrRequest,
  DEFAULT_OCR_COMPUTE,
  defaultOcrMode,
  effectiveOcrMode,
  ocrBlockedReason,
  ocrCopyableText,
  ocrFailureMessage,
  ocrModeChoices,
  ocrOversizedWarning,
  ocrReadoutOf,
  ocrResultOf,
  ocrSaveName,
} from "./ocr";

const model = (overrides: Partial<OcrModel> = {}): OcrModel => ({
  repo: "",
  tested: true,
  id: "m",
  name: "M",
  description: "",
  bestFor: "",
  license: "Apache-2.0",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: 1,
  downloaded: true,
  modes: [
    { id: "text", label: "Text" },
    { id: "table", label: "Table" },
  ],
  ...overrides,
});

const ready = {
  model: model(),
  inputPath: "a.png",
  serverRunning: true,
  serverStarting: false,
  jobRunning: false,
};

describe("ocr helpers", () => {
  it("falls back to the first mode when the chosen one is not offered", () => {
    const textOnly = model({ modes: [{ id: "text", label: "Text" }] });
    expect(defaultOcrMode(textOnly)).toBe("text");
    expect(effectiveOcrMode(textOnly, "table")).toBe("text");
    expect(effectiveOcrMode(model(), "table")).toBe("table");
  });

  it("warns only for a picture over 2500 px", () => {
    expect(ocrOversizedWarning(null)).toBeNull();
    expect(ocrOversizedWarning({ width: 2500, height: 100 })).toBeNull();
    expect(ocrOversizedWarning({ width: 100, height: 2501 })).toContain("2500 px");
  });

  it("builds the request with the compute settings and port", () => {
    expect(buildOcrRequest("j", model(), "a.png", "table", DEFAULT_OCR_COMPUTE, 8080)).toEqual({
      jobId: "j",
      modelId: "m",
      imagePath: "a.png",
      mode: "table",
      compute: "cpu",
      visionCompute: "npu",
      port: 8080,
    });
  });

  it("names the first thing that blocks a run", () => {
    expect(ocrBlockedReason(ready)).toBeNull();
    expect(ocrBlockedReason({ ...ready, jobRunning: true })).toMatch(/already/);
    expect(ocrBlockedReason({ ...ready, model: null })).toMatch(/Choose an OCR model/);
    expect(ocrBlockedReason({ ...ready, model: model({ downloaded: false }) })).toMatch(/Download/);
    expect(ocrBlockedReason({ ...ready, inputPath: null })).toMatch(/image/);
    expect(ocrBlockedReason({ ...ready, serverRunning: false })).toMatch(/not running/);
  });

  it("says the server is starting while it starts", () => {
    const starting = { ...ready, serverRunning: false, serverStarting: true };
    expect(ocrBlockedReason(starting)).toMatch(/Starting/);
  });

  it("builds the stored result from the event", () => {
    expect(ocrResultOf({ jobId: "j", status: "done", text: "hi", seconds: 3 }, "a.png")).toEqual({
      jobId: "j",
      status: "done",
      text: "hi",
      error: null,
      seconds: 3,
      inputName: "a.png",
    });
  });

  it("suggests a .txt name from the picture name", () => {
    expect(ocrSaveName("scan.page1.png")).toBe("scan.page1.txt");
    expect(ocrSaveName(null)).toBe("ocr-text.txt");
  });
});

describe("ocr stage and notices", () => {
  const job: OcrJob = {
    jobId: "j",
    modelId: "m",
    startedAt: 0,
    compute: "cpu",
    visionCompute: "npu",
  };
  const result = (overrides: Partial<OcrResult>): OcrResult => ({
    jobId: "j",
    status: "done",
    text: "hello",
    error: null,
    seconds: 1,
    inputName: "page.png",
    ...overrides,
  });

  it("offers the model's modes, or the two defaults with no model", () => {
    expect(ocrModeChoices([{ id: "table", label: "Tables" }])).toEqual([
      { id: "table", label: "Tables" },
    ]);
    expect(ocrModeChoices([]).map((mode) => mode.id)).toEqual(["text", "table"]);
  });

  it("reports a failed job, with its reason or the default, and never while a job runs", () => {
    expect(ocrFailureMessage(result({ status: "error", error: "Server down" }), false)).toBe(
      "Server down",
    );
    expect(ocrFailureMessage(result({ status: "error", error: null }), false)).not.toBeNull();
    expect(ocrFailureMessage(result({ status: "error" }), true)).toBeNull();
    expect(ocrFailureMessage(result({ status: "cancelled" }), false)).toBeNull();
    expect(ocrFailureMessage(null, false)).toBeNull();
  });

  it("returns the text only for a finished job", () => {
    expect(ocrCopyableText(result({ text: "abc" }))).toBe("abc");
    expect(ocrCopyableText(result({ text: null }))).toBe("");
    expect(ocrCopyableText(result({ status: "cancelled", text: "abc" }))).toBe("");
    expect(ocrCopyableText(null)).toBe("");
  });

  it("picks the readout: progress while a job runs, then the text, the cancelled line or the placeholder", () => {
    expect(ocrReadoutOf(job, result({ status: "done" }))).toBe("progress");
    expect(ocrReadoutOf(null, result({ status: "done" }))).toBe("text");
    expect(ocrReadoutOf(null, result({ status: "cancelled" }))).toBe("cancelled");
    expect(ocrReadoutOf(null, result({ status: "error" }))).toBe("placeholder");
    expect(ocrReadoutOf(null, null)).toBe("placeholder");
  });
});
