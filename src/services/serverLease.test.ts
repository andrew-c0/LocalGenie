import { describe, expect, it, vi } from "vitest";
import { useToolJobStore } from "../stores/toolJobStore";
import {
  acquireExclusive,
  acquireShared,
  isToolHoldingServer,
  releaseExclusive,
  releaseShared,
} from "./serverLease";

/** A promise that settles after `ms`, so a test can check what is still waiting. */
function settledWithin(promise: Promise<unknown>, ms: number): Promise<boolean> {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

describe("the server lease", () => {
  it("lets shared requests run together", async () => {
    expect(await acquireShared("a")).toBe(true);
    expect(await acquireShared("b")).toBe(true);
    releaseShared();
    releaseShared();
  });

  it("makes a swap wait for the shared requests, then holds the server exclusively", async () => {
    expect(await acquireShared("chat")).toBe(true);
    const onWait = vi.fn();
    const swap = acquireExclusive("image generation", () => false, onWait);

    expect(await settledWithin(swap, 50)).toBe(false);
    expect(onWait).toHaveBeenCalledTimes(1);

    releaseShared();
    expect(await swap).toBe(true);
    expect(isToolHoldingServer()).toBe(true);
    releaseExclusive();
    expect(isToolHoldingServer()).toBe(false);
  });

  it("makes a new shared request wait while a swap holds the server, and shows the wait on its conversation", async () => {
    expect(await acquireExclusive("speech", () => false)).toBe(true);

    const request = acquireShared("dispatch");
    expect(await settledWithin(request, 50)).toBe(false);
    expect(useToolJobStore.getState().phases.dispatch).toBe("Waiting for speech to finish");

    releaseExclusive();
    expect(await request).toBe(true);
    expect(useToolJobStore.getState().phases.dispatch).toBeUndefined();
    releaseShared();
  });

  it("ends a waiting swap when the user stops it, without taking the server", async () => {
    expect(await acquireShared("chat")).toBe(true);
    let stopped = false;
    const swap = acquireExclusive("speech", () => stopped);
    stopped = true;
    expect(await swap).toBe(false);
    expect(isToolHoldingServer()).toBe(false);
    releaseShared();

    // A later shared request is not held back by the stopped swap.
    expect(await acquireShared("next")).toBe(true);
    releaseShared();
  });

  it("ends a waiting shared request when the user stops it, without a request", async () => {
    expect(await acquireExclusive("speech", () => false)).toBe(true);
    let stopped = false;
    const request = acquireShared("chat", () => stopped);
    stopped = true;
    expect(await request).toBe(false);
    releaseExclusive();
  });
});
