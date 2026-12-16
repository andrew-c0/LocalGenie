import { describe, expect, it } from "vitest";
import type { UpscaleHubModel, UpscaleModel } from "../types";
import {
  filterUpscaleHubModels,
  isHubUpscaleModel,
  isListedUpscaleModel,
  isSelectableUpscaleModel,
  shapeUpscaleHubModels,
  sortUpscaleHubModels,
  UPSCALE_HUB_URL,
  upscaleHubFactsOf,
  upscaleHubModelFromCatalog,
  upscaleHubModelOf,
  upscaleHubPathOf,
  upscaleHubRowData,
  upscaleHubStateOf,
  upscaleScaleLabel,
} from "./upscaleHub";

const MB = 1024 * 1024;

const hubModel = (overrides: Partial<UpscaleHubModel> = {}): UpscaleHubModel => ({
  fileName: "RealESRGAN_x4plus.gguf",
  name: "RealESRGAN x4plus",
  sizeBytes: 64 * MB,
  scale: 4,
  license: "BSD-3-Clause",
  originalUrl: "https://github.com/xinntao/Real-ESRGAN",
  unsupportedReason: null,
  modelId: "hub:RealESRGAN_x4plus.gguf",
  ...overrides,
});

const catalogModel = (overrides: Partial<UpscaleModel> = {}): UpscaleModel => ({
  id: "hub:RealESRGAN_x4plus.gguf",
  name: "RealESRGAN x4plus",
  description: "",
  license: "BSD-3-Clause",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: 64 * MB,
  downloaded: false,
  bestFor: "",
  tested: false,
  fileName: "RealESRGAN_x4plus.gguf",
  ...overrides,
});

describe("isHubUpscaleModel, isListedUpscaleModel and isSelectableUpscaleModel", () => {
  it("treats an untested model as added from Hugging Face", () => {
    expect(isHubUpscaleModel({ tested: true })).toBe(false);
    expect(isHubUpscaleModel({ tested: false })).toBe(true);
  });

  it("lists a curated model always, and an added one while downloaded or downloading", () => {
    const none = new Set<string>();
    expect(isListedUpscaleModel(catalogModel({ tested: true }), none)).toBe(true);
    expect(isListedUpscaleModel(catalogModel({ downloaded: false }), none)).toBe(false);
    expect(isListedUpscaleModel(catalogModel({ downloaded: true }), none)).toBe(true);
    expect(isListedUpscaleModel(catalogModel(), new Set(["hub:RealESRGAN_x4plus.gguf"]))).toBe(
      true,
    );
  });

  it("offers a curated model, and an added one only once downloaded", () => {
    expect(isSelectableUpscaleModel({ tested: true, downloaded: false })).toBe(true);
    expect(isSelectableUpscaleModel({ tested: false, downloaded: false })).toBe(false);
    expect(isSelectableUpscaleModel({ tested: false, downloaded: true })).toBe(true);
  });
});

describe("upscaleScaleLabel", () => {
  it("reads the scale as a multiple, or null when there is none", () => {
    expect(upscaleScaleLabel(4)).toBe("4x");
    expect(upscaleScaleLabel(null)).toBeNull();
  });
});

describe("filterUpscaleHubModels", () => {
  const models = [
    hubModel({ name: "RealESRGAN x4plus", fileName: "RealESRGAN_x4plus.gguf" }),
    hubModel({ name: "Anime 6B", fileName: "RealESRGAN_x4plus_anime_6B.gguf" }),
  ];

  it("keeps every model for a blank search", () => {
    expect(filterUpscaleHubModels(models, "   ")).toHaveLength(2);
  });

  it("matches the name or the file name, ignoring case", () => {
    expect(filterUpscaleHubModels(models, "ANIME").map((m) => m.name)).toEqual(["Anime 6B"]);
    expect(filterUpscaleHubModels(models, "x4plus").map((m) => m.name)).toEqual([
      "RealESRGAN x4plus",
      "Anime 6B",
    ]);
  });
});

