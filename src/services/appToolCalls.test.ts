import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatToolCall, ImageModel, OcrModel, SpeechModel } from "../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../utils/appTools";
import { noModelText } from "../utils/appToolText";
import { type AppToolRun, runAppTool } from "./appToolCalls";

const listImageModels = vi.fn();
const listSpeechModels = vi.fn();
const listOcrModels = vi.fn();
const listUpscaleModels = vi.fn();
vi.mock("./playground", () => ({
  PLAYGROUND_IMAGE_DONE_EVENT: "playground-image-done",
  PLAYGROUND_IMAGE_PROGRESS_EVENT: "playground-image-progress",
  PLAYGROUND_SPEECH_DONE_EVENT: "playground-speech-done",
  PLAYGROUND_SPEECH_PROGRESS_EVENT: "playground-speech-progress",
  PLAYGROUND_OCR_DONE_EVENT: "playground-ocr-done",
  listImageModels: () => listImageModels(),
  listSpeechModels: () => listSpeechModels(),
  listOcrModels: () => listOcrModels(),
  listUpscaleModels: () => listUpscaleModels(),
}));

vi.mock("./playgroundToolSettings", () => ({
  loadToolEditModel: () => Promise.resolve(null),
  loadToolUpscaleModel: () => Promise.resolve(null),
  loadToolImageModel: () => Promise.resolve(null),
  loadToolSpeechModel: () => Promise.resolve(null),
  loadToolSpeechVoice: () => Promise.resolve(null),
  loadToolTranscribeModel: () => Promise.resolve(null),
  loadToolOcrModel: () => Promise.resolve(null),
  loadToolServerPort: () => Promise.resolve(18182),
  loadToolSwapPolicy: () => Promise.resolve("whenShort"),
}));

const checkToolInputFile = vi.fn();
vi.mock("./tools", () => ({
  checkToolInputFile: (path: string) => checkToolInputFile(path),
}));

function call(name: string, args: Record<string, unknown>): ChatToolCall {
  return { id: `call-${name}`, name, arguments: JSON.stringify(args) };
}

const run: AppToolRun = {
  sessionId: "s1",
  approval: "auto",
  isStopped: () => false,
  messages: [],
};

function downloadedImage(): ImageModel {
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

function speech(kind: SpeechModel["kind"]): SpeechModel {
  return {
    id: `org/${kind}`,
    kind,
    name: kind,
    description: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    sizeBytes: 1,
    languages: [],
    downloaded: false,
    voices: [],
    needsReference: false,
    tested: true,
    assetName: "",
  };
}

function ocrModel(downloaded: boolean): OcrModel {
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
    downloaded,
    modes: [{ id: "text", label: "Text" }],
  };
}

describe("runAppTool when a Playground model is missing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listImageModels.mockResolvedValue([downloadedImage()]);
    listSpeechModels.mockResolvedValue([speech("tts"), speech("stt")]);
    listOcrModels.mockResolvedValue([ocrModel(false)]);
    listUpscaleModels.mockResolvedValue([]);
    checkToolInputFile.mockImplementation((path: string) => Promise.resolve(path));
  });

  it("says which model to download for edit_image and upscale_image", async () => {
    listImageModels.mockResolvedValue([downloadedImage()]);
    const edit = await runAppTool(
      call(EDIT_IMAGE_TOOL, { path: "C:/in/a.png", prompt: "a hat" }),
      run,
    );
    expect(edit.content).toBe(noModelText(EDIT_IMAGE_TOOL));

    const upscale = await runAppTool(call(UPSCALE_IMAGE_TOOL, { path: "C:/in/a.png" }), run);
    expect(upscale.content).toBe(noModelText(UPSCALE_IMAGE_TOOL));
  });

  it("says which model to download for generate_image, when none is downloaded", async () => {
    listImageModels.mockResolvedValue([]);
    const outcome = await runAppTool(call(GENERATE_IMAGE_TOOL, { prompt: "a cat" }), run);
    expect(outcome).toMatchObject({ status: "error", content: noModelText(GENERATE_IMAGE_TOOL) });
    expect(outcome.content).toContain("no text to image model is downloaded");
  });

  it("says which model to download for speak_text, transcribe_audio and read_text_from_image", async () => {
    const speak = await runAppTool(call(SPEAK_TEXT_TOOL, { text: "hi" }), run);
    expect(speak.content).toBe(noModelText(SPEAK_TEXT_TOOL));

    const transcribe = await runAppTool(call(TRANSCRIBE_AUDIO_TOOL, { path: "C:/in/a.wav" }), {
      ...run,
      messages: [],
    });
    expect(transcribe.content).toBe(noModelText(TRANSCRIBE_AUDIO_TOOL));

    const ocr = await runAppTool(call(READ_TEXT_IMAGE_TOOL, { path: "C:/in/a.png" }), run);
    expect(ocr.content).toBe(noModelText(READ_TEXT_IMAGE_TOOL));
  });

  it("names the runtime to install when the image models cannot be listed because it is missing", async () => {
    listImageModels.mockRejectedValue(new Error("stable-diffusion.cpp is not installed"));
    const outcome = await runAppTool(call(GENERATE_IMAGE_TOOL, { prompt: "a cat" }), run);
    expect(outcome.content).toBe(
      "The Generate image tool is on, but stable-diffusion.cpp is not installed. Tell the user to install it in Settings > Runtimes.",
    );
  });
});

describe("runAppTool with a picture for read_text_from_image", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a picture that is not PNG or JPG, without asking the backend", async () => {
    const outcome = await runAppTool(call(READ_TEXT_IMAGE_TOOL, { path: "C:/in/scan.bmp" }), run);
    expect(outcome).toMatchObject({
      status: "error",
      content: "Only PNG or JPG pictures can be read. C:/in/scan.bmp is not one.",
    });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("refuses a call with no path, as a result the model can read", async () => {
    const outcome = await runAppTool(call(READ_TEXT_IMAGE_TOOL, { mode: "text" }), run);
    expect(outcome).toMatchObject({
      status: "error",
      content: 'Invalid arguments for read_text_from_image: expected a "path" text.',
    });
  });
});

describe("runAppTool with a picture for edit_image and upscale_image", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a picture that is not PNG or JPG for an edit, without asking the backend", async () => {
    const outcome = await runAppTool(
      call(EDIT_IMAGE_TOOL, { path: "C:/in/scan.gif", prompt: "x" }),
      run,
    );
    expect(outcome).toMatchObject({
      status: "error",
      content: "Only PNG or JPG pictures can be used here. C:/in/scan.gif is not one.",
    });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("refuses an edit with no prompt, as a result the model can read", async () => {
    const outcome = await runAppTool(call(EDIT_IMAGE_TOOL, { path: "C:/in/a.png" }), run);
    expect(outcome).toMatchObject({
      status: "error",
      content: 'Invalid arguments for edit_image: expected a "path" text and a "prompt" text.',
    });
  });

  it("refuses an upscale with no path, as a result the model can read", async () => {
    const outcome = await runAppTool(call(UPSCALE_IMAGE_TOOL, {}), run);
    expect(outcome).toMatchObject({
      status: "error",
      content: 'Invalid arguments for upscale_image: expected a "path" text.',
    });
  });
});
