import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProgressWriter } from "./progressWriter";

const INTERVAL_MS = 250;

describe("createProgressWriter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes the first value of a download at once", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 10);
    expect(write).toHaveBeenCalledExactlyOnceWith("a", 10);
  });

  it("holds the values inside the interval and writes the newest at its end", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 10);
    writer.push("a", 20);
    writer.push("a", 30);
    expect(write).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(INTERVAL_MS);
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith("a", 30);
  });

  it("throttles each download on its own", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 1);
    writer.push("b", 2);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("flush writes the waiting value now", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 10);
    writer.push("a", 100);
    writer.flush("a");
    expect(write).toHaveBeenLastCalledWith("a", 100);
    vi.advanceTimersByTime(INTERVAL_MS * 2);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("finish writes the final value at once and drops the waiting one", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 10);
    writer.push("a", 50);
    writer.finish("a", 100);
    expect(write).toHaveBeenLastCalledWith("a", 100);
    vi.advanceTimersByTime(INTERVAL_MS * 2);
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith("a", 100);
  });

  it("cancel drops the waiting value", () => {
    const write = vi.fn();
    const writer = createProgressWriter<number>(write, INTERVAL_MS);
    writer.push("a", 10);
    writer.push("a", 50);
    writer.cancel("a");
    vi.advanceTimersByTime(INTERVAL_MS * 2);
    expect(write).toHaveBeenCalledTimes(1);
  });
});
