import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GGUFVariant } from "../../stores/downloadStore";

const addOcrHubModel = vi.fn();
const listOcrModels = vi.fn();
vi.mock("../../services/playground", () => ({
  addOcrHubModel: (repo: string) => addOcrHubModel(repo),
  listOcrModels: () => listOcrModels(),
}));

const toastError = vi.fn();
vi.mock("../../utils/toast", () => ({
  toast: {
    error: (title: string, body?: string) => toastError(title, body),
    info: vi.fn(),
    success: vi.fn(),
  },
}));

import { useDownloadStore } from "../../stores/downloadStore";
import { downloadHubVariantForOcr, listHubModelForOcr } from "./ocrHubModels";

const variant: GGUFVariant = {
  repoId: "owner/ocr-model",
  main: { filename: "model-Q4_K_M.gguf", precision: "Q4_K_M", sizeLabel: null, shard: null },
  sidecars: [{ filename: "mmproj-F16.gguf", precision: "F16", sizeLabel: null, shard: null }],
};

beforeEach(() => {
  addOcrHubModel.mockReset();
  listOcrModels.mockReset();
  toastError.mockReset();
  listOcrModels.mockResolvedValue([]);
  useDownloadStore.setState({ downloads: [] });
});

describe("downloadHubVariantForOcr", () => {
  it("lists the repo for OCR, then queues the normal download", async () => {
    addOcrHubModel.mockResolvedValue(undefined);

    const queued = await downloadHubVariantForOcr(variant);

    expect(queued).toBe(true);
    expect(addOcrHubModel).toHaveBeenCalledWith("owner/ocr-model");
    const entry = useDownloadStore.getState().downloads.find((d) => d.id === "owner/ocr-model");
    expect(entry?.status).toBe("queued");
    expect(entry?.variant?.sidecars).toHaveLength(1);
  });

  it("queues nothing and says why when the repo cannot be listed", async () => {
    addOcrHubModel.mockRejectedValue("Hugging Face API error 500: Server Error");

    const queued = await downloadHubVariantForOcr(variant);

    expect(queued).toBe(false);
    expect(useDownloadStore.getState().downloads).toEqual([]);
    expect(toastError).toHaveBeenCalledWith(
      "Could not use the model for OCR",
      expect.stringContaining("owner/ocr-model"),
    );
  });
});

describe("listHubModelForOcr", () => {
  it("re-reads the OCR catalog once the repo is listed", async () => {
    addOcrHubModel.mockResolvedValue(undefined);

    expect(await listHubModelForOcr("owner/ocr-model")).toBe(true);
    expect(listOcrModels).toHaveBeenCalledTimes(1);
  });

  it("leaves the catalog alone when the repo was not listed", async () => {
    addOcrHubModel.mockRejectedValue("boom");

    expect(await listHubModelForOcr("owner/ocr-model")).toBe(false);
    expect(listOcrModels).not.toHaveBeenCalled();
  });
});
