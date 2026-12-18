import { beforeEach, describe, expect, it, vi } from "vitest";
import { useModelStore } from "../stores/modelStore";
import { ServerWaitStoppedError, ToolBusyError } from "../utils/serverLease";
import * as geniex from "./geniex";
import { forceStopServerAndReset, startConfiguredServer, unloadModels } from "./modelLoad";
import { acquireExclusive, releaseExclusive, releaseShared } from "./serverLease";

vi.mock("./geniex", () => ({
  unloadAllModels: vi.fn(),
  forceStopServer: vi.fn(),
  startServer: vi.fn(),
  stopServer: vi.fn(),
  loadModel: vi.fn(),
  serverBaseUrl: vi.fn(() => "http://127.0.0.1:0"),
}));

vi.mock("./database", () => ({
  getServerSettings: vi.fn(async () => ({})),
  loadModelSettings: vi.fn(async () => ({})),
  loadNativeContext: vi.fn(async () => null),
}));

const STOPPED = { running: false, port: 0, models: [] };
const SETTINGS = {} as Parameters<typeof startConfiguredServer>[0];

/** A promise that settles after `ms`, so a test can check what is still waiting. */
function settledWithin(promise: Promise<unknown>, ms: number): Promise<boolean> {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

describe("the model-layer server guard", () => {
  beforeEach(() => {
    vi.mocked(geniex.unloadAllModels).mockReset();
    vi.mocked(geniex.forceStopServer).mockReset();
    vi.mocked(geniex.startServer).mockReset();
    vi.mocked(geniex.unloadAllModels).mockResolvedValue(STOPPED);
    vi.mocked(geniex.startServer).mockResolvedValue(STOPPED);
    useModelStore.getState().setServerStatus(STOPPED);
  });

  it("refuses a user's unload with ToolBusyError while a swap holds the server", async () => {
    expect(await acquireExclusive("image generation", () => false)).toBe(true);

    await expect(unloadModels()).rejects.toBeInstanceOf(ToolBusyError);
    expect(geniex.unloadAllModels).not.toHaveBeenCalled();

    releaseExclusive();
  });

  it("refuses a user's server stop and start while a swap holds the server", async () => {
    expect(await acquireExclusive("speech", () => false)).toBe(true);

    await expect(forceStopServerAndReset()).rejects.toBeInstanceOf(ToolBusyError);
    await expect(startConfiguredServer(SETTINGS)).rejects.toBeInstanceOf(ToolBusyError);
    expect(geniex.forceStopServer).not.toHaveBeenCalled();
    expect(geniex.startServer).not.toHaveBeenCalled();

    releaseExclusive();
  });

  it("lets the swap's own unload through while it holds the server", async () => {
    expect(await acquireExclusive("image generation", () => false)).toBe(true);

    await unloadModels({ duringToolSwap: true });
    expect(geniex.unloadAllModels).toHaveBeenCalledTimes(1);

    releaseExclusive();
  });

  it("makes an automated call wait for the swap, then run", async () => {
    expect(await acquireExclusive("speech", () => false)).toBe(true);

    const waiting = startConfiguredServer(SETTINGS, {
      waitFor: { sessionId: "conversation", isStopped: () => false },
    });
    expect(await settledWithin(waiting, 50)).toBe(false);
    expect(geniex.startServer).not.toHaveBeenCalled();

    releaseExclusive();
    await waiting;
    expect(geniex.startServer).toHaveBeenCalledTimes(1);
  });

  it("ends an automated wait with ServerWaitStoppedError when the user stops it", async () => {
    let stopped = false;
    expect(await acquireExclusive("speech", () => false)).toBe(true);

    const waiting = unloadModels({
      waitFor: { sessionId: "conversation", isStopped: () => stopped },
    });
    stopped = true;

    await expect(waiting).rejects.toBeInstanceOf(ServerWaitStoppedError);
    expect(geniex.unloadAllModels).not.toHaveBeenCalled();

    releaseExclusive();
  });

  it("runs a user's call when idle, and releases its shared hold afterwards", async () => {
    await unloadModels();
    expect(geniex.unloadAllModels).toHaveBeenCalledTimes(1);

    // The shared hold is released, so a swap can take the server at once.
    expect(await acquireExclusive("speech", () => false)).toBe(true);
    releaseExclusive();
    releaseShared();
  });
});
