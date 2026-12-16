import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOcrStore } from "../stores/ocrStore";
import { usePlaygroundStore } from "../stores/playgroundStore";
import { useSpeechStore } from "../stores/speechStore";
import type { ImageModel, OcrModel, SpeechModel } from "../types";
import { ensureAppToolCatalogs } from "./appToolCatalogs";

const listImageModels = vi.fn();
const listSpeechModels = vi.fn();
const listOcrModels = vi.fn();
const listUpscaleModels = vi.fn();
vi.mock("./playground", () => ({
  listImageModels: () => listImageModels(),
  listSpeechModels: () => listSpeechModels(),
  listOcrModels: () => listOcrModels(),
  listUpscaleModels: () => listUpscaleModels(),
}));

function imageModel(): ImageModel {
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
  };
}

function speechModel(): SpeechModel {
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
  };
}

function ocrModel(): OcrModel {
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
  };
}

describe("ensureAppToolCatalogs", () => {
  beforeEach(() => {
    listImageModels.mockReset();
    listSpeechModels.mockReset();
    listOcrModels.mockReset();
    listUpscaleModels.mockReset();
    usePlaygroundStore.setState({ models: null, upscaleModels: null });
    useSpeechStore.setState({ models: null });
    useOcrStore.setState({ models: null });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("reads the four catalogs into their stores once", async () => {
    listImageModels.mockResolvedValue([imageModel()]);
    listUpscaleModels.mockResolvedValue([]);
    listSpeechModels.mockResolvedValue([speechModel()]);
    listOcrModels.mockResolvedValue([ocrModel()]);

    await ensureAppToolCatalogs();
    await ensureAppToolCatalogs();

    expect(listImageModels).toHaveBeenCalledTimes(1);
    expect(listUpscaleModels).toHaveBeenCalledTimes(1);
    expect(listSpeechModels).toHaveBeenCalledTimes(1);
    expect(listOcrModels).toHaveBeenCalledTimes(1);
    expect(usePlaygroundStore.getState().models).toHaveLength(1);
    expect(usePlaygroundStore.getState().upscaleModels).toEqual([]);
    expect(useSpeechStore.getState().models).toHaveLength(1);
    expect(useOcrStore.getState().models).toHaveLength(1);
  });

  it("does not cache a failed read: the store stays empty, and the next call reads again", async () => {
    listImageModels.mockRejectedValueOnce("catalog unreadable");
    listUpscaleModels.mockResolvedValue([]);
    listSpeechModels.mockResolvedValue([]);
    listOcrModels.mockResolvedValue([]);

    await expect(ensureAppToolCatalogs()).resolves.toBeUndefined();
    expect(usePlaygroundStore.getState().models).toBeNull();

    listImageModels.mockResolvedValue([imageModel()]);
    await ensureAppToolCatalogs();
    expect(usePlaygroundStore.getState().models).toHaveLength(1);
  });
});
