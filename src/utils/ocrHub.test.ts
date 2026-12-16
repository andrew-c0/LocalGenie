import { describe, expect, it } from "vitest";
import type { HubModel } from "../services/hubApi";
import type { OcrModel } from "../types";
import type { ModelListRowData } from "./modelListRow";
import {
  hubModelOcrSupport,
  isHubOcrId,
  listedOcrRepos,
  NEEDS_ACCESS_REASON,
  NO_PROJECTOR_REASON,
  OCR_HUB_BROWSE_OPTIONS,
  ocrHubPathOf,
  ocrHubRowData,
  ocrSupportReason,
} from "./ocrHub";

const model = (overrides: Partial<HubModel>): HubModel => ({
  _id: "id",
  id: "owner/ocr-model",
  ...overrides,
});

const row: ModelListRowData = {
  name: "owner/ocr-model",
  capabilityBadges: [],
  facts: "4B · Q4_K_M",
  states: [],
};

describe("ocrSupportReason", () => {
  it("accepts a repo with a projector beside its model", () => {
    expect(
      ocrSupportReason({ gated: false, filenames: ["model-Q4_K_M.gguf", "mmproj-F16.gguf"] }),
    ).toBeNull();
  });

  it("finds a projector whose name has the model's name in it", () => {
    expect(ocrSupportReason({ gated: false, filenames: ["model-mmproj-7B-F16.gguf"] })).toBeNull();
  });

  it("says a repo has no projector when no top-level projector file is listed", () => {
    expect(ocrSupportReason({ gated: false, filenames: ["model-Q4_K_M.gguf"] })).toBe(
      NO_PROJECTOR_REASON,
    );
  });

  it("does not count a projector in a folder", () => {
    expect(ocrSupportReason({ gated: false, filenames: ["vision/mmproj-F16.gguf"] })).toBe(
      NO_PROJECTOR_REASON,
    );
  });

  it("gives the access reason first for a gated repo", () => {
    expect(ocrSupportReason({ gated: true, filenames: ["model-Q4_K_M.gguf"] })).toBe(
      NEEDS_ACCESS_REASON,
    );
  });

  it("does not judge the projector while the file list is not read", () => {
    expect(ocrSupportReason({ gated: false, filenames: null })).toBeNull();
  });
});

describe("hubModelOcrSupport", () => {
  it("reads the files of the list entry", () => {
    const withProjector = model({ siblings: [{ rfilename: "mmproj-F16.gguf" }] });
    const without = model({ siblings: [{ rfilename: "model.gguf" }] });
    expect(hubModelOcrSupport(withProjector)).toBeNull();
    expect(hubModelOcrSupport(without)).toBe(NO_PROJECTOR_REASON);
  });

  it("does not block a list entry that carries no file list", () => {
    expect(hubModelOcrSupport(model({ gated: false }))).toBeNull();
  });

  it("reports a gated list entry", () => {
    expect(hubModelOcrSupport(model({ gated: "auto", siblings: [] }))).toBe(NEEDS_ACCESS_REASON);
  });
});

describe("ocrHubRowData", () => {
  it("leaves a runnable repo's row as it is", () => {
    const supported = model({ siblings: [{ rfilename: "mmproj-F16.gguf" }] });
    expect(ocrHubRowData(supported, row)).toBe(row);
  });

  it("greys a repo that cannot run and puts the reason first in its facts", () => {
    const unsupported = model({ siblings: [{ rfilename: "model.gguf" }] });
    const result = ocrHubRowData(unsupported, row);
    expect(result.unavailable).toBe(true);
    expect(result.facts).toBe(`${NO_PROJECTOR_REASON} · 4B · Q4_K_M`);
  });

  it("shows the access reason for a gated repo", () => {
    const gated = model({ gated: "manual", siblings: [{ rfilename: "mmproj-F16.gguf" }] });
    expect(ocrHubRowData(gated, row).facts).toBe(`${NEEDS_ACCESS_REASON} · 4B · Q4_K_M`);
  });
});

describe("ocrHubPathOf", () => {
  it("encodes the repo into one path segment", () => {
    const path = ocrHubPathOf("owner/ocr-model");
    expect(path).toBe("/models/playground/ocr/hub/owner%2Focr-model");
    const segment = path.split("/").pop() ?? "";
    expect(decodeURIComponent(segment)).toBe("owner/ocr-model");
  });
});

describe("isHubOcrId", () => {
  it("recognises the hub prefix only", () => {
    expect(isHubOcrId("hub:owner/ocr-model")).toBe(true);
    expect(isHubOcrId("glm-ocr")).toBe(false);
  });
});

describe("listedOcrRepos", () => {
  const ocr = (repo: string): OcrModel => ({ id: repo, repo, tested: true }) as unknown as OcrModel;

  it("is empty while the OCR catalog is not read", () => {
    expect(listedOcrRepos(null).size).toBe(0);
  });

  it("collects the repos of every listed OCR model", () => {
    expect([...listedOcrRepos([ocr("a/one"), ocr("b/two")])]).toEqual(["a/one", "b/two"]);
  });
});

describe("OCR_HUB_BROWSE_OPTIONS", () => {
  it("searches for ocr among image-to-text GGUF repos and lists their files", () => {
    expect(OCR_HUB_BROWSE_OPTIONS).toEqual({
      defaultSearch: "ocr",
      fixedTags: ["image-text-to-text"],
      withSiblings: true,
    });
  });
});
