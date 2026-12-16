import { beforeEach, describe, expect, it, vi } from "vitest";
import { useModelStore } from "../stores/modelStore";
import { useOcrStore } from "../stores/ocrStore";
import type { OcrModel, OcrRequest, PlaygroundOcrDone } from "../types";
import { OCR_TOOL_MODES, READ_TEXT_IMAGE_TOOL } from "../utils/appTools";
import { noModelText, ocrFailedText } from "../utils/appToolText";
import { DEFAULT_OCR_COMPUTE } from "../utils/ocr";
import type { JobWaitEnd } from "./playgroundJobWait";

const listOcrModels = vi.fn();
const runOcr = vi.fn();
const cancelOcr = vi.fn();
vi.mock("./playground", () => ({
  PLAYGROUND_OCR_DONE_EVENT: "playground-ocr-done",
  listOcrModels: () => listOcrModels(),
  runOcr: (request: OcrRequest) => runOcr(request),
  cancelOcr: (jobId: string) => cancelOcr(jobId),
}));

const loadToolOcrModel = vi.fn();
const loadToolServerPort = vi.fn();
vi.mock("./playgroundToolSettings", () => ({
  loadToolOcrModel: () => loadToolOcrModel(),
  loadToolServerPort: () => loadToolServerPort(),
  loadToolSwapPolicy: () => Promise.resolve("whenShort"),
}));

const startToolServer = vi.fn();
const stopToolServer = vi.fn();
vi.mock("./toolServer", () => ({
  startToolServer: (port: number) => startToolServer(port),
  stopToolServer: () => stopToolServer(),
}));

