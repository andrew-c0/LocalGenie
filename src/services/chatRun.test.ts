import { beforeEach, describe, expect, it } from "vitest";
import { useModelStore } from "../stores/modelStore";
import { noteLoadedWindow } from "./chatRun";

describe("noteLoadedWindow", () => {
  beforeEach(() => {
    useModelStore.setState({ loadedCompute: "npu", loadedContext: 4096 });
  });

  it("records the compute target and the window a request loads with", () => {
    noteLoadedWindow({ compute: "gpu", nctx: 8192 });
    const state = useModelStore.getState();
    expect(state.loadedCompute).toBe("gpu");
    expect(state.loadedContext).toBe(8192);
  });

  it("leaves what is shown as it is when the request carries neither", () => {
    noteLoadedWindow({});
    const state = useModelStore.getState();
    expect(state.loadedCompute).toBe("npu");
    expect(state.loadedContext).toBe(4096);
  });

  it("ignores a compute value that is not a target", () => {
    noteLoadedWindow({ compute: "auto" });
    expect(useModelStore.getState().loadedCompute).toBe("npu");
  });
});
