import { describe, expect, it } from "vitest";
import { NOT_INSTALLED, runtimeSources } from "./aboutInfo";

describe("runtimeSources", () => {
  it("is empty before the list is read", () => {
    expect(runtimeSources(null)).toEqual([]);
  });

  it("gives the installed version, or Not installed, and the source page of each runtime", () => {
    expect(
      runtimeSources([
        {
          id: "geniex",
          displayName: "GenieX CLI",
          repo: "qualcomm/GenieX",
          installedVersion: "0.9.3",
          installedAt: null,
        },
        {
          id: "sd-cpp",
          displayName: "stable-diffusion.cpp",
          repo: "andrew-c0/stable-diffusion.cpp",
          installedVersion: null,
          installedAt: null,
        },
      ]),
    ).toEqual([
      {
        id: "geniex",
        name: "GenieX CLI",
        version: "0.9.3",
        url: "https://github.com/qualcomm/GenieX",
      },
      {
        id: "sd-cpp",
        name: "stable-diffusion.cpp",
        version: NOT_INSTALLED,
        url: "https://github.com/andrew-c0/stable-diffusion.cpp",
      },
    ]);
  });
});
