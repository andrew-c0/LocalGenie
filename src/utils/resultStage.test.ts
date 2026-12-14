import { describe, expect, it } from "vitest";
import type { ImageResult, InputImage } from "../types";
import { resultErrorMessage, resultForInput, textResultOf } from "./resultStage";

const picture = (path: string): InputImage => ({ path, name: "a.png", sourceSize: null });

const result = (inputPath: string | null): ImageResult => ({
  jobId: "job-1",
  kind: "generate",
  status: "done",
  path: "C:/out/a.png",
  error: null,
  seed: 1,
  seconds: 2,
  device: "cpu",
  inputPath,
});

describe("resultForInput", () => {
  it("shows the result made from the picture on the form", () => {
    const edit = result("C:/in/a.png");
    expect(resultForInput(edit, picture("C:/in/a.png"))).toBe(edit);
  });

  it("hides a result made from another picture", () => {
    expect(resultForInput(result("C:/in/a.png"), picture("C:/in/b.png"))).toBeNull();
  });

  it("hides a text to image result, which has no input picture", () => {
    expect(resultForInput(result(null), picture("C:/in/a.png"))).toBeNull();
  });

  it("shows nothing without a result or without a picture", () => {
    expect(resultForInput(null, picture("C:/in/a.png"))).toBeNull();
    expect(resultForInput(result("C:/in/a.png"), null)).toBeNull();
  });
});

describe("textResultOf", () => {
  it("shows the last result made without an input picture", () => {
    const text = result(null);
    expect(textResultOf(text)).toBe(text);
  });

  it("hides an edit result, which has an input picture", () => {
    expect(textResultOf(result("C:/in/a.png"))).toBeNull();
  });

  it("shows nothing without a result", () => {
    expect(textResultOf(null)).toBeNull();
  });
});

describe("resultErrorMessage", () => {
  const copy = {
    failedMessage: "Failed.",
    cancelledMessage: "Cancelled.",
    notSavedMessage: "Not saved.",
    enlargeLabel: "Enlarge",
    outputAlt: "Output",
  };

  it("gives the job's own error, else the copy's failure text", () => {
    expect(
      resultErrorMessage({ ...result(null), status: "error", error: "Out of memory." }, null, copy),
    ).toBe("Out of memory.");
    expect(resultErrorMessage({ ...result(null), status: "error", error: null }, null, copy)).toBe(
      "Failed.",
    );
  });

  it("is not an error for a cancelled job", () => {
    expect(resultErrorMessage({ ...result(null), status: "cancelled" }, null, copy)).toBeNull();
  });

  it("reports a result that was not saved", () => {
    expect(resultErrorMessage({ ...result(null), path: null }, null, copy)).toBe("Not saved.");
  });

  it("passes on the picture's load error for a saved result", () => {
    expect(resultErrorMessage(result(null), "Could not open.", copy)).toBe("Could not open.");
    expect(resultErrorMessage(result(null), null, copy)).toBeNull();
  });

  it("is null without a result", () => {
    expect(resultErrorMessage(null, "Could not open.", copy)).toBeNull();
  });
});
