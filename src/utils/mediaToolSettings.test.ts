import { describe, expect, it } from "vitest";
import type { ImageModel, OcrModel, SpeechModel, UpscaleModel } from "../types";
import {
  editModelChoices,
  imageModelChoices,
  largestPictureChoices,
  nullableChoice,
  nullableFromChoice,
  ocrModelChoices,
  STEPS_SLIDER_RANGE,
  savedStepsFromSlider,
  speechModelChoices,
  stepsSliderValue,
  upscaleModelChoices,
  voiceChoices,
} from "./mediaToolSettings";

function imageModel(overrides: Partial<ImageModel>): ImageModel {
  return {
    id: "org/sd",
    name: "SD",
    description: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    totalBytes: 1,
    downloaded: true,
    files: [],
    defaults: { width: 512, height: 512, steps: 20, cfgScale: 7 },
    supportsNegativePrompt: true,
    cfgAdjustable: true,
    imageInput: "none",
    repo: null,
    tested: true,
    ...overrides,
  };
}

function speechModel(overrides: Partial<SpeechModel>): SpeechModel {
  return {
    id: "org/tts",
    kind: "tts",
    name: "TTS",
    description: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    sizeBytes: 1,
    languages: [],
    downloaded: true,
    voices: [],
    needsReference: false,
    tested: true,
    assetName: "",
    ...overrides,
  };
}

describe("imageModelChoices", () => {
  it("lists only installed text to image models, in catalog order", () => {
    const choices = imageModelChoices([
      imageModel({ id: "a", name: "Alpha" }),
      imageModel({ id: "b", name: "Beta", downloaded: false }),
      imageModel({ id: "c", name: "Gamma", imageInput: "init" }),
      imageModel({ id: "d", name: "Delta" }),
    ]);
    expect(choices).toEqual([
      { value: "a", label: "Alpha" },
      { value: "d", label: "Delta" },
    ]);
  });

  it("is empty when nothing is installed", () => {
    expect(imageModelChoices([imageModel({ downloaded: false })])).toEqual([]);
  });
});

describe("speechModelChoices", () => {
  it("lists only installed text to speech models that use built-in voices", () => {
    const choices = speechModelChoices([
      speechModel({ id: "stt", kind: "stt", name: "Transcriber" }),
      speechModel({ id: "clone", name: "Cloner", needsReference: true }),
      speechModel({ id: "tts", name: "Reader" }),
      speechModel({ id: "off", name: "Absent", downloaded: false }),
    ]);
    expect(choices).toEqual([{ value: "tts", label: "Reader" }]);
  });
});

describe("voiceChoices", () => {
  it("uses each voice id as the value, as text", () => {
    const choices = voiceChoices([
      { id: 0, name: "heart", label: "Heart (US female)" },
      { id: 12, name: "adam", label: "Adam (US male)" },
    ]);
    expect(choices).toEqual([
      { value: "0", label: "Heart (US female)" },
      { value: "12", label: "Adam (US male)" },
    ]);
  });

  it("is empty for a model with no voices", () => {
    expect(voiceChoices([])).toEqual([]);
  });
});

describe("ocrModelChoices", () => {
  function ocrModel(overrides: Partial<OcrModel>): OcrModel {
    return {
      repo: "",
      tested: true,
      id: "org/ocr",
      name: "OCR",
      description: "",
      bestFor: "",
      license: "",
      licenseUrl: "",
      links: { cardRepo: null, sourceUrl: "", docsUrl: null },
      sizeBytes: 1,
      downloaded: true,
      modes: [{ id: "text", label: "Text" }],
      ...overrides,
    };
  }

  it("lists only downloaded OCR models, in catalog order", () => {
    const choices = ocrModelChoices([
      ocrModel({ id: "a", name: "Alpha" }),
      ocrModel({ id: "b", name: "Beta", downloaded: false }),
      ocrModel({ id: "c", name: "Gamma" }),
    ]);
    expect(choices).toEqual([
      { value: "a", label: "Alpha" },
      { value: "c", label: "Gamma" },
    ]);
  });
});

describe("editModelChoices", () => {
  it("lists the installed models that take an input picture, in catalog order", () => {
    const models = [
      imageModel({ id: "org/txt", name: "Text", imageInput: "none" }),
      imageModel({ id: "org/redraw", name: "Redraw", imageInput: "init" }),
      imageModel({ id: "org/edit", name: "Edit", imageInput: "reference" }),
      imageModel({ id: "org/gone", name: "Gone", imageInput: "init", downloaded: false }),
    ];
    expect(editModelChoices(models)).toEqual([
      { value: "org/redraw", label: "Redraw" },
      { value: "org/edit", label: "Edit" },
    ]);
  });
});

describe("upscaleModelChoices", () => {
  it("lists the downloaded upscaling models, in catalog order", () => {
    const models: UpscaleModel[] = [
      {
        id: "org/a",
        name: "A",
        description: "",
        license: "",
        licenseUrl: "",
        links: { cardRepo: null, sourceUrl: "", docsUrl: null },
        sizeBytes: 1,
        downloaded: true,
        bestFor: "",
        tested: true,
        fileName: "model.gguf",
      },
      {
        id: "org/b",
        name: "B",
        description: "",
        license: "",
        licenseUrl: "",
        links: { cardRepo: null, sourceUrl: "", docsUrl: null },
        sizeBytes: 1,
        downloaded: false,
        bestFor: "",
        tested: true,
        fileName: "model.gguf",
      },
    ];
    expect(upscaleModelChoices(models)).toEqual([{ value: "org/a", label: "A" }]);
  });
});

describe("the steps and largest picture choices", () => {
  it("puts the steps slider on the saved count, or on the model's own count when none is saved", () => {
    expect(STEPS_SLIDER_RANGE).toEqual({ min: 1, max: 50 });
    expect(stepsSliderValue(null, 8)).toBe(8);
    expect(stepsSliderValue(20, 8)).toBe(20);
  });

  it("saves the model's own count as the default, and any other count as itself", () => {
    expect(savedStepsFromSlider(8, 8)).toBeNull();
    expect(savedStepsFromSlider(12, 8)).toBe(12);
  });

  it("lists the model's usual size first, then the square sizes by their pixel count", () => {
    const choices = largestPictureChoices({ width: 1024, height: 768 });
    expect(choices[0]).toEqual({ value: "default", label: "Model's usual size (1024 × 768)" });
    expect(choices.slice(1)).toEqual([
      { value: String(512 * 512), label: "512 × 512" },
      { value: String(768 * 768), label: "768 × 768" },
      { value: String(1024 * 1024), label: "1024 × 1024" },
    ]);
  });

  it("maps a saved number to its choice and back, with null as the model's own choice", () => {
    expect(nullableChoice(null)).toBe("default");
    expect(nullableChoice(12)).toBe("12");
    expect(nullableFromChoice("default")).toBeNull();
    expect(nullableFromChoice("12")).toBe(12);
  });
});
