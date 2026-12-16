import { describe, expect, it } from "vitest";
import type { HubFileEntry, HubModel } from "../services/hubApi";
import type { ImageModel } from "../types";
import {
  FAMILY_NOT_SUPPORTED_REASON,
  imageHubBrowseOptions,
  imageHubFamilyOf,
  imageHubModelIdOf,
  imageHubRepoOf,
  imageHubRowData,
  imageHubSupportReason,
  imageHubVariantReason,
  imageHubVariantStateOf,
  imageHubVariantsOf,
  imageRepoStateOf,
  isHubImageModel,
  NO_GGUF_REASON,
  PARTIAL_MODEL_REASON,
} from "./imageHub";
import type { ModelListRowData } from "./modelListRow";
import { NEEDS_ACCESS_REASON } from "./playgroundHub";

const GIB = 1024 ** 3;

const SDXL_TAGS = ["base_model:stabilityai/sdxl-turbo"];

const hubModel = (overrides: Partial<HubModel>): HubModel => ({
  _id: "id",
  id: "owner/model",
  tags: SDXL_TAGS,
  siblings: [{ rfilename: "sdxl-turbo-Q4_0.gguf" }],
  ...overrides,
});

const imageModel = (overrides: Partial<ImageModel>): ImageModel => ({
  id: "hub:owner/model:model-Q4_0.gguf",
  name: "Model",
  description: "",
  license: "",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  totalBytes: 0,
  downloaded: false,
  files: [],
  defaults: { width: 512, height: 512, steps: 4, cfgScale: 1 },
  supportsNegativePrompt: false,
  cfgAdjustable: true,
  imageInput: "none",
  repo: "owner/model",
  tested: false,
  ...overrides,
});

const row: ModelListRowData = {
  name: "owner/model",
  capabilityBadges: [],
  facts: "4B · Q4_0",
  states: [{ kind: "ramFit", label: "Fits in memory", level: "fits" }],
};

describe("imageHubFamilyOf", () => {
  it.each([
    ["black-forest-labs/FLUX.1-schnell", "flux1Schnell"],
    ["black-forest-labs/FLUX.1-dev", "flux1Dev"],
    ["black-forest-labs/FLUX.2-klein-4B", "flux2Klein4b"],
    ["black-forest-labs/FLUX.2-klein-9B", "flux2Klein9b"],
    ["Tongyi-MAI/Z-Image-Turbo", "zImageTurbo"],
    ["stable-diffusion-v1-5/stable-diffusion-v1-5", "sd15"],
    ["runwayml/stable-diffusion-v1-5", "sd15"],
    ["stabilityai/sd-turbo", "sd15Turbo"],
    ["stabilityai/stable-diffusion-xl-base-1.0", "sdxl"],
    ["stabilityai/sdxl-turbo", "sdxlTurbo"],
  ])("reads the family of %s from its base_model tag, plain or quantized", (repo, family) => {
    expect(imageHubFamilyOf([`base_model:${repo}`])).toBe(family);
    expect(imageHubFamilyOf([`base_model:quantized:${repo}`])).toBe(family);
  });

  it("does not guess the family from the repo name or the other tags", () => {
    expect(imageHubFamilyOf(["flux1-schnell", "text-to-image", "gguf"])).toBeNull();
    expect(imageHubFamilyOf([])).toBeNull();
  });

  it("ignores other relations and base models it does not support", () => {
    expect(imageHubFamilyOf(["base_model:finetune:stabilityai/sdxl-turbo"])).toBeNull();
    expect(imageHubFamilyOf(["base_model:some/other-model"])).toBeNull();
  });

  it("takes the first tag that names a supported base model", () => {
    expect(
      imageHubFamilyOf([
        "base_model:some/other-model",
        "base_model:quantized:stabilityai/sdxl-turbo",
      ]),
    ).toBe("sdxlTurbo");
  });
});