/** What the job wait returns: set by each test. It is given the job's spec, so a test can start the job. */
type WaitImpl = (spec: { start: () => Promise<void> }) => Promise<JobWaitEnd<PlaygroundOcrDone>>;
let waitImpl: WaitImpl = () => Promise.reject(new Error("no wait set"));
const runPlaygroundJob = vi.fn();
vi.mock("./playgroundJobWait", () => ({
  runPlaygroundJob: (spec: { start: () => Promise<void> }) => {
    runPlaygroundJob(spec);
    return waitImpl(spec);
  },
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

import { runOcrTool } from "./ocrToolJobs";

const SESSION = "s1";
const PICTURE = "C:/in/receipt.png";
const MAIN_PORT = 18181;
const OCR_PORT = 18182;

function ocrModel(overrides: Partial<OcrModel> = {}): OcrModel {
  return {
    repo: "",
    tested: true,
    id: "org/ocr",
    name: "Small OCR",
    description: "",
    bestFor: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    sizeBytes: 1000,
    downloaded: true,
    modes: [
      { id: "text", label: "Text" },
      { id: "table", label: "Table" },
    ],
    ...overrides,
  };
}

function reported(payload: Partial<PlaygroundOcrDone>): JobWaitEnd<PlaygroundOcrDone> {
  return {
    kind: "reported",
    payload: { jobId: "x", status: "done", text: "Total 4.20", seconds: 1, ...payload },
    cancelledBy: null,
  };
}

/** The wait starts the job, then ends with `end`. */
function endWith(end: JobWaitEnd<PlaygroundOcrDone>): WaitImpl {
  return async (spec) => {
    await spec.start();
    return end;
  };
}

describe("runOcrTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listOcrModels.mockResolvedValue([ocrModel()]);
    loadToolOcrModel.mockResolvedValue(null);
    loadToolServerPort.mockResolvedValue(OCR_PORT);
    runOcr.mockResolvedValue(undefined);
    startToolServer.mockResolvedValue(undefined);
    stopToolServer.mockResolvedValue(undefined);
    cancelOcr.mockResolvedValue(undefined);
    waitImpl = endWith(reported({}));
    useModelStore.setState({ serverPort: MAIN_PORT });
    useOcrStore.setState({ settings: DEFAULT_OCR_COMPUTE });
  });

  it("starts the tool server on its port, runs the job there, then stops the server", async () => {
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);

    expect(startToolServer).toHaveBeenCalledWith(OCR_PORT);
    expect(runOcr).toHaveBeenCalledWith(expect.objectContaining({ port: OCR_PORT }));
    expect(startToolServer.mock.invocationCallOrder[0]).toBeLessThan(
      runOcr.mock.invocationCallOrder[0],
    );
    expect(stopToolServer).toHaveBeenCalledTimes(1);
    expect(stopToolServer.mock.invocationCallOrder[0]).toBeGreaterThan(
      runOcr.mock.invocationCallOrder[0],
    );
    expect(result.status).toBe("ok");
    expect(result.content).toBe("Text in receipt.png:\nTotal 4.20");
  });

  it("waits for the job with no progress event, a ten minute limit and the stop check", async () => {
    await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(runPlaygroundJob).toHaveBeenCalledWith(
      expect.objectContaining({
        progressEvent: null,
        doneEvent: "playground-ocr-done",
        timeLimitMs: 10 * 60 * 1000,
      }),
    );
  });

  it("stops the tool server even when the job fails", async () => {
    waitImpl = endWith(reported({ status: "error", error: "the model crashed" }));
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);

    expect(stopToolServer).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "error",
      content: ocrFailedText("the model crashed"),
    });
  });

  it("does not stop a server that never started, and runs no job when the start is refused", async () => {
    startToolServer.mockRejectedValue(new Error("Port 18182 is already in use"));
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);

    expect(runOcr).not.toHaveBeenCalled();
    expect(stopToolServer).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "error",
      content: ocrFailedText("Port 18182 is already in use"),
    });
  });

  it("refuses the main server's port before it starts anything", async () => {
    loadToolServerPort.mockResolvedValue(MAIN_PORT);
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);

    expect(startToolServer).not.toHaveBeenCalled();
    expect(result.status).toBe("error");
    expect(result.content).toContain("The OCR server port must differ from the server port.");
  });

  it("says no OCR model is downloaded, and starts nothing", async () => {
    listOcrModels.mockResolvedValue([ocrModel({ downloaded: false })]);
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);

    expect(result).toEqual({ status: "error", content: noModelText(READ_TEXT_IMAGE_TOOL) });
    expect(startToolServer).not.toHaveBeenCalled();
  });

  it("uses the saved OCR model when it is installed", async () => {
    listOcrModels.mockResolvedValue([
      ocrModel({ id: "org/first" }),
      ocrModel({ id: "org/saved", name: "Saved OCR" }),
    ]);
    loadToolOcrModel.mockResolvedValue("org/saved");
    await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(runOcr).toHaveBeenCalledWith(expect.objectContaining({ modelId: "org/saved" }));
  });

  it("reads the mode the model asked for, or the model's first mode when it did not", async () => {
    expect(OCR_TOOL_MODES).toContain("table");
    await runOcrTool({ path: PICTURE, mode: "table" }, SESSION, () => false, undefined);
    expect(runOcr).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "table" }));

    await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(runOcr).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "text" }));
  });

  it("uses the compute choices the OCR tab holds", async () => {
    useOcrStore.setState({ settings: { compute: "gpu", visionCompute: "cpu" } });
    await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(runOcr).toHaveBeenCalledWith(
      expect.objectContaining({ compute: "gpu", visionCompute: "cpu" }),
    );
  });

  it("says no text was found when the job reads an empty picture", async () => {
    waitImpl = endWith(reported({ text: "  " }));
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(result.status).toBe("ok");
    expect(result.content).toBe("No text was found in receipt.png.");
  });

  it("cuts a long text to the result budget and says so", async () => {
    waitImpl = endWith(reported({ text: "a".repeat(500) }));
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, 100);
    expect(result.truncated).toBe(true);
    expect(result.content.length).toBeLessThan(200);
  });

  it("shows the picture on the tool row as an image", async () => {
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(result.displayAttachments?.[0]).toMatchObject({ kind: "image", path: PICTURE });
  });

  it("reports a stop as cancelled, and still stops the tool server", async () => {
    waitImpl = async () => ({ kind: "gaveUp", reason: "stopped" });
    const result = await runOcrTool({ path: PICTURE, mode: null }, SESSION, () => false, undefined);
    expect(result.status).toBe("cancelled");
    expect(stopToolServer).toHaveBeenCalledTimes(1);
  });
});
