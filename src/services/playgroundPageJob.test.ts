import { beforeEach, describe, expect, it, vi } from "vitest";
import { useModelStore } from "../stores/modelStore";
import { useToolJobStore } from "../stores/toolJobStore";
import type { JobEvent, JobWaitEnd } from "./playgroundJobWait";
import { type PageJob, runPlaygroundPageJob, stopPageJob } from "./playgroundPageJob";

const unloadModels = vi.fn();
const activateModel = vi.fn();
vi.mock("./modelLoad", () => ({
  unloadModels: (options?: unknown) => unloadModels(options),
  activateModel: (name: string, params?: unknown, options?: unknown) =>
    activateModel(name, params, options),
}));

vi.mock("./serverLease", () => ({
  acquireExclusive: () => Promise.resolve(true),
  releaseExclusive: () => undefined,
}));

const getSystemMemory = vi.fn();
vi.mock("./system", () => ({
  getSystemMemory: () => getSystemMemory(),
}));

const loadToolSwapPolicy = vi.fn();
vi.mock("./playgroundToolSettings", () => ({
  loadToolSwapPolicy: () => loadToolSwapPolicy(),
}));

/** What the job's wait returns. Set by each test; it gets the job's spec, so a test can start or stop the job. */
type WaitImpl = (spec: {
  start: () => Promise<void>;
  isStopped: () => boolean;
}) => Promise<JobWaitEnd<JobEvent>>;
let waitImpl: WaitImpl = () => Promise.reject(new Error("no wait set"));
vi.mock("./playgroundJobWait", () => ({
  runPlaygroundJob: (spec: { start: () => Promise<void>; isStopped: () => boolean }) =>
    waitImpl(spec),
}));

const toastError = vi.fn();
vi.mock("../utils/toast", () => ({
  toast: { error: (title: string, body?: unknown) => toastError(title, body) },
}));

const GIB = 1024 ** 3;
const CHAT = "qwen3-chat";
const JOB_ID = "img-1";
const SMALL_MODEL = 1 * GIB;
const PLENTY_OF_MEMORY = { totalBytes: 64 * GIB, availableBytes: 64 * GIB };
const LITTLE_MEMORY = { totalBytes: 8 * GIB, availableBytes: 0.5 * GIB };

function pageJob(overrides: Partial<PageJob> = {}): PageJob {
  return {
    jobId: JOB_ID,
    label: "image generation",
    modelName: "sd-model",
    modelBytes: SMALL_MODEL,
    doneEvent: "playground-image-done",
    start: vi.fn(() => Promise.resolve()),
    cancel: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

/** Records the order of the swap's calls and the job's start, in `calls`. */
let calls: string[];

describe("runPlaygroundPageJob", () => {
  beforeEach(() => {
    calls = [];
    unloadModels.mockReset().mockImplementation(() => {
      calls.push("unload");
      return Promise.resolve();
    });
    activateModel.mockReset().mockImplementation(() => {
      calls.push("reload");
      return Promise.resolve();
    });
    getSystemMemory.mockReset().mockResolvedValue(PLENTY_OF_MEMORY);
    loadToolSwapPolicy.mockReset().mockResolvedValue("always");
    toastError.mockReset();
    waitImpl = async (spec) => {
      await spec.start();
      return { kind: "reported", payload: { jobId: JOB_ID }, cancelledBy: null };
    };
    useModelStore.setState({ activeModelId: CHAT });
    useToolJobStore.setState({ phases: {} });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("unloads the chat model before the job and reloads it after, in that order", async () => {
    const job = pageJob({
      start: vi.fn(() => {
        calls.push("start");
        return Promise.resolve();
      }),
    });

    const end = await runPlaygroundPageJob(job);

    expect(calls).toEqual(["unload", "start", "reload"]);
    expect(unloadModels).toHaveBeenCalledWith({ duringToolSwap: true });
    expect(activateModel).toHaveBeenCalledWith(CHAT, undefined, { duringToolSwap: true });
    expect(end).toEqual({ kind: "reported" });
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps the chat model loaded when the policy does not need the memory", async () => {
    loadToolSwapPolicy.mockResolvedValue("whenShort");
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(unloadModels).not.toHaveBeenCalled();
    expect(activateModel).not.toHaveBeenCalled();
    expect(job.start).toHaveBeenCalledTimes(1);
    expect(end).toEqual({ kind: "reported" });
  });

  it("neither unloads nor reloads when no chat model is loaded", async () => {
    useModelStore.setState({ activeModelId: null });
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(unloadModels).not.toHaveBeenCalled();
    expect(activateModel).not.toHaveBeenCalled();
    expect(job.start).toHaveBeenCalledTimes(1);
    expect(end).toEqual({ kind: "reported" });
  });

  it("refuses a job that needs memory when no chat model can be freed", async () => {
    useModelStore.setState({ activeModelId: null });
    getSystemMemory.mockResolvedValue(LITTLE_MEMORY);
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(job.start).not.toHaveBeenCalled();
    expect(end.kind).toBe("failed");
    expect(end.kind === "failed" && end.message).toContain(
      "Not enough free memory to run sd-model",
    );
  });

  it("shows a toast when the chat model cannot be reloaded, and still reports the job", async () => {
    activateModel.mockRejectedValue(new Error("port in use"));
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(end).toEqual({ kind: "reported" });
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(
      "Chat model not reloaded",
      expect.stringContaining("port in use"),
    );
    expect(toastError).toHaveBeenCalledWith(
      "Chat model not reloaded",
      expect.stringContaining("model selector in the header"),
    );
  });

  it("stopped before it started: the job never starts, and the chat model is still reloaded", async () => {
    unloadModels.mockImplementation(() => {
      calls.push("unload");
      stopPageJob(JOB_ID);
      return Promise.resolve();
    });
    waitImpl = (spec) => {
      calls.push("wait");
      return Promise.resolve(
        spec.isStopped()
          ? { kind: "gaveUp", reason: "stopped" }
          : { kind: "reported", payload: { jobId: JOB_ID }, cancelledBy: null },
      );
    };
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(job.start).not.toHaveBeenCalled();
    expect(calls).toEqual(["unload", "wait", "reload"]);
    expect(end).toEqual({ kind: "stopped" });
  });

  it("stopped after it started: the chat model is still reloaded", async () => {
    waitImpl = async (spec) => {
      await spec.start();
      stopPageJob(JOB_ID);
      return { kind: "gaveUp", reason: "stopped" };
    };
    const job = pageJob({
      start: vi.fn(() => {
        calls.push("start");
        return Promise.resolve();
      }),
    });

    const end = await runPlaygroundPageJob(job);

    expect(calls).toEqual(["unload", "start", "reload"]);
    expect(end).toEqual({ kind: "stopped" });
  });

  it("a start that is refused is the job's failure, with its reason", async () => {
    waitImpl = () => Promise.resolve({ kind: "failed", message: "sd-cli is not installed" });
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(end).toEqual({ kind: "failed", message: "sd-cli is not installed" });
    expect(activateModel).toHaveBeenCalledTimes(1);
  });

  it("a policy that cannot be read is the job's failure, and nothing is unloaded", async () => {
    loadToolSwapPolicy.mockRejectedValue(new Error("database locked"));
    const job = pageJob();

    const end = await runPlaygroundPageJob(job);

    expect(end).toEqual({ kind: "failed", message: "database locked" });
    expect(unloadModels).not.toHaveBeenCalled();
    expect(job.start).not.toHaveBeenCalled();
  });
});
