import { describe, expect, it } from "vitest";
import type { ImageModel, OcrModel, SpeechModel, UpscaleModel } from "../types";
import { formatBytes } from "./format";
import { SD_CPP_RUNTIME_ID } from "./playground";
import type { PlaygroundCatalogModels } from "./playgroundLocalModels";
import {
  buildCatalogRows,
  type CatalogModelRow,
  catalogSectionsOf,
  curatedCountOf,
  filterCatalogRows,
  playgroundModelsFactOf,
  runtimeNeedOf,
  toolFilterOf,
} from "./playgroundModelsCatalog";
import { SHERPA_RUNTIME_ID } from "./speech";

const MB = 1_048_576;

const image = (overrides: Partial<ImageModel> = {}): ImageModel => ({
  id: "sdxl-turbo",
  name: "SDXL Turbo",
  description: "Fast",
  license: "MIT",
  licenseUrl: "https://example.com/licence",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  totalBytes: 2 * MB,
  downloaded: false,
  files: [],
  defaults: { width: 512, height: 512, steps: 4, cfgScale: 1 },
  supportsNegativePrompt: true,
  cfgAdjustable: true,
  imageInput: "none",
  repo: null,
  tested: true,
  ...overrides,
});

const upscale = (overrides: Partial<UpscaleModel> = {}): UpscaleModel => ({
  id: "real-esrgan",
  name: "Real-ESRGAN",
  description: "Balanced",
  license: "",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: MB,
  downloaded: false,
  bestFor: "Photos",
  tested: true,
  fileName: "realesrgan.gguf",
  ...overrides,
});

const speech = (overrides: Partial<SpeechModel> = {}): SpeechModel => ({
  id: "whisper",
  kind: "stt",
  name: "Whisper",
  description: "",
  license: "",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: MB,
  languages: ["en", "de"],
  downloaded: false,
  voices: [],
  needsReference: false,
  tested: true,
  assetName: "",
  ...overrides,
});

const ocr = (overrides: Partial<OcrModel> = {}): OcrModel => ({
  repo: "",
  tested: true,
  id: "qwen-vl",
  name: "Qwen VL",
  description: "",
  bestFor: "Documents",
  license: "",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: MB,
  downloaded: false,
  modes: [{ id: "text", label: "Text" }],
  ...overrides,
});

const catalogs = (overrides: Partial<PlaygroundCatalogModels> = {}): PlaygroundCatalogModels => ({
  image: [],
  upscale: [],
  speech: [],
  ocr: [],
  ...overrides,
});

describe("buildCatalogRows", () => {
  const rows = buildCatalogRows(
    catalogs({
      image: [
        image({ id: "t2i", downloaded: true }),
        image({
          id: "i2i",
          name: "Edit model",
          imageInput: "reference",
          repo: null,
          tested: true,
          totalBytes: 3 * MB,
        }),
      ],
      upscale: [upscale({ id: "up" })],
      speech: [
        speech({ id: "stt", kind: "stt", downloaded: true }),
        speech({ id: "tts", kind: "tts", name: "Kokoro", voices: [] }),
        speech({ id: "enh", kind: "denoise", name: "Denoiser" }),
      ],
      ocr: [ocr({ id: "reader", downloaded: true })],
    }),
  );

  it("lists every curated model in catalog order", () => {
    expect(rows.map((row) => row.id)).toEqual(["t2i", "i2i", "up", "stt", "tts", "enh", "reader"]);
  });

  it("puts an image model that takes a picture under image to image", () => {
    expect(rows.find((row) => row.id === "t2i")?.group).toBe("imageGeneration");
    expect(rows.find((row) => row.id === "i2i")?.group).toBe("imageToImage");
  });

  it("groups speech models by their task", () => {
    expect(rows.find((row) => row.id === "stt")?.group).toBe("stt");
    expect(rows.find((row) => row.id === "tts")?.group).toBe("tts");
    expect(rows.find((row) => row.id === "enh")?.group).toBe("audioToAudio");
  });

  it("carries the installed state, size, licence, languages and best-for text", () => {
    const t2i = rows.find((row) => row.id === "t2i");
    expect(t2i).toMatchObject({
      installed: true,
      catalog: "image",
      sizeLabel: formatBytes(2 * MB),
      license: "MIT",
      licenseUrl: "https://example.com/licence",
      languagesLabel: "",
      bestFor: "",
    });
    expect(rows.find((row) => row.id === "stt")?.languagesLabel).toBe("en, de");
    expect(rows.find((row) => row.id === "up")?.bestFor).toBe("Photos");
    expect(rows.find((row) => row.id === "reader")?.bestFor).toBe("Documents");
  });

  it("gives no rows for a catalog that has not loaded", () => {
    expect(buildCatalogRows(catalogs({ image: null, ocr: null }))).toEqual([]);
  });
});

