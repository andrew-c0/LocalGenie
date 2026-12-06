import { beforeEach, describe, expect, it } from "vitest";
import { useToolJobStore } from "../stores/toolJobStore";
import type { ChatToolCall } from "../types";
import { withRunningCall } from "./runningCall";

const CALL: ChatToolCall = {
  id: "call-1",
  name: "speak_text",
  arguments: JSON.stringify({ text: "Good morning" }),
};

beforeEach(() => {
  useToolJobStore.setState({ phases: {}, running: {} });
});

describe("withRunningCall", () => {
  it("shows the call as running while it works, with its name and the start of its text", async () => {
    let seen: unknown;
    await withRunningCall("s1", CALL, async () => {
      seen = useToolJobStore.getState().running.s1;
      return "done";
    });
    expect(seen).toMatchObject({ toolName: "speak_text", summary: "Good morning", phase: null });
  });

  it("returns what the call returns, and clears the running call after it", async () => {
    const result = await withRunningCall("s1", CALL, async () => "ok");
    expect(result).toBe("ok");
    expect(useToolJobStore.getState().running.s1).toBeUndefined();
  });

  it("clears the running call when the call fails, so no row is left behind", async () => {
    await expect(
      withRunningCall("s1", CALL, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(useToolJobStore.getState().running.s1).toBeUndefined();
  });

  it("clears the running call when the user stops it (the call resolves, having been stopped)", async () => {
    await withRunningCall("s1", CALL, async () => "stopped");
    expect(useToolJobStore.getState().running).toEqual({});
  });
});
