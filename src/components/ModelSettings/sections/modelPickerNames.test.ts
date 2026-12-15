import { describe, expect, it } from "vitest";
import { modelPickerNames } from "./modelPickerNames";

describe("modelPickerNames", () => {
  const downloaded = ["org/a", "org/b"];

  it("lists the downloaded models as they are when the shown model is one of them", () => {
    expect(modelPickerNames(downloaded, "org/b")).toBe(downloaded);
  });

  it("keeps a shown model that is not downloaded at the top of the list", () => {
    expect(modelPickerNames(downloaded, "org/gone")).toEqual(["org/gone", "org/a", "org/b"]);
  });

  it("lists the downloaded models when no model is shown", () => {
    expect(modelPickerNames(downloaded, "")).toBe(downloaded);
  });
});
