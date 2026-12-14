import { describe, expect, it } from "vitest";
import { versionDetails } from "./runtimeVersionDetails";

describe("versionDetails", () => {
  it("shows a dots placeholder only while the versions are read", () => {
    expect(versionDetails({ status: "loading" })).toEqual([
      { label: "llama.cpp", value: "…" },
      { label: "QAIRT", value: "…" },
    ]);
  });

  it("shows the reported versions once read", () => {
    expect(
      versionDetails({ status: "done", versions: { llamaCpp: "b5000", qairt: "2.31" } }),
    ).toEqual([
      { label: "llama.cpp", value: "b5000" },
      { label: "QAIRT", value: "2.31" },
    ]);
  });

  it("says not reported when the backend returns null after a successful read", () => {
    expect(versionDetails({ status: "done", versions: { llamaCpp: null, qairt: "2.31" } })).toEqual(
      [
        { label: "llama.cpp", value: "Not reported" },
        { label: "QAIRT", value: "2.31" },
      ],
    );
  });

  it("says could not read when the read failed", () => {
    expect(versionDetails({ status: "failed" })).toEqual([
      { label: "llama.cpp", value: "Could not read" },
      { label: "QAIRT", value: "Could not read" },
    ]);
  });
});
