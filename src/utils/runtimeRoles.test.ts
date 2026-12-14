import { describe, expect, it } from "vitest";
import { engineOrderOf, orderedEngineIds, runtimeRoleOf, sortEngines } from "./runtimeRoles";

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

describe("sortEngines", () => {
  it("lists the chat engine first, then the image and speech engines, keeping the objects", () => {
    const engines = [
      { id: "sherpa-onnx", displayName: "Speech" },
      { id: "sd-cpp", displayName: "Image" },
      { id: "geniex", displayName: "GenieX CLI" },
    ];
    const sorted = sortEngines(engines);
    expect(sorted.map((e) => e.id)).toEqual(["geniex", "sd-cpp", "sherpa-onnx"]);
    expect(sorted[0]).toBe(engines[2]);
  });

  it("puts an unknown runtime after the known ones", () => {
    expect(sortEngines([{ id: "other" }, { id: "sd-cpp" }]).map((e) => e.id)).toEqual([
      "sd-cpp",
      "other",
    ]);
  });

  it("does not reorder the list it is given", () => {
    const engines = [{ id: "sd-cpp" }, { id: "geniex" }];
    sortEngines(engines);
    expect(engines.map((e) => e.id)).toEqual(["sd-cpp", "geniex"]);
  });
});
