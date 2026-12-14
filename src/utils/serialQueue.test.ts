import { describe, expect, it } from "vitest";
import { createSerialQueue } from "./serialQueue";

/** A promise the test resolves by hand, to hold a task open. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createSerialQueue", () => {
  it("runs a task only after the one before it has finished", async () => {
    const enqueue = createSerialQueue();
    const order: string[] = [];
    const first = deferred();

    const a = enqueue(async () => {
      order.push("a start");
      await first.promise;
      order.push("a end");
    });
    const b = enqueue(async () => {
      order.push("b start");
    });

    await Promise.resolve();
    expect(order).toEqual(["a start"]);
    first.resolve();
    await Promise.all([a, b]);
    expect(order).toEqual(["a start", "a end", "b start"]);
  });

  it("returns each task's own result", async () => {
    const enqueue = createSerialQueue();
    const value = await enqueue(async () => 42);
    expect(value).toBe(42);
  });

  it("rejects only the failed task, and still runs the tasks after it", async () => {
    const enqueue = createSerialQueue();
    const failed = enqueue(async () => {
      throw new Error("disk full");
    });
    const next = enqueue(async () => "saved");

    await expect(failed).rejects.toThrow("disk full");
    await expect(next).resolves.toBe("saved");
  });

  it("keeps separate queues independent of each other", async () => {
    const slow = createSerialQueue();
    const fast = createSerialQueue();
    const hold = deferred();
    void slow(() => hold.promise);
    await expect(fast(async () => "done")).resolves.toBe("done");
    hold.resolve();
  });
});
