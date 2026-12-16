import { beforeEach, describe, expect, it, vi } from "vitest";
import { listUpscaleHubModels } from "../services/playground";
import type { UpscaleHubModel } from "../types";
import { UPSCALE_HUB_LOAD_ERROR } from "../utils/upscaleText";
import { useUpscaleHubStore } from "./upscaleHubStore";

vi.mock("../services/playground", () => ({
  listUpscaleHubModels: vi.fn(),
}));

const listMock = vi.mocked(listUpscaleHubModels);

const FILE: UpscaleHubModel = {
  fileName: "RealESRGAN_x4plus.gguf",
  name: "RealESRGAN x4plus",
  sizeBytes: 100,
  scale: 4,
  license: null,
  originalUrl: null,
  unsupportedReason: null,
  modelId: "hub:RealESRGAN_x4plus.gguf",
};

describe("useUpscaleHubStore", () => {
  beforeEach(() => {
    listMock.mockReset();
    useUpscaleHubStore.setState({ items: null, isLoading: false, error: null });
  });

  it("reads the repo's files once, when loadIfNeeded runs", async () => {
    listMock.mockResolvedValue([FILE]);
    useUpscaleHubStore.getState().loadIfNeeded();
    await vi.waitFor(() => expect(useUpscaleHubStore.getState().isLoading).toBe(false));
    expect(listMock).toHaveBeenCalledWith(false);
    expect(useUpscaleHubStore.getState().items).toEqual([FILE]);
  });

  it("asks Hugging Face again on a refresh", async () => {
    listMock.mockResolvedValue([FILE]);
    await useUpscaleHubStore.getState().load(true);
    expect(listMock).toHaveBeenCalledWith(true);
  });

  it("keeps the raw failure text, and falls back to the upscaling message without one", async () => {
    listMock.mockRejectedValueOnce("network is unreachable");
    await useUpscaleHubStore.getState().load(false);
    expect(useUpscaleHubStore.getState().error).toBe("network is unreachable");

    listMock.mockRejectedValueOnce(new Error(""));
    await useUpscaleHubStore.getState().load(false);
    expect(useUpscaleHubStore.getState().error).toBe(UPSCALE_HUB_LOAD_ERROR);
  });
});