describe("sortUpscaleHubModels", () => {
  const small = hubModel({ name: "Beta", sizeBytes: 1, scale: 2 });
  const large = hubModel({ name: "Alpha", sizeBytes: 9, scale: 4 });
  const broken = hubModel({ name: "Aardvark", sizeBytes: 0, unsupportedReason: "Not supported" });

  it("sorts by name, size or scale (highest first)", () => {
    expect(sortUpscaleHubModels([small, large], "name").map((m) => m.name)).toEqual([
      "Alpha",
      "Beta",
    ]);
    expect(sortUpscaleHubModels([large, small], "size").map((m) => m.name)).toEqual([
      "Beta",
      "Alpha",
    ]);
    expect(sortUpscaleHubModels([small, large], "scale").map((m) => m.name)).toEqual([
      "Alpha",
      "Beta",
    ]);
  });

  it("puts every unsupported file after every supported one", () => {
    expect(sortUpscaleHubModels([broken, large], "name").map((m) => m.name)).toEqual([
      "Alpha",
      "Aardvark",
    ]);
  });

  it("puts a file with no scale after the ones that name one", () => {
    const noScale = hubModel({ name: "Plain", scale: null });
    expect(sortUpscaleHubModels([noScale, small], "scale").map((m) => m.name)).toEqual([
      "Beta",
      "Plain",
    ]);
  });
});

describe("shapeUpscaleHubModels", () => {
  it("applies the search, then the sort", () => {
    const models = [
      hubModel({ name: "Zeta anime", scale: 2 }),
      hubModel({ name: "Alpha anime", scale: 4 }),
      hubModel({ name: "Photo", scale: 4 }),
    ];
    expect(
      shapeUpscaleHubModels(models, { query: "anime", sort: "name" }).map((m) => m.name),
    ).toEqual(["Alpha anime", "Zeta anime"]);
  });
});

describe("upscaleHubPathOf", () => {
  it("puts the file under the upscale tool's hub route, encoded", () => {
    expect(upscaleHubPathOf("a/b.gguf")).toBe("/models/playground/upscale/hub/a%2Fb.gguf");
  });
});

describe("upscaleHubStateOf", () => {
  it("reads installed from the catalog and downloading from the running downloads", () => {
    const model = hubModel();
    expect(upscaleHubStateOf(model, [catalogModel({ downloaded: true })], new Set())).toEqual({
      installed: true,
      downloading: false,
    });
    expect(upscaleHubStateOf(model, [], new Set(["hub:RealESRGAN_x4plus.gguf"]))).toEqual({
      installed: false,
      downloading: true,
    });
  });

  it("finds the catalog model by the model id of the file", () => {
    const other = catalogModel({ id: "other" });
    expect(upscaleHubModelOf(hubModel(), [other])).toBeNull();
    expect(upscaleHubModelOf(hubModel(), [other, catalogModel()])?.id).toBe(
      "hub:RealESRGAN_x4plus.gguf",
    );
  });
});

describe("upscaleHubModelFromCatalog", () => {
  it("takes the file, name, size and licence from the catalog entry, and leaves the scale and page empty", () => {
    expect(upscaleHubModelFromCatalog(catalogModel({ license: "" }))).toEqual({
      fileName: "RealESRGAN_x4plus.gguf",
      name: "RealESRGAN x4plus",
      sizeBytes: 64 * MB,
      scale: null,
      license: null,
      originalUrl: null,
      unsupportedReason: null,
      modelId: "hub:RealESRGAN_x4plus.gguf",
    });
  });
});

describe("upscaleHubRowData", () => {
  it("shows the size, scale and licence, and the state", () => {
    const row = upscaleHubRowData(hubModel(), { installed: false, downloading: false });
    expect(row.name).toBe("RealESRGAN x4plus");
    expect(row.facts).toBe("64.0 MB · 4x · BSD-3-Clause");
    expect(row.unavailable).toBeFalsy();
  });

  it("puts the reason a file cannot run first and greys the row", () => {
    const row = upscaleHubRowData(hubModel({ unsupportedReason: "Not a model file" }), {
      installed: false,
      downloading: false,
    });
    expect(row.unavailable).toBe(true);
    expect(row.facts.startsWith("Not a model file")).toBe(true);
  });
});

describe("upscaleHubFactsOf", () => {
  it("gives the scale, size and licence, with Unknown where the file names none", () => {
    expect(upscaleHubFactsOf(hubModel())).toEqual([
      { label: "Scale", value: "4x" },
      { label: "Size", value: "64.0 MB" },
      { label: "License", value: "BSD-3-Clause" },
    ]);
    expect(upscaleHubFactsOf(hubModel({ scale: null, license: null }))).toEqual([
      { label: "Scale", value: "Unknown" },
      { label: "Size", value: "64.0 MB" },
      { label: "License", value: "Unknown" },
    ]);
  });

  it("links the repo that the page points to", () => {
    expect(UPSCALE_HUB_URL).toBe("https://huggingface.co/wbruna/upscalers-sdcpp-gguf");
  });
});