describe("filterCatalogRows", () => {
  const row = (overrides: Partial<CatalogModelRow>): CatalogModelRow => ({
    id: "id",
    name: "Name",
    group: "imageGeneration",
    catalog: "image",
    description: "",
    installed: false,
    sizeLabel: "",
    license: "",
    licenseUrl: "",
    languagesLabel: "",
    bestFor: "",
    hubRepo: null,
    releaseAsset: null,
    upscaleFile: null,
    ...overrides,
  });
  const rows = [
    row({ id: "a", name: "FLUX schnell", installed: true }),
    row({ id: "b", name: "SDXL Turbo" }),
    row({ id: "c", name: "Real-ESRGAN", group: "upscale", catalog: "upscale", installed: true }),
  ];
  const all = { tool: "all", installed: "all", query: "" } as const;

  it("keeps every row for the all filters and a blank query", () => {
    expect(filterCatalogRows(rows, all).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("filters by tool", () => {
    expect(filterCatalogRows(rows, { ...all, tool: "upscale" }).map((r) => r.id)).toEqual(["c"]);
  });

  it("filters by installed state", () => {
    expect(filterCatalogRows(rows, { ...all, installed: "installed" }).map((r) => r.id)).toEqual([
      "a",
      "c",
    ]);
    expect(filterCatalogRows(rows, { ...all, installed: "notInstalled" }).map((r) => r.id)).toEqual(
      ["b"],
    );
  });

  it("matches the name case-insensitively, ignoring surrounding spaces", () => {
    expect(filterCatalogRows(rows, { ...all, query: "  turbo " }).map((r) => r.id)).toEqual(["b"]);
  });

  it("combines the filters", () => {
    expect(
      filterCatalogRows(rows, { tool: "imageGeneration", installed: "installed", query: "flux" }),
    ).toHaveLength(1);
    expect(
      filterCatalogRows(rows, { tool: "imageGeneration", installed: "installed", query: "esrgan" }),
    ).toEqual([]);
  });
});

describe("catalogSectionsOf", () => {
  const row = (id: string, group: CatalogModelRow["group"], installed: boolean) =>
    ({
      id,
      name: id,
      group,
      catalog: "image",
      description: "",
      installed,
      sizeLabel: "",
      license: "",
      licenseUrl: "",
      languagesLabel: "",
      bestFor: "",
      hubRepo: null,
      releaseAsset: null,
      upscaleFile: null,
    }) satisfies CatalogModelRow;

  it("orders the sections by tool and leaves out empty tools", () => {
    const sections = catalogSectionsOf([
      row("ocr", "ocr", false),
      row("t2i", "imageGeneration", false),
    ]);
    expect(sections.map((section) => section.label)).toEqual(["Image generation", "OCR"]);
  });

  it("lists the installed models of a tool before the others", () => {
    const sections = catalogSectionsOf([
      row("missing", "imageGeneration", false),
      row("have", "imageGeneration", true),
      row("also-missing", "imageGeneration", false),
    ]);
    expect(sections[0]?.rows.map((r) => r.id)).toEqual(["have", "missing", "also-missing"]);
  });

  it("gives no sections for no rows", () => {
    expect(catalogSectionsOf([])).toEqual([]);
  });
});

describe("toolFilterOf", () => {
  it("reads a tool group from the query value", () => {
    expect(toolFilterOf("upscale")).toBe("upscale");
    expect(toolFilterOf("audioToAudio")).toBe("audioToAudio");
  });

  it("falls back to all for a missing or unknown value", () => {
    expect(toolFilterOf(null)).toBe("all");
    expect(toolFilterOf("playground-ocr")).toBe("all");
  });
});

describe("curatedCountOf and playgroundModelsFactOf", () => {
  it("adds the four catalogs together", () => {
    expect(
      curatedCountOf(
        catalogs({
          image: [image(), image({ id: "b" })],
          upscale: [upscale()],
          speech: [speech()],
          ocr: [ocr()],
        }),
      ),
    ).toBe(5);
  });

  it("is null while any catalog has not loaded", () => {
    expect(curatedCountOf(catalogs({ speech: null }))).toBeNull();
  });

  it("reads N installed of M, counting OCR among the installed", () => {
    const fact = playgroundModelsFactOf(
      catalogs({
        image: [image({ downloaded: true }), image({ id: "b" })],
        upscale: [upscale({ downloaded: true })],
        speech: [speech()],
        ocr: [ocr({ downloaded: true })],
      }),
    );
    expect(fact).toBe("3 installed of 5");
  });

  it("shows only the installed count until every catalog has loaded", () => {
    expect(
      playgroundModelsFactOf(catalogs({ ocr: null, image: [image({ downloaded: true })] })),
    ).toBe("1 installed");
  });
});

describe("runtimeNeedOf", () => {
  it("gives the image and upscaling tools stable-diffusion.cpp", () => {
    expect(runtimeNeedOf("imageGeneration")).toBe(SD_CPP_RUNTIME_ID);
    expect(runtimeNeedOf("imageToImage")).toBe(SD_CPP_RUNTIME_ID);
    expect(runtimeNeedOf("upscale")).toBe(SD_CPP_RUNTIME_ID);
  });

  it("gives the speech tools sherpa-onnx, and OCR the GenieX CLI", () => {
    expect(runtimeNeedOf("stt")).toBe(SHERPA_RUNTIME_ID);
    expect(runtimeNeedOf("tts")).toBe(SHERPA_RUNTIME_ID);
    expect(runtimeNeedOf("audioToAudio")).toBe(SHERPA_RUNTIME_ID);
    expect(runtimeNeedOf("ocr")).toBe("cli");
  });
});

describe("buildCatalogRows for Hugging Face image models", () => {
  const hubImage = (overrides: Partial<ImageModel>) =>
    image({
      id: "hub:owner/model:model-Q4.gguf",
      repo: "owner/model",
      tested: false,
      ...overrides,
    });

  it("lists an added image model only while it is downloaded or downloading", () => {
    const rows = buildCatalogRows(
      catalogs({
        image: [
          image({ id: "curated", tested: true }),
          hubImage({ id: "hub:a/idle:idle.gguf", repo: "a/idle" }),
          hubImage({ id: "hub:a/done:done.gguf", repo: "a/done", downloaded: true }),
          hubImage({ id: "hub:a/busy:busy.gguf", repo: "a/busy" }),
        ],
      }),
      new Set(["hub:a/busy:busy.gguf"]),
    );
    expect(rows.map((r) => r.id)).toEqual([
      "curated",
      "hub:a/done:done.gguf",
      "hub:a/busy:busy.gguf",
    ]);
  });

  it("opens an added image model's repo and leaves a curated model without one", () => {
    const rows = buildCatalogRows(
      catalogs({
        image: [image({ id: "curated", tested: true }), hubImage({ downloaded: true })],
      }),
    );
    expect(rows.map((r) => r.hubRepo)).toEqual([null, "owner/model"]);
  });

  it("counts an added image model in the curated total only once it is downloaded", () => {
    const counted = catalogs({
      image: [
        image({ id: "curated", tested: true }),
        hubImage({ id: "hub:a/idle:idle.gguf", repo: "a/idle" }),
        hubImage({ id: "hub:a/done:done.gguf", repo: "a/done", downloaded: true }),
      ],
    });
    expect(curatedCountOf(counted)).toBe(2);
  });

  it("groups an added image model by its input kind, like a curated one", () => {
    const rows = buildCatalogRows(
      catalogs({
        image: [hubImage({ downloaded: true, imageInput: "init" })],
      }),
    );
    expect(rows[0]?.group).toBe("imageToImage");
  });
});

describe("buildCatalogRows for Hugging Face OCR models", () => {
  it("opens a Hugging Face model's repo and leaves a curated model without one", () => {
    const rows = buildCatalogRows(
      catalogs({
        ocr: [
          ocr({ id: "glm-ocr", repo: "org/curated", tested: true }),
          ocr({ id: "hub:owner/ocr-model", repo: "owner/ocr-model", tested: false }),
        ],
      }),
    );
    expect(rows.map((r) => r.hubRepo)).toEqual([null, "owner/ocr-model"]);
  });
});

describe("buildCatalogRows for speech models from the sherpa-onnx releases", () => {
  const hubSpeech = (overrides: Partial<SpeechModel>) =>
    speech({
      id: "hub:sherpa-a.tar.bz2",
      tested: false,
      assetName: "sherpa-a.tar.bz2",
      ...overrides,
    });

  it("lists an added speech model only while it is downloaded or downloading", () => {
    const rows = buildCatalogRows(
      catalogs({
        speech: [
          speech({ id: "curated" }),
          hubSpeech({ id: "hub:idle.tar.bz2", assetName: "idle.tar.bz2" }),
          hubSpeech({ id: "hub:done.tar.bz2", assetName: "done.tar.bz2", downloaded: true }),
          hubSpeech({ id: "hub:busy.tar.bz2", assetName: "busy.tar.bz2" }),
        ],
      }),
      new Set(["hub:busy.tar.bz2"]),
    );
    expect(rows.map((r) => r.id)).toEqual(["curated", "hub:done.tar.bz2", "hub:busy.tar.bz2"]);
  });

  it("opens an added speech model's release asset and leaves a curated model without one", () => {
    const rows = buildCatalogRows(
      catalogs({ speech: [speech({ id: "curated" }), hubSpeech({ downloaded: true })] }),
    );
    expect(rows.map((r) => r.releaseAsset)).toEqual([null, "sherpa-a.tar.bz2"]);
    expect(rows.map((r) => r.hubRepo)).toEqual([null, null]);
  });

  it("counts an added speech model in the curated total only once it is downloaded", () => {
    const counted = catalogs({
      speech: [
        speech({ id: "curated" }),
        hubSpeech({ id: "hub:idle.tar.bz2", assetName: "idle.tar.bz2" }),
        hubSpeech({ id: "hub:done.tar.bz2", assetName: "done.tar.bz2", downloaded: true }),
      ],
    });
    expect(curatedCountOf(counted)).toBe(2);
  });
});

describe("buildCatalogRows for upscaling models added from Hugging Face", () => {
  const hubUpscale = (overrides: Partial<UpscaleModel>) =>
    upscale({ id: "hub:idle.gguf", tested: false, fileName: "idle.gguf", ...overrides });

  it("lists an added upscaling model only while it is downloaded or downloading", () => {
    const rows = buildCatalogRows(
      catalogs({
        upscale: [
          upscale({ id: "curated" }),
          hubUpscale({ id: "hub:idle.gguf", fileName: "idle.gguf" }),
          hubUpscale({ id: "hub:done.gguf", fileName: "done.gguf", downloaded: true }),
          hubUpscale({ id: "hub:busy.gguf", fileName: "busy.gguf" }),
        ],
      }),
      new Set(["hub:busy.gguf"]),
    );
    expect(rows.map((r) => r.id)).toEqual(["curated", "hub:done.gguf", "hub:busy.gguf"]);
  });

  it("opens an added upscaling model's file and leaves a curated model without one", () => {
    const rows = buildCatalogRows(
      catalogs({
        upscale: [
          upscale({ id: "curated" }),
          hubUpscale({ fileName: "done.gguf", downloaded: true }),
        ],
      }),
    );
    expect(rows.map((r) => r.upscaleFile)).toEqual([null, "done.gguf"]);
  });

  it("counts an added upscaling model in the curated total only once it is downloaded", () => {
    const counted = catalogs({
      upscale: [
        upscale({ id: "curated" }),
        hubUpscale({ id: "hub:idle.gguf", fileName: "idle.gguf" }),
        hubUpscale({ id: "hub:done.gguf", fileName: "done.gguf", downloaded: true }),
      ],
    });
    expect(curatedCountOf(counted)).toBe(2);
  });
});
