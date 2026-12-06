import { describe, expect, it } from "vitest";
import {
  parseEditArgs,
  parseGenerateArgs,
  parseReadTextArgs,
  parseSpeakArgs,
  parseTranscribeArgs,
  parseUpscaleArgs,
  requestedSizeFor,
} from "./appToolArgs";
import { buildImageToolRequest, RANDOM_SEED } from "./appToolRequests";
import { NO_PICTURE_LIMITS } from "./pictureToolLimits";
import { DEVICE_AUTO } from "./playground";

const DEFAULTS = { width: 512, height: 768 };

describe("requestedSizeFor", () => {
  it("uses the model's default for a side that is not given", () => {
    expect(requestedSizeFor({ width: null, height: null }, DEFAULTS)).toEqual(DEFAULTS);
  });

  it("snaps a requested side to a multiple of 8", () => {
    expect(requestedSizeFor({ width: 700, height: 500 }, DEFAULTS)).toEqual({
      width: 704,
      height: 504,
    });
  });

  it("keeps a side inside 64 to 2048", () => {
    expect(requestedSizeFor({ width: 30, height: 5000 }, DEFAULTS)).toEqual({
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
    const { request } = buildImageToolRequest(
      "job-1",
      model,
      { prompt: "fox", negativePrompt: null, width: null, height: 300 },
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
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
    const { request: withDevice } = buildImageToolRequest(
      "job-2",
      { ...model, supportsNegativePrompt: false },
      { prompt: "fox", negativePrompt: "blur", width: null, height: null },
      "Adreno",
      NO_PICTURE_LIMITS,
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

describe("parseEditArgs", () => {
  it("reads the path, the prompt and the optional negative prompt and strength", () => {
    expect(
      parseEditArgs(
        JSON.stringify({
          path: " C:/in/cat.png ",
          prompt: " a cat in a hat ",
          negative_prompt: "blur",
          strength: 0.4,
        }),
      ),
    ).toEqual({
      ok: true,
      value: {
        path: "C:/in/cat.png",
        prompt: "a cat in a hat",
        negativePrompt: "blur",
        strength: 0.4,
      },
    });
  });

  it("leaves the optional arguments null when they are not given", () => {
    expect(parseEditArgs(JSON.stringify({ path: "a.png", prompt: "x" }))).toEqual({
      ok: true,
      value: { path: "a.png", prompt: "x", negativePrompt: null, strength: null },
    });
  });

  it("keeps a strength outside 0 to 1 as sent, for the request to clamp", () => {
    const parsed = parseEditArgs(JSON.stringify({ path: "a.png", prompt: "x", strength: 3 }));
    expect(parsed).toMatchObject({ ok: true, value: { strength: 3 } });
  });

  it("reads a strength that is not a number as not given", () => {
    const parsed = parseEditArgs(JSON.stringify({ path: "a.png", prompt: "x", strength: "high" }));
    expect(parsed).toMatchObject({ ok: true, value: { strength: null } });
  });

  it("is an error the model can read when the path or the prompt is missing or blank", () => {
    const expected = {
      ok: false,
      error: 'Invalid arguments for edit_image: expected a "path" text and a "prompt" text.',
    };
    expect(parseEditArgs(JSON.stringify({ prompt: "x" }))).toEqual(expected);
    expect(parseEditArgs(JSON.stringify({ path: "a.png", prompt: "  " }))).toEqual(expected);
    expect(parseEditArgs("not json")).toEqual(expected);
  });
});

describe("parseUpscaleArgs", () => {
  it("reads the trimmed path", () => {
    expect(parseUpscaleArgs(JSON.stringify({ path: " C:/in/cat.png " }))).toEqual({
      ok: true,
      value: { path: "C:/in/cat.png" },
    });
  });

  it("is an error the model can read when the path is missing", () => {
    expect(parseUpscaleArgs(JSON.stringify({}))).toEqual({
      ok: false,
      error: 'Invalid arguments for upscale_image: expected a "path" text.',
    });
  });
});
