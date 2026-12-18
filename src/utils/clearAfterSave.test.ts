import { describe, expect, it, vi } from "vitest";
import { clearAfterSave } from "./clearAfterSave";

function deferred(): { promise: Promise<void>; resolve: () => void; reject: () => void } {
  let resolve: () => void = () => undefined;
  let reject: () => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = () => rej(new Error("save failed"));
  });
  return { promise, resolve, reject };
}

describe("clearAfterSave", () => {
  it("clears at once when there is nothing to save", () => {
    const clear = vi.fn();
    clearAfterSave(null, clear);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("clears only after the save has finished", async () => {
    const save = deferred();
    const clear = vi.fn();
    clearAfterSave(save.promise, clear);
    await Promise.resolve();
    expect(clear).not.toHaveBeenCalled();
    save.resolve();
    await save.promise;
    await Promise.resolve();
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("still clears when the save fails", async () => {
    const save = deferred();
    const clear = vi.fn();
    clearAfterSave(save.promise, clear);
    save.reject();
    await save.promise.catch(() => undefined);
    await Promise.resolve();
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
