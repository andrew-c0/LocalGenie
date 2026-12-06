import { beforeEach, describe, expect, it } from "vitest";
import { useToolJobStore } from "./toolJobStore";

const CALL = { toolName: "generate_image", summary: "a fox", startedAt: 1000 };

function reset() {
  useToolJobStore.setState({ phases: {}, running: {} });
}

describe("the running call of a session", () => {
  beforeEach(reset);

  it("starts with an empty phase, for the call's name, summary and start time", () => {
    useToolJobStore.getState().startRunning("s1", CALL);
    expect(useToolJobStore.getState().running.s1).toEqual({
      ...CALL,
      phase: null,
    });
  });

  it("keeps each session's call apart", () => {
    const store = useToolJobStore.getState();
    store.startRunning("s1", CALL);
    store.startRunning("s2", { ...CALL, toolName: "speak_text" });
    store.clearRunning("s1");
    expect(useToolJobStore.getState().running.s1).toBeUndefined();
    expect(useToolJobStore.getState().running.s2?.toolName).toBe("speak_text");
  });

  it("takes the summary once the arguments are final", () => {
    const store = useToolJobStore.getState();
    store.startRunning("s1", CALL);
    store.setRunningSummary("s1", "Z-Image · 1024 × 1024 · 8 steps · a fox");
    expect(useToolJobStore.getState().running.s1).toMatchObject({
      summary: "Z-Image · 1024 × 1024 · 8 steps · a fox",
    });
  });

  it("gets the phase from setPhase, and loses it when the phase is cleared", () => {
    const store = useToolJobStore.getState();
    store.startRunning("s1", CALL);
    store.setPhase("s1", "Loading image model");
    expect(useToolJobStore.getState().running.s1?.phase).toBe("Loading image model");
    expect(useToolJobStore.getState().phases.s1).toBe("Loading image model");
    store.clearPhase("s1");
    expect(useToolJobStore.getState().running.s1?.phase).toBeNull();
    expect(useToolJobStore.getState().phases.s1).toBeUndefined();
  });

  it("ignores updates for a session that runs no call, and does not add one", () => {
    const store = useToolJobStore.getState();
    store.setRunningSummary("s9", "x");
    store.setPhase("s9", "Working");
    expect(useToolJobStore.getState().running).toEqual({});
    expect(useToolJobStore.getState().phases.s9).toBe("Working");
  });

  it("is removed by clearRunning, so nothing is left once the call has ended", () => {
    const store = useToolJobStore.getState();
    store.startRunning("s1", CALL);
    store.setPhase("s1", "Working");
    store.clearRunning("s1");
    expect(useToolJobStore.getState().running).toEqual({});
  });

  it("starts from nothing for a new call, with no phase from the last one", () => {
    const store = useToolJobStore.getState();
    store.startRunning("s1", CALL);
    store.setPhase("s1", "old phase");
    store.clearRunning("s1");
    store.startRunning("s1", { ...CALL, startedAt: 2000 });
    expect(useToolJobStore.getState().running.s1).toMatchObject({ startedAt: 2000, phase: null });
  });
});
