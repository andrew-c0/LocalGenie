import { describe, expect, it } from "vitest";
import { engineOrderOf, groupEngines, orderedEngineIds, runtimeRoleOf } from "./runtimeRoles";

describe("runtimeRoleOf", () => {
  it("names the chat engine by its runtime id and marks it required", () => {
    expect(runtimeRoleOf("geniex")).toEqual({
      role: "Chat engine",
      runs: expect.stringContaining("Chat models"),
      required: true,
    });
  });

  it("names the image and speech engines as optional", () => {
    expect(runtimeRoleOf("sd-cpp")?.role).toBe("Image engine");
    expect(runtimeRoleOf("sd-cpp")?.required).toBe(false);
    expect(runtimeRoleOf("sherpa-onnx")?.role).toBe("Speech engine");
    expect(runtimeRoleOf("sherpa-onnx")?.required).toBe(false);
  });

  it("returns null for a runtime the setup does not know", () => {
    expect(runtimeRoleOf("some-other-runtime")).toBeNull();
  });
});

describe("engineOrderOf", () => {
  it("puts the chat engine first, then the image and speech engines", () => {
    expect(engineOrderOf("geniex")).toBeLessThan(engineOrderOf("sd-cpp"));
    expect(engineOrderOf("sd-cpp")).toBeLessThan(engineOrderOf("sherpa-onnx"));
  });

  it("sorts unknown runtimes after the known engines", () => {
    expect(engineOrderOf("unknown")).toBeGreaterThan(engineOrderOf("sherpa-onnx"));
  });
});

describe("orderedEngineIds", () => {
  it("orders the list as the setup shows the engines, unknown runtimes last", () => {
    expect(orderedEngineIds(["sherpa-onnx", "other", "sd-cpp", "geniex"])).toEqual([
      "geniex",
      "sd-cpp",
      "sherpa-onnx",
      "other",
    ]);
  });
});

describe("groupEngines", () => {
  it("puts the chat engine alone under required, and the others under optional, in the setup's order", () => {
    const engines = [
      { id: "sherpa-onnx", displayName: "Speech" },
      { id: "sd-cpp", displayName: "Image" },
      { id: "geniex", displayName: "GenieX CLI" },
    ];
    const { required, optional } = groupEngines(engines);
    expect(required.map((e) => e.id)).toEqual(["geniex"]);
    expect(optional.map((e) => e.id)).toEqual(["sd-cpp", "sherpa-onnx"]);
  });

  it("puts an unknown runtime under optional, after the known ones", () => {
    const { optional } = groupEngines([{ id: "other" }, { id: "sd-cpp" }]);
    expect(optional.map((e) => e.id)).toEqual(["sd-cpp", "other"]);
  });
});
