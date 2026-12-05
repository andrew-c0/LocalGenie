import { beforeEach, describe, expect, it, vi } from "vitest";
import { useModelStore } from "../stores/modelStore";
import { useToolJobStore } from "../stores/toolJobStore";
import { runToolJob, type ToolJobRequest } from "./toolModelSwap";

const unloadModels = vi.fn();
const activateModel = vi.fn();
vi.mock("./modelLoad", () => ({
  unloadModels: (options?: unknown) => unloadModels(options),
  activateModel: (name: string, params?: unknown, options?: unknown) =>
    activateModel(name, params, options),
}));

const acquireExclusive = vi.fn();
const releaseExclusive = vi.fn();
vi.mock("./serverLease", () => ({
  acquireExclusive: (label: string, isStopped: () => boolean, onWait: () => void) =>
    acquireExclusive(label, isStopped, onWait),
  releaseExclusive: () => releaseExclusive(),
}));

const getSystemMemory = vi.fn();
vi.mock("./system", () => ({
  getSystemMemory: () => getSystemMemory(),
}));

const GIB = 1024 ** 3;
const SMALL_MODEL = 1 * GIB;
const CHAT = "qwen3-chat";
const OOM = "OOM";
const OK = "ok";

/** Free memory far above what the job needs, so the chat model is kept unless the policy says otherwise. */
const PLENTY_OF_MEMORY = { totalBytes: 64 * GIB, availableBytes: 64 * GIB };

/** A job that gives each run's value from `values`, in order, and counts its runs. */
function jobWith(values: string[], overrides: Partial<ToolJobRequest<string>> = {}) {
  let runs = 0;
  const run = vi.fn(() => {
    const value = values[runs] ?? OK;
    runs += 1;
    return Promise.resolve(value);
  });
  const request: ToolJobRequest<string> = {
    sessionId: "chat-1",
    label: "image generation",
    modelBytes: SMALL_MODEL,
    policy: "whenShort",
    isStopped: () => false,
    ranOutOfMemory: (value) => value === OOM,
    run,
    ...overrides,
  };
  return { request, run };
}

describe("the swap manager's retry after a job runs out of memory", () => {
  beforeEach(() => {
    unloadModels.mockReset().mockResolvedValue(undefined);
    activateModel.mockReset().mockResolvedValue(undefined);
    acquireExclusive.mockReset().mockResolvedValue(true);
    releaseExclusive.mockReset();
    getSystemMemory.mockReset().mockResolvedValue(PLENTY_OF_MEMORY);
    useModelStore.setState({ activeModelId: CHAT });
    useToolJobStore.setState({ phases: {} });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("retries a job that ran out of memory with the chat model unloaded, then restores it", async () => {
    const onPhase = vi.fn();
    const { request, run } = jobWith([OOM, OK], { onPhase });

    const outcome = await runToolJob(request);

    expect(run).toHaveBeenCalledTimes(2);
    expect(onPhase).toHaveBeenCalledWith(expect.stringContaining("Not enough memory, unloading"));
    expect(unloadModels).toHaveBeenCalledTimes(1);
    expect(unloadModels).toHaveBeenCalledWith({ duringToolSwap: true });
    expect(activateModel).toHaveBeenCalledWith(CHAT, undefined, { duringToolSwap: true });
    expect(acquireExclusive).toHaveBeenCalledTimes(1);
    expect(releaseExclusive).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({
      kind: "ran",
      value: OK,
      chatModel: "unloaded",
      restoreError: null,
    });
  });

  it("does not retry a job that was already run with the chat model unloaded", async () => {
    const { request, run } = jobWith([OOM, OK], { policy: "always" });

    const outcome = await runToolJob(request);

    expect(run).toHaveBeenCalledTimes(1);
    expect(unloadModels).toHaveBeenCalledTimes(1);
    expect(activateModel).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({
      kind: "ran",
      value: OOM,
      chatModel: "unloaded",
      restoreError: null,
    });
  });

  it("does not retry a job that did not run out of memory", async () => {
    const { request, run } = jobWith([OK]);

    const outcome = await runToolJob(request);

    expect(run).toHaveBeenCalledTimes(1);
    expect(unloadModels).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "ran", value: OK, chatModel: "kept", restoreError: null });
  });

  it("does not retry a job that ran out of memory with no chat model to free", async () => {
    useModelStore.setState({ activeModelId: null });
    const { request, run } = jobWith([OOM, OK]);

    const outcome = await runToolJob(request);

    expect(run).toHaveBeenCalledTimes(1);
    expect(unloadModels).not.toHaveBeenCalled();
    expect(activateModel).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "ran", value: OOM, chatModel: "none", restoreError: null });
  });

  it("does not retry when the user stopped the conversation before the retry", async () => {
    let stopped = false;
    const { request, run } = jobWith([OOM, OK], { isStopped: () => stopped });
    run.mockImplementationOnce(() => {
      stopped = true;
      return Promise.resolve(OOM);
    });

    const outcome = await runToolJob(request);

    expect(run).toHaveBeenCalledTimes(1);
    expect(unloadModels).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "ran", value: OOM, chatModel: "kept", restoreError: null });
  });
});
