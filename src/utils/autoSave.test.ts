import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutoSaver } from "./autoSave";
import { createSerialQueue } from "./serialQueue";

const DELAY = 400;

/** A writer that records each value it is given, in order. */
function recordingWriter() {
  const written: number[] = [];
  const write = vi.fn(async (value: number) => {
    written.push(value);
  });
  return { written, write };
}

/** Lets every queued write and pending promise settle. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
}

describe("createAutoSaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes a scheduled value only after the delay", async () => {
    const { written, write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.schedule(5);
    await vi.advanceTimersByTimeAsync(DELAY - 1);
    expect(written).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(written).toEqual([5]);
  });

  it("writes only the latest of several scheduled values, once it settles", async () => {
    const { written, write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.schedule(1);
    await vi.advanceTimersByTimeAsync(DELAY - 100);
    saver.schedule(2);
    await vi.advanceTimersByTimeAsync(DELAY - 100);
    saver.schedule(3);
    await vi.advanceTimersByTimeAsync(DELAY);

    expect(written).toEqual([3]);
  });

  it("writes a committed value at once", async () => {
    const { written, write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.commit(7);
    await settle();

    expect(written).toEqual([7]);
  });

  it("writes the waiting value on flush and does not write it again later", async () => {
    const { written, write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.schedule(4);
    saver.flush();
    await vi.advanceTimersByTimeAsync(DELAY * 2);

    expect(written).toEqual([4]);
  });

  it("does nothing on flush when no value waits", async () => {
    const { write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.flush();
    await settle();

    expect(write).not.toHaveBeenCalled();
  });

  it("drops the waiting value on cancel", async () => {
    const { written, write } = recordingWriter();
    const saver = createAutoSaver({
      write,
      delayMs: DELAY,
      queue: createSerialQueue(),
      onError: vi.fn(),
    });

    saver.schedule(9);
    saver.cancel();
    await vi.advanceTimersByTimeAsync(DELAY * 2);

    expect(written).toEqual([]);
  });

  it("writes in call order through the shared queue, so a commit after a schedule lands last", async () => {
    const order: string[] = [];
    let release!: () => void;
    const queue = createSerialQueue();
    const slow = createAutoSaver({
      write: async () => {
        order.push("slow");
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      delayMs: DELAY,
      queue,
      onError: vi.fn(),
    });
    const fast = createAutoSaver({
      write: async () => {
        order.push("fast");
      },
      delayMs: DELAY,
      queue,
      onError: vi.fn(),
    });

    slow.commit(1);
    fast.commit(2);
    await settle();
    expect(order).toEqual(["slow"]);

    release();
    await settle();
    expect(order).toEqual(["slow", "fast"]);
  });

  it("reports a failed write to onError and keeps saving later values", async () => {
    const onError = vi.fn();
    const failure = new Error("disk full");
    const write = vi
      .fn<(value: number) => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const saver = createAutoSaver({ write, delayMs: DELAY, queue: createSerialQueue(), onError });

    saver.commit(1);
    await settle();
    expect(onError).toHaveBeenCalledWith(failure);

    saver.commit(2);
    await settle();
    expect(write).toHaveBeenLastCalledWith(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