describe("imageHubSupportReason", () => {
  it("offers a supported repo with a whole GGUF file", () => {
    expect(
      imageHubSupportReason({
        gated: false,
        tags: SDXL_TAGS,
        filenames: ["sdxl-turbo-Q4_0.gguf"],
      }),
    ).toBeNull();
  });

  it("asks for access first when the repo is gated", () => {
    expect(imageHubSupportReason({ gated: true, tags: [], filenames: null })).toBe(
      NEEDS_ACCESS_REASON,
    );
  });

  it("names a family that is not supported yet", () => {
    expect(
      imageHubSupportReason({
        gated: false,
        tags: ["base_model:some/other-model"],
        filenames: ["model-Q4_0.gguf"],
      }),
    ).toBe(FAMILY_NOT_SUPPORTED_REASON);
  });

  it("names a repo with no whole GGUF file: no file, only shards, or only projectors", () => {
    expect(
      imageHubSupportReason({ gated: false, tags: SDXL_TAGS, filenames: ["model.safetensors"] }),
    ).toBe(NO_GGUF_REASON);
    expect(
      imageHubSupportReason({
        gated: false,
        tags: SDXL_TAGS,
        filenames: ["model-00001-of-00002.gguf", "mmproj-F16.gguf"],
      }),
    ).toBe(NO_GGUF_REASON);
  });

  it("does not judge the GGUF files before the file list is read", () => {
    expect(imageHubSupportReason({ gated: false, tags: SDXL_TAGS, filenames: null })).toBeNull();
  });
});

describe("imageHubVariantsOf", () => {
  it("offers each whole GGUF file as a quant, smallest first, without shards, projectors or folders", () => {
    const entries: HubFileEntry[] = [
      { type: "file", path: "flux-Q8_0.gguf", size: 9 * GIB },
      { type: "file", path: "flux-Q4_K_S.gguf", size: 6 * GIB },
      { type: "file", path: "flux-Q4_K_S-00001-of-00002.gguf", size: 3 * GIB },
      { type: "file", path: "mmproj-F16.gguf", size: 1 },
      { type: "file", path: "README.md", size: 1 },
      { type: "file", path: "sub/flux-Q2_K.gguf", size: 1 },
      { type: "directory", path: "onnx" },
    ];
    const groups = imageHubVariantsOf(entries);
    expect(groups.map((group) => group.main.filename)).toEqual([
      "flux-Q4_K_S.gguf",
      "flux-Q8_0.gguf",
    ]);
    expect(groups.map((group) => group.main.precision)).toEqual(["Q4_K_S", "Q8_0"]);
    expect(groups.every((group) => group.sidecars.length === 0)).toBe(true);
  });

  it("names a file with no precision in its name as unknown", () => {
    const [group] = imageHubVariantsOf([{ type: "file", path: "flux-schnell.gguf", size: 5 }]);
    expect(group?.main.precision).toBe("unknown");
    expect(group?.main.size).toBe(5);
  });
});

describe("imageHubVariantReason", () => {
  it("offers an SD 1.5 or SDXL file only when it is a whole checkpoint", () => {
    expect(imageHubVariantReason("sd15", 1.5 * GIB - 1)).toBe(PARTIAL_MODEL_REASON);
    expect(imageHubVariantReason("sd15", 1.5 * GIB)).toBeNull();
    expect(imageHubVariantReason("sdxlTurbo", 3 * GIB)).toBe(PARTIAL_MODEL_REASON);
    expect(imageHubVariantReason("sdxl", 3.5 * GIB)).toBeNull();
  });

  it("does not size-check the other families, an unknown size or no family", () => {
    expect(imageHubVariantReason("flux1Dev", 1)).toBeNull();
    expect(imageHubVariantReason("sdxl", undefined)).toBeNull();
    expect(imageHubVariantReason(null, 1)).toBeNull();
  });
});

describe("image model ids", () => {
  it("builds the id as hub:<repo>:<file> and reads the repo back", () => {
    const id = imageHubModelIdOf("owner/model", "model-Q4_0.gguf");
    expect(id).toBe("hub:owner/model:model-Q4_0.gguf");
    expect(imageHubRepoOf(id)).toBe("owner/model");
  });

  it("reads no repo from a curated or other download id", () => {
    expect(imageHubRepoOf("sdxl-turbo")).toBeNull();
    expect(imageHubRepoOf("playground:sdxl-turbo")).toBeNull();
  });

  it("tells an added model from a curated one by its tested flag", () => {
    expect(isHubImageModel({ tested: false })).toBe(true);
    expect(isHubImageModel({ tested: true })).toBe(false);
  });
});

