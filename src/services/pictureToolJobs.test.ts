import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaygroundStore } from "../stores/playgroundStore";
import type {
  ImageGenerateRequest,
  ImageModel,
  PlaygroundImageDone,
  UpscaleModel,
  UpscaleRequest,
} from "../types";
import { EDIT_IMAGE_TOOL, UPSCALE_IMAGE_TOOL } from "../utils/appTools";
import { editFailedText, noModelText, upscaleFailedText } from "../utils/appToolText";
import { NO_PICTURE_LIMITS } from "../utils/pictureToolLimits";
import type { JobWaitEnd } from "./playgroundJobWait";

const listImageModels = vi.fn();
const listUpscaleModels = vi.fn();
const generateImage = vi.fn();
const upscaleImage = vi.fn();
const cancelImage = vi.fn();
vi.mock("./playground", () => ({
  PLAYGROUND_IMAGE_DONE_EVENT: "playground-image-done",
  PLAYGROUND_IMAGE_PROGRESS_EVENT: "playground-image-progress",
  listImageModels: () => listImageModels(),
  listUpscaleModels: () => listUpscaleModels(),
  generateImage: (request: ImageGenerateRequest) => generateImage(request),
  upscaleImage: (request: UpscaleRequest) => upscaleImage(request),
  cancelImage: (jobId: string) => cancelImage(jobId),
}));

const loadToolEditModel = vi.fn();
const loadToolUpscaleModel = vi.fn();
const loadPictureToolLimits = vi.fn();
vi.mock("./playgroundToolSettings", () => ({
  loadToolEditModel: () => loadToolEditModel(),
  loadToolUpscaleModel: () => loadToolUpscaleModel(),
  loadPictureToolLimits: () => loadPictureToolLimits(),
  loadToolImageModel: () => Promise.resolve(null),
  loadToolSwapPolicy: () => Promise.resolve("whenShort"),
}));

const readPictureSize = vi.fn();
vi.mock("./pictureSize", () => ({
  readPictureSize: (path: string) => readPictureSize(path),
}));

/** What the job wait returns: set by each test. It is given the job's spec, so a test can start the job. */
type WaitImpl = (spec: { start: () => Promise<void> }) => Promise<JobWaitEnd<PlaygroundImageDone>>;
let waitImpl: WaitImpl = () => Promise.reject(new Error("no wait set"));
vi.mock("./playgroundJobWait", () => ({
  runPlaygroundJob: (spec: { start: () => Promise<void> }) => waitImpl(spec),
}));

// The swap manager runs the job at once here: the memory decision is tested in its own file.
vi.mock("./toolModelSwap", () => ({
  runToolJob: async <T>(request: {
    run: (context: { reportPhase: (phase: string) => void }) => Promise<T>;
  }) => ({
    kind: "ran",
    value: await request.run({ reportPhase: () => undefined }),
    chatModel: "kept",
    restoreError: null,
  }),
}));

import { runEditTool, runUpscaleTool } from "./pictureToolJobs";

const SESSION = "s1";
const PICTURE = "C:/in/cat.png";
const SOURCE = { width: 1000, height: 500 };

function imageModel(imageInput: ImageModel["imageInput"]): ImageModel {
  return {
    id: "org/edit-sd",
    name: "Edit SD",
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
    imageInput,
    repo: null,
    tested: true,
  };
}

