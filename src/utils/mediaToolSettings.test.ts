import { describe, expect, it } from "vitest";
import type { ImageModel, OcrModel, SpeechModel } from "../types";
import {
  imageModelChoices,
  ocrModelChoices,
  speechModelChoices,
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
