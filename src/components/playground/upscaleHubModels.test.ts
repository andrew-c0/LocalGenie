import { beforeEach, describe, expect, it, vi } from "vitest";
import { addUpscaleHubModel, listUpscaleModels } from "../../services/playground";
import { usePlaygroundStore } from "../../stores/playgroundStore";
import type { UpscaleHubModel, UpscaleModel } from "../../types";
import { toast } from "../../utils/toast";
import { beginPlaygroundDownload } from "../shell/DownloadDrawer/playgroundDownloads";
import { downloadCatalogModel } from "./playgroundSelection";
import { downloadUpscaleHubModel } from "./upscaleHubModels";

vi.mock("../../services/playground", () => ({
  addUpscaleHubModel: vi.fn(),
  listUpscaleModels: vi.fn(),
}));
vi.mock("../shell/DownloadDrawer/playgroundDownloads", () => ({
  beginPlaygroundDownload: vi.fn(),
}));
vi.mock("./playgroundSelection", () => ({
  downloadCatalogModel: vi.fn(),
}));
vi.mock("../../utils/toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

const addMock = vi.mocked(addUpscaleHubModel);
const listMock = vi.mocked(listUpscaleModels);

const FILE: UpscaleHubModel = {
  fileName: "RealESRGAN_x4plus.gguf",
  name: "RealESRGAN x4plus",
  sizeBytes: 100,
  scale: 4,
  license: "BSD-3-Clause",
  originalUrl: null,
  unsupportedReason: null,
  modelId: "hub:RealESRGAN_x4plus.gguf",
};

const CATALOG_ENTRY: UpscaleModel = {
  id: "hub:RealESRGAN_x4plus.gguf",
  name: "RealESRGAN x4plus",
  description: "",
  license: "BSD-3-Clause",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: 100,
  downloaded: false,
  bestFor: "",
  tested: false,
  fileName: "RealESRGAN_x4plus.gguf",
};

describe("downloadUpscaleHubModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlaygroundStore.setState({ upscaleModels: [] });
  });

  it("refuses a file the app cannot run, without listing it", async () => {
    const ok = await downloadUpscaleHubModel({ ...FILE, unsupportedReason: "Not supported" });
    expect(ok).toBe(false);
    expect(addMock).not.toHaveBeenCalled();
    expect(beginPlaygroundDownload).not.toHaveBeenCalled();
  });

  it("starts a file the catalog already lists as a catalog model's download, without listing it again", async () => {
    usePlaygroundStore.setState({ upscaleModels: [CATALOG_ENTRY] });
    const ok = await downloadUpscaleHubModel(FILE);
    expect(ok).toBe(true);
    expect(addMock).not.toHaveBeenCalled();
    expect(downloadCatalogModel).toHaveBeenCalledWith("upscale", CATALOG_ENTRY);
  });

  it("lists a file the catalog does not have, reads the catalog again, then starts the download", async () => {
    addMock.mockResolvedValue("hub:RealESRGAN_x4plus.gguf");
    listMock.mockResolvedValue([{ ...CATALOG_ENTRY }]);
    const ok = await downloadUpscaleHubModel(FILE);
    expect(ok).toBe(true);
    expect(addMock).toHaveBeenCalledWith({ fileName: FILE.fileName, sizeBytes: FILE.sizeBytes });
    expect(listMock).toHaveBeenCalled();
    expect(beginPlaygroundDownload).toHaveBeenCalledWith({
      kind: "upscale",
      modelId: "hub:RealESRGAN_x4plus.gguf",
      name: "RealESRGAN x4plus",
    });
  });

  it("toasts and starts nothing when the file cannot be listed", async () => {
    addMock.mockRejectedValue("disk full");
    const ok = await downloadUpscaleHubModel(FILE);
    expect(ok).toBe(false);
    expect(beginPlaygroundDownload).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Could not add the model",
      "RealESRGAN x4plus: disk full",
    );
  });
});
