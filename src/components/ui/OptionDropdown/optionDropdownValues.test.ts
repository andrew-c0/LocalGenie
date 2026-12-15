import { describe, expect, it } from "vitest";
import { selectedOptionValues } from "./optionDropdownValues";

describe("selectedOptionValues", () => {
  it("selects nothing when the value is null", () => {
    expect(selectedOptionValues(null)).toEqual([]);
  });

  it("selects the empty-string option, which is a real choice", () => {
    expect(selectedOptionValues("")).toEqual([""]);
  });

  it("selects the value as given", () => {
    expect(selectedOptionValues("burst")).toEqual(["burst"]);
  });
});
