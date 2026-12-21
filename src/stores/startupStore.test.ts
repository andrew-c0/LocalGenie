import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStartupStore } from "./startupStore";

const resetStore = () => {
  useStartupStore.setState({ steps: useStartupStore.getInitialState().steps, tasks: {} });
};

describe("useStartupStore", () => {
  beforeEach(resetStore);

  it("marks a step done when its task succeeds", async () => {
    await useStartupStore.getState().runStep("models", async () => undefined);
    expect(useStartupStore.getState().steps.models).toEqual({ status: "done", error: null });
  });

  it("records a failed step with its error text and does not reject", async () => {
    await expect(
      useStartupStore.getState().runStep("setup", async () => {
        throw "read failed";
      }),
    ).resolves.toBeUndefined();
    expect(useStartupStore.getState().steps.setup).toEqual({
      status: "failed",
      error: "read failed",
    });
  });

  it("runs the failed step again with the same task on retry", async () => {
    const task = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("first read failed"))
      .mockResolvedValueOnce(undefined);

    await useStartupStore.getState().runStep("conversations", task);
    expect(useStartupStore.getState().steps.conversations.status).toBe("failed");

    await useStartupStore.getState().retryStep("conversations");
    expect(task).toHaveBeenCalledTimes(2);
    expect(useStartupStore.getState().steps.conversations).toEqual({
      status: "done",
      error: null,
    });
  });

  it("does nothing on retry when the step never ran", async () => {
    await useStartupStore.getState().retryStep("server");
    expect(useStartupStore.getState().steps.server.status).toBe("pending");
  });
});
