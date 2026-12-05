import { describe, expect, it } from "vitest";
import {
  imageSizeFor,
  parseGenerateArgs,
  parseReadTextArgs,
  parseSpeakArgs,
  parseTranscribeArgs,
} from "./appToolArgs";
import { buildImageToolRequest, RANDOM_SEED } from "./appToolRequests";
import { DEVICE_AUTO } from "./playground";

const DEFAULTS = { width: 512, height: 768 };

describe("imageSizeFor", () => {
  it("uses the model's default for a side that is not given", () => {
    expect(imageSizeFor({ width: null, height: null }, DEFAULTS)).toEqual(DEFAULTS);
  });

  it("snaps a requested side to a multiple of 8", () => {
    expect(imageSizeFor({ width: 700, height: 500 }, DEFAULTS)).toEqual({
      width: 704,
      height: 504,
    });
  });

  it("keeps a side inside 64 to 2048", () => {
    expect(imageSizeFor({ width: 30, height: 5000 }, DEFAULTS)).toEqual({
      width: 64,
      height: 2048,
    });
  });
});

describe("parseGenerateArgs", () => {
  it("reads the prompt and the optional fields, trimmed", () => {
    expect(
      parseGenerateArgs(
        JSON.stringify({ prompt: "  a red fox ", negative_prompt: " blur ", width: 640.4 }),
      ),
    ).toEqual({
      ok: true,
      value: { prompt: "a red fox", negativePrompt: "blur", width: 640, height: null },
    });
  });

  it("drops a blank negative prompt and a size that is not a number", () => {
    expect(
      parseGenerateArgs(JSON.stringify({ prompt: "x", negative_prompt: "  ", width: "wide" })),
    ).toEqual({
      ok: true,
      value: { prompt: "x", negativePrompt: null, width: null, height: null },
    });
  });

  it("reports a missing prompt as a sentence the model can read", () => {
    const parsed = parseGenerateArgs("{}");
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('"prompt"');
  });

  it("reports arguments that are not a JSON object", () => {
    expect(parseGenerateArgs("not json").ok).toBe(false);
  });
});

describe("parseSpeakArgs", () => {
  it("reads the text", () => {
    expect(parseSpeakArgs(JSON.stringify({ text: " Hello " }))).toEqual({
      ok: true,
      value: { text: "Hello" },
    });
  });

  it("reports a blank or missing text", () => {
    expect(parseSpeakArgs(JSON.stringify({ text: "   " })).ok).toBe(false);
    expect(parseSpeakArgs("{}").ok).toBe(false);
  });
});

describe("buildImageToolRequest", () => {
  const model = {
    id: "org/sd",
    defaults: { width: 512, height: 512, steps: 20, cfgScale: 7 },
    supportsNegativePrompt: true,
  };

  it("takes steps, CFG and sizes from the model, with a random seed", () => {
    const request = buildImageToolRequest(
      "job-1",
      model,
      { prompt: "fox", negativePrompt: null, width: null, height: 300 },
      DEVICE_AUTO,
    );
    expect(request).toEqual({
      jobId: "job-1",
      modelId: "org/sd",
      prompt: "fox",
      width: 512,
      height: 304,
      steps: 20,
      cfgScale: 7,
      seed: RANDOM_SEED,
    });
  });

  it("sends the compute choice only when it is not auto, and a negative prompt only to a model that takes one", () => {
    const withDevice = buildImageToolRequest(
      "job-2",
      { ...model, supportsNegativePrompt: false },
      { prompt: "fox", negativePrompt: "blur", width: null, height: null },
      "Adreno",
    );
    expect(withDevice.device).toBe("Adreno");
    expect(withDevice.negativePrompt).toBeUndefined();
  });
});

describe("parseTranscribeArgs", () => {
  it("reads the path, trimmed", () => {
    expect(parseTranscribeArgs(JSON.stringify({ path: "  C:\\clips\\a.wav " }))).toEqual({
      ok: true,
      value: { path: "C:\\clips\\a.wav" },
    });
  });

  it("is an error the model can read when the path is missing, blank or not text", () => {
    for (const raw of ["{}", '{"path":"   "}', '{"path":3}', "not json"]) {
      const parsed = parseTranscribeArgs(raw);
      expect(parsed).toEqual({
        ok: false,
        error: 'Invalid arguments for transcribe_audio: expected a "path" text.',
      });
    }
  });
});

describe("parseReadTextArgs", () => {
  it("reads the path, trimmed, and leaves the mode null when it is not given", () => {
    expect(parseReadTextArgs('{"path":"  C:/in/receipt.png "}')).toEqual({
      ok: true,
      value: { path: "C:/in/receipt.png", mode: null },
    });
  });

  it("reads a reading mode the model asked for", () => {
    expect(parseReadTextArgs('{"path":"C:/in/t.jpg","mode":"table"}')).toEqual({
      ok: true,
      value: { path: "C:/in/t.jpg", mode: "table" },
    });
  });

  it("treats a null mode as not given", () => {
    expect(parseReadTextArgs('{"path":"C:/in/t.jpg","mode":null}')).toEqual({
      ok: true,
      value: { path: "C:/in/t.jpg", mode: null },
    });
  });

  it("refuses a missing or blank path, and a path that is not text", () => {
    for (const raw of ["{}", '{"path":"   "}', '{"path":3}', "not json"]) {
      const parsed = parseReadTextArgs(raw);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok)
        expect(parsed.error).toBe(
          'Invalid arguments for read_text_from_image: expected a "path" text.',
        );
    }
  });

  it("refuses a mode that is not a reading mode, and names the two that are", () => {
    const parsed = parseReadTextArgs('{"path":"C:/in/t.jpg","mode":"markdown"}');
    expect(parsed).toEqual({
      ok: false,
      error: 'Invalid arguments for read_text_from_image: "mode" must be "text" or "table".',
    });
  });
});
