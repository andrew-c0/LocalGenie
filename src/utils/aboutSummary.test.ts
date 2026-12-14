import { describe, expect, it } from "vitest";
import type { AppInfo, RuntimeInfo } from "../types";
import {
  appInfoRows,
  dataTileSub,
  installedRuntimesTile,
  processorTile,
  rowsToText,
  runtimeCopyRows,
} from "./aboutSummary";
import type { StorageView } from "./storageUsage";

const INFO: AppInfo = {
  versions: { name: "LocalGenie", version: "0.1.0", tauriVersion: "2.5.0" },
  platform: { os: "Windows", osVersion: "Windows 11 Pro", arch: "aarch64", totalMemoryBytes: 1 },
};

function runtime(id: string, installedVersion: string | null): RuntimeInfo {
  return { id, displayName: id, repo: `org/${id}`, installedVersion, installedAt: null };
}

describe("appInfoRows", () => {
  it("lists the name, versions, system, architecture and build", () => {
    expect(appInfoRows(INFO, "production")).toEqual([
      { label: "Name", value: "LocalGenie" },
      { label: "Version", value: "0.1.0" },
      { label: "Tauri version", value: "2.5.0" },
      { label: "Operating system", value: "Windows 11 Pro" },
      { label: "Architecture", value: "aarch64" },
      { label: "Build", value: "production build" },
    ]);
  });

  it("falls back to the OS name when the OS version is empty", () => {
    const info: AppInfo = { ...INFO, platform: { ...INFO.platform, osVersion: "" } };
    expect(appInfoRows(info, "development")[3].value).toBe("Windows");
  });
});

describe("runtimeCopyRows and rowsToText", () => {
  it("writes each runtime as a line with its version and source page", () => {
    const rows = runtimeCopyRows([
      { id: "geniex", name: "GenieX CLI", version: "0.9.3", url: "https://github.com/q/GenieX" },
    ]);
    expect(rowsToText(rows)).toBe("GenieX CLI: 0.9.3 (https://github.com/q/GenieX)");
  });

  it("joins the lines with new lines, and gives an empty text for no rows", () => {
    expect(
      rowsToText([
        { label: "A", value: "1" },
        { label: "B", value: "2" },
      ]),
    ).toBe("A: 1\nB: 2");
    expect(rowsToText([])).toBe("");
  });
});

describe("installedRuntimesTile", () => {
  it("counts the installed runtimes out of all of them", () => {
    expect(
      installedRuntimesTile([runtime("a", "1.0"), runtime("b", null), runtime("c", "2.0")]),
    ).toEqual({
      value: "2",
      sub: "of 3 in total",
    });
  });

  it("shows 0 when nothing is installed, and 0 of 0 for an empty list", () => {
    expect(installedRuntimesTile([runtime("a", null)]).value).toBe("0");
    expect(installedRuntimesTile([])).toEqual({ value: "0", sub: "of 0 in total" });
  });
});

describe("processorTile", () => {
  it("shows the chip and the architecture when GenieX reports the chip", () => {
    expect(processorTile({ chipset: "X1E78100", arch: "aarch64", cliInstalled: true })).toEqual({
      value: "X1E78100",
      sub: "Architecture aarch64",
    });
  });

  it("shows the architecture while the chip is being read", () => {
    expect(processorTile({ chipset: null, arch: "aarch64", cliInstalled: null })).toEqual({
      value: "aarch64",
      sub: "Reading the chipset",
    });
  });

  it("says GenieX did not report the chip when the CLI is installed", () => {
    expect(processorTile({ chipset: null, arch: "x86_64", cliInstalled: true }).sub).toBe(
      "Not reported by GenieX",
    );
  });

  it("says to install the CLI when it is missing", () => {
    expect(processorTile({ chipset: null, arch: "x86_64", cliInstalled: false }).sub).toBe(
      "Install the GenieX CLI to read it",
    );
  });

  it("treats an empty chip name as not reported", () => {
    expect(processorTile({ chipset: "", arch: "x86_64", cliInstalled: true }).value).toBe("x86_64");
  });
});

describe("dataTileSub", () => {
  function view(count: number): StorageView {
    const rows = Array.from({ length: count }, (_, index) => ({
      id: `r${index}`,
      label: "",
      description: "",
      path: "",
      bytes: 0,
      size: "0 B",
    }));
    return {
      groups: count > 0 ? [{ policy: "always", rows }] : [],
      totalBytes: 0,
      total: "0 B",
    };
  }

  it("counts the locations in singular and plural", () => {
    expect(dataTileSub(view(1))).toBe("1 location");
    expect(dataTileSub(view(3))).toBe("3 locations");
    expect(dataTileSub(view(0))).toBe("0 locations");
  });
});