describe("imageRepoStateOf", () => {
  it("reads a repo's state from its downloaded files and its running downloads", () => {
    const models = [
      imageModel({ id: "hub:a/b:b.gguf", repo: "a/b", downloaded: true }),
      imageModel({ id: "hub:c/d:d.gguf", repo: "c/d" }),
    ];
    expect(imageRepoStateOf("a/b", models, new Set())).toEqual({
      installed: true,
      downloading: false,
    });
    expect(imageRepoStateOf("c/d", models, new Set(["hub:c/d:d.gguf"]))).toEqual({
      installed: false,
      downloading: true,
    });
    expect(imageRepoStateOf("e/f", models, new Set(["hub:c/d:d.gguf"]))).toEqual({
      installed: false,
      downloading: false,
    });
  });
});

describe("imageHubRowData", () => {
  it("keeps the RAM fit and takes the repo's state from the image catalog", () => {
    const result = imageHubRowData(hubModel({}), row, { installed: true, downloading: false });
    expect(result.states.map((state) => state.kind)).toEqual(["installed", "ramFit"]);
    expect(result.unavailable).toBeUndefined();
  });

  it("does not show a GenieX install as this repo's state", () => {
    const withInstall: ModelListRowData = {
      ...row,
      states: [{ kind: "installed", label: "Installed on this device" }],
    };
    const result = imageHubRowData(hubModel({}), withInstall, {
      installed: false,
      downloading: false,
    });
    expect(result.states.map((state) => state.kind)).toEqual([]);
  });

  it("greys an unsupported repo and puts its reason first", () => {
    const result = imageHubRowData(hubModel({ tags: [] }), row, {
      installed: false,
      downloading: false,
    });
    expect(result.unavailable).toBe(true);
    expect(result.facts).toBe(`${FAMILY_NOT_SUPPORTED_REASON} · 4B · Q4_0`);
  });

  it("shows the access reason for a gated repo", () => {
    const result = imageHubRowData(hubModel({ gated: "manual" }), row, {
      installed: false,
      downloading: false,
    });
    expect(result.states.map((state) => state.kind)).toContain("gated");
    expect(result.facts.startsWith(NEEDS_ACCESS_REASON)).toBe(true);
  });
});

describe("imageHubBrowseOptions", () => {
  it("lists the repos of one image pipeline with their files and no default search", () => {
    expect(imageHubBrowseOptions("imageGeneration")).toEqual({
      fixedTags: ["text-to-image"],
      withSiblings: true,
    });
    expect(imageHubBrowseOptions("imageToImage")).toEqual({
      fixedTags: ["image-to-image"],
      withSiblings: true,
    });
  });
});

describe("imageHubVariantStateOf", () => {
  const base: Parameters<typeof imageHubVariantStateOf>[0] = {
    repo: "owner/model",
    fileName: "model-Q4_0.gguf",
    sizeBytes: 4 * GIB,
    family: "flux1Dev",
    repoReason: null,
    models: [],
    activeModelIds: new Set(),
  };
  const id = "hub:owner/model:model-Q4_0.gguf";

  it("offers a file that is neither downloaded nor downloading", () => {
    expect(imageHubVariantStateOf(base)).toEqual({
      downloaded: false,
      downloading: false,
      unavailable: null,
    });
  });

  it("reads a downloaded file from the image catalog and keeps it usable", () => {
    const state = imageHubVariantStateOf({
      ...base,
      repoReason: NO_GGUF_REASON,
      models: [imageModel({ id, downloaded: true })],
    });
    expect(state).toEqual({ downloaded: true, downloading: false, unavailable: null });
  });

  it("marks a file downloading while its Playground download runs", () => {
    const state = imageHubVariantStateOf({ ...base, activeModelIds: new Set([id]) });
    expect(state.downloading).toBe(true);
    expect(state.downloaded).toBe(false);
  });

  it("greys a file that is not downloaded for the repo's reason", () => {
    const state = imageHubVariantStateOf({ ...base, repoReason: FAMILY_NOT_SUPPORTED_REASON });
    expect(state.unavailable).toBe(FAMILY_NOT_SUPPORTED_REASON);
  });

  it("greys a partial checkpoint of a Stable Diffusion family for its size", () => {
    const state = imageHubVariantStateOf({ ...base, family: "sdxl", sizeBytes: 2 * GIB });
    expect(state.unavailable).toBe(PARTIAL_MODEL_REASON);
  });

  it("ignores a download of another repo's file", () => {
    const state = imageHubVariantStateOf({
      ...base,
      activeModelIds: new Set(["hub:other/repo:model-Q4_0.gguf"]),
    });
    expect(state.downloading).toBe(false);
  });
});