function upscaleModel(overrides: Partial<UpscaleModel> = {}): UpscaleModel {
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

function reported(payload: Partial<PlaygroundImageDone>): JobWaitEnd<PlaygroundImageDone> {
  return {
    kind: "reported",
    payload: {
      jobId: "x",
      status: "done",
      path: "C:/out/result.png",
      seed: 1,
      seconds: 2,
      ...payload,
    },
    cancelledBy: null,
  };
}

/** The wait starts the job, then ends with `end`. */
function endWith(end: JobWaitEnd<PlaygroundImageDone>): WaitImpl {
  return async (spec) => {
    await spec.start();
    return end;
  };
}

describe("runEditTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listImageModels.mockResolvedValue([imageModel("init")]);
    loadToolEditModel.mockResolvedValue(null);
    loadPictureToolLimits.mockResolvedValue(NO_PICTURE_LIMITS);
    readPictureSize.mockResolvedValue(SOURCE);
    generateImage.mockResolvedValue(undefined);
    cancelImage.mockResolvedValue(undefined);
    waitImpl = endWith(reported({}));
    usePlaygroundStore.setState({
      form: { ...usePlaygroundStore.getState().form, device: "auto" },
    });
  });

  it("says which model to download when no image to image model is installed", async () => {
    listImageModels.mockResolvedValue([imageModel("none")]);
    const result = await runEditTool(
      { path: PICTURE, prompt: "a cat", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(result).toEqual({ status: "error", content: noModelText(EDIT_IMAGE_TOOL) });
    expect(generateImage).not.toHaveBeenCalled();
  });

  it("sends the input picture and the default strength to a re-draw model, then shows the new picture first", async () => {
    const result = await runEditTool(
      { path: PICTURE, prompt: "a cat in a hat", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );

    expect(readPictureSize).toHaveBeenCalledWith(PICTURE);
    expect(generateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: "org/edit-sd",
        prompt: "a cat in a hat",
        inputPath: PICTURE,
        strength: 0.6,
        width: 720,
        height: 368,
      }),
    );
    expect(result.status).toBe("ok");
    expect(result.content).toBe("Edited cat.png into a 720×368 image, saved as C:/out/result.png.");
    const [shown, input] = result.displayAttachments ?? [];
    expect(shown).toMatchObject({ kind: "image", path: "C:/out/result.png" });
    expect(input).toMatchObject({ kind: "image", path: PICTURE, name: "cat.png" });
    expect(shown?.id).not.toBe(input?.id);
  });

  it("uses the saved steps and largest picture, and says when the picture was reduced to the limit", async () => {
    loadPictureToolLimits.mockResolvedValue({ steps: 4, maxPixels: 256 * 256 });
    const result = await runEditTool(
      { path: PICTURE, prompt: "a cat in a hat", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(generateImage).toHaveBeenCalledWith(
      expect.objectContaining({ width: 352, height: 176, steps: 4 }),
    );
    expect(result.content).toBe(
      "Edited cat.png into a 352×176 image (the requested 720×368 was above the 256×256 limit), saved as C:/out/result.png.",
    );
  });

  it("sends no strength to an instruction edit model", async () => {
    listImageModels.mockResolvedValue([imageModel("reference")]);
    await runEditTool(
      { path: PICTURE, prompt: "remove the hat", negativePrompt: null, strength: 0.9 },
      SESSION,
      () => false,
    );
    const request = generateImage.mock.calls[0]?.[0] as ImageGenerateRequest;
    expect(request.inputPath).toBe(PICTURE);
    expect(request).not.toHaveProperty("strength");
  });

  it("uses the saved edit model when it is installed", async () => {
    listImageModels.mockResolvedValue([
      imageModel("init"),
      { ...imageModel("reference"), id: "org/pick" },
    ]);
    loadToolEditModel.mockResolvedValue("org/pick");
    await runEditTool(
      { path: PICTURE, prompt: "x", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(generateImage).toHaveBeenCalledWith(expect.objectContaining({ modelId: "org/pick" }));
  });

  it("says the edit was stopped when the job is cancelled", async () => {
    waitImpl = endWith(reported({ status: "cancelled" }));
    const result = await runEditTool(
      { path: PICTURE, prompt: "x", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(result).toMatchObject({ status: "cancelled" });
  });

  it("says the edit failed, with the reason the job gave", async () => {
    waitImpl = endWith(reported({ status: "error", error: "out of memory" }));
    const result = await runEditTool(
      { path: PICTURE, prompt: "x", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(result).toEqual({ status: "error", content: editFailedText("out of memory") });
  });

  it("says the edit failed when the picture cannot be read", async () => {
    readPictureSize.mockRejectedValue(new Error("Cannot read C:/in/cat.png"));
    const result = await runEditTool(
      { path: PICTURE, prompt: "x", negativePrompt: null, strength: null },
      SESSION,
      () => false,
    );
    expect(result).toEqual({
      status: "error",
      content: editFailedText("Cannot read C:/in/cat.png"),
    });
    expect(generateImage).not.toHaveBeenCalled();
  });
});

describe("runUpscaleTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listUpscaleModels.mockResolvedValue([upscaleModel()]);
    loadToolUpscaleModel.mockResolvedValue(null);
    upscaleImage.mockResolvedValue(undefined);
    cancelImage.mockResolvedValue(undefined);
    waitImpl = endWith(reported({ width: 2048, height: 2048 }));
  });

  it("says which model to download when no upscaling model is installed", async () => {
    listUpscaleModels.mockResolvedValue([upscaleModel({ downloaded: false })]);
    const result = await runUpscaleTool({ path: PICTURE }, SESSION, () => false);
    expect(result).toEqual({ status: "error", content: noModelText(UPSCALE_IMAGE_TOOL) });
    expect(upscaleImage).not.toHaveBeenCalled();
  });

  it("starts the upscale on the picture, then names the size the job reported", async () => {
    const result = await runUpscaleTool({ path: PICTURE }, SESSION, () => false);

    expect(upscaleImage).toHaveBeenCalledWith({
      jobId: expect.any(String),
      modelId: "org/esrgan",
      inputPath: PICTURE,
    });
    expect(result).toMatchObject({
      status: "ok",
      content: "Upscaled cat.png to 2048×2048, saved as C:/out/result.png.",
    });
    expect(result.displayAttachments).toEqual([
      expect.objectContaining({ kind: "image", path: "C:/out/result.png" }),
    ]);
  });

  it("leaves the size out of the result when the job reported none", async () => {
    waitImpl = endWith(reported({ width: undefined, height: undefined }));
    const result = await runUpscaleTool({ path: PICTURE }, SESSION, () => false);
    expect(result.content).toBe("Upscaled cat.png, saved as C:/out/result.png.");
  });

  it("says the upscale failed, with the reason the backend refused it", async () => {
    waitImpl = async () => ({ kind: "failed", message: "The picture is larger than 1024 px." });
    const result = await runUpscaleTool({ path: PICTURE }, SESSION, () => false);
    expect(result).toEqual({
      status: "error",
      content: upscaleFailedText("The picture is larger than 1024 px."),
    });
  });

  it("says the upscale was stopped when the job is cancelled", async () => {
    waitImpl = endWith(reported({ status: "cancelled" }));
    const result = await runUpscaleTool({ path: PICTURE }, SESSION, () => false);
    expect(result).toMatchObject({ status: "cancelled" });
  });
});
