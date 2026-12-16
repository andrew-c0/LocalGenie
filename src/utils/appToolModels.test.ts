import { describe, expect, it } from "vitest";
import type { ImageModel, OcrModel, SpeechModel, SpeechVoice, UpscaleModel } from "../types";
import {
  pickEditModel,
  pickImageModel,
  pickOcrModel,
  pickSpeechModel,
  pickTranscribeModel,
  pickUpscaleModel,
  pickVoiceId,
} from "./appToolModels";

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

describe("pickImageModel", () => {
  const edit = imageModel({ id: "org/edit", imageInput: "reference" });
  const missing = imageModel({ id: "org/missing", downloaded: false });
  const first = imageModel({ id: "org/first" });
  const second = imageModel({ id: "org/second" });

  it("keeps the saved model when it is installed and takes no picture", () => {
    expect(pickImageModel("org/second", [first, second])?.id).toBe("org/second");
  });

  it("falls back to the first installed text to image model when nothing is saved", () => {
    expect(pickImageModel(null, [edit, first, second])?.id).toBe("org/first");
  });

  it("falls back when the saved model is no longer installed", () => {
    expect(pickImageModel("org/missing", [missing, second])?.id).toBe("org/second");
  });

  it("never picks an image-input-only model, or one that is not installed", () => {
    expect(pickImageModel(null, [edit, missing])).toBeNull();
  });
});

describe("pickSpeechModel", () => {
  const clone = speechModel({ id: "org/clone", needsReference: true });
  const stt = speechModel({ id: "org/stt", kind: "stt" });
  const voice = speechModel({ id: "org/voice" });

  it("picks a text to speech model with built-in voices, not a clone or a speech to text model", () => {
    expect(pickSpeechModel(null, [clone, stt, voice])?.id).toBe("org/voice");
  });

  it("keeps the saved model while it is installed", () => {
    const other = speechModel({ id: "org/other" });
    expect(pickSpeechModel("org/other", [voice, other])?.id).toBe("org/other");
  });

  it("returns null when no suitable model is installed", () => {
    expect(pickSpeechModel("org/gone", [clone, stt])).toBeNull();
  });
});

describe("pickTranscribeModel", () => {
  const tts = speechModel({ id: "org/tts-first", kind: "tts" });
  const stt = speechModel({ id: "org/stt-first", kind: "stt", name: "STT first" });
  const sttSaved = speechModel({ id: "org/stt-saved", kind: "stt", name: "STT saved" });
  const sttMissing = speechModel({ id: "org/stt-gone", kind: "stt", downloaded: false });

  it("keeps the saved speech to text model when it is installed", () => {
    expect(pickTranscribeModel("org/stt-saved", [tts, stt, sttSaved])?.id).toBe("org/stt-saved");
  });

  it("falls back to the first installed speech to text model when nothing is saved", () => {
    expect(pickTranscribeModel(null, [tts, sttMissing, stt, sttSaved])?.id).toBe("org/stt-first");
  });

  it("falls back when the saved model is no longer installed", () => {
    expect(pickTranscribeModel("org/stt-gone", [sttMissing, sttSaved])?.id).toBe("org/stt-saved");
  });

  it("never picks a text to speech model, and is null when no speech to text model is installed", () => {
    expect(pickTranscribeModel(null, [tts])).toBeNull();
    expect(pickTranscribeModel("org/tts-first", [tts])).toBeNull();
  });
});

describe("pickVoiceId", () => {
  const voices: SpeechVoice[] = [
    { id: 3, name: "a", label: "A" },
    { id: 7, name: "b", label: "B" },
  ];

  it("keeps the saved voice when the model has it", () => {
    expect(pickVoiceId(7, voices)).toBe(7);
  });

  it("falls back to the first voice, and to null when there are none", () => {
    expect(pickVoiceId(99, voices)).toBe(3);
    expect(pickVoiceId(null, [])).toBeNull();
  });
});

describe("pickOcrModel", () => {
  const missing = ocrModel({ id: "org/missing", downloaded: false });
  const first = ocrModel({ id: "org/first" });
  const second = ocrModel({ id: "org/second" });

  it("keeps the saved model when it is installed", () => {
    expect(pickOcrModel("org/second", [first, second])?.id).toBe("org/second");
  });

  it("falls back to the first installed OCR model when nothing is saved or the saved one is gone", () => {
    expect(pickOcrModel(null, [missing, first, second])?.id).toBe("org/first");
    expect(pickOcrModel("org/missing", [missing, second])?.id).toBe("org/second");
  });

  it("is null when no OCR model is installed", () => {
    expect(pickOcrModel(null, [missing])).toBeNull();
    expect(pickOcrModel(null, [])).toBeNull();
  });
});

function upscaleModel(overrides: Partial<UpscaleModel>): UpscaleModel {
  return {
    id: "org/esrgan",
    name: "ESRGAN",
    description: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    sizeBytes: 1,
    downloaded: true,
    bestFor: "",
    tested: true,
    fileName: "model.gguf",
    ...overrides,
  };
}

describe("pickEditModel", () => {
  const txt2img = imageModel({ id: "org/txt", imageInput: "none" });
  const redraw = imageModel({ id: "org/redraw", imageInput: "init" });
  const edit = imageModel({ id: "org/edit", imageInput: "reference" });

  it("takes only installed models that take an input picture", () => {
    expect(pickEditModel(null, [txt2img, redraw, edit])?.id).toBe("org/redraw");
  });

  it("keeps the saved model when it is installed and takes a picture", () => {
    expect(pickEditModel("org/edit", [redraw, edit])?.id).toBe("org/edit");
  });

  it("falls back to the first suitable model when the saved one is not installed or takes no picture", () => {
    expect(pickEditModel("org/txt", [txt2img, redraw, edit])?.id).toBe("org/redraw");
    expect(pickEditModel("org/gone", [redraw, edit])?.id).toBe("org/redraw");
  });

  it("is null when no installed model takes a picture", () => {
    expect(
      pickEditModel(null, [txt2img, imageModel({ downloaded: false, imageInput: "init" })]),
    ).toBeNull();
  });
});

describe("pickUpscaleModel", () => {
  it("picks the saved model when it is installed", () => {
    const models = [upscaleModel({ id: "org/a" }), upscaleModel({ id: "org/b" })];
    expect(pickUpscaleModel("org/b", models)?.id).toBe("org/b");
  });

  it("skips models that are not downloaded", () => {
    const models = [
      upscaleModel({ id: "org/a", downloaded: false }),
      upscaleModel({ id: "org/b" }),
    ];
    expect(pickUpscaleModel(null, models)?.id).toBe("org/b");
    expect(pickUpscaleModel("org/a", models)?.id).toBe("org/b");
  });

  it("is null when none is installed", () => {
    expect(pickUpscaleModel(null, [upscaleModel({ downloaded: false })])).toBeNull();
  });
});
