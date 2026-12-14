import { describe, expect, it } from "vitest";
import type { DownloadItem, DownloadStatus } from "../stores/downloadStore";
import type { RuntimeInfo, RuntimeUpdateInfo } from "../types";
import {
  activeDownloadsOf,
  downloadFactOf,
  downloadPercentOf,
  downloadStageOf,
  runtimeUpdatesOf,
} from "./overviewWork";

function download(
  id: string,
  status: DownloadStatus,
  received = 0,
  total: number | null = 100,
): DownloadItem {
  return { id, label: id, received, total, speed: 0, status, startedAt: 0 };
}

function runtime(id: string, installedVersion: string | null): RuntimeInfo {
  return { id, displayName: `Runtime ${id}`, repo: "r", installedVersion, installedAt: null };
}

function update(id: string, latestVersion: string, updateAvailable: boolean): RuntimeUpdateInfo {
  return { id, installedVersion: null, latestVersion, updateAvailable, releaseUrl: "" };
}

describe("runtimeUpdatesOf", () => {
  it("lists installed runtimes with a newer release", () => {
    const rows = runtimeUpdatesOf(
      [runtime("llama", "b6900"), runtime("sd", null), runtime("sherpa", "1.0")],
      {
        llama: update("llama", "b6990", true),
        sd: update("sd", "2.0", true),
        sherpa: update("sherpa", "1.0", false),
      },
    );
    expect(rows).toEqual([
      { id: "llama", name: "Runtime llama", installed: "b6900", latest: "b6990" },
    ]);
  });

  it("is empty before the runtimes are read, and for runtimes never checked", () => {
    expect(runtimeUpdatesOf(null, {})).toEqual([]);
    expect(runtimeUpdatesOf([runtime("llama", "b1")], {})).toEqual([]);
  });
});

describe("activeDownloadsOf", () => {
  it("keeps queued, transferring and importing downloads only", () => {
    const items = activeDownloadsOf([
      download("a", "queued"),
      download("b", "downloading"),
      download("c", "importing"),
      download("d", "finished"),
      download("e", "error"),
    ]);
    expect(items.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("downloadPercentOf", () => {
  it("gives the whole percent of a transfer with a known size", () => {
    expect(downloadPercentOf(download("a", "downloading", 62, 100))).toBe(62);
  });

  it("is null when the size is unknown or the download is not transferring", () => {
    expect(downloadPercentOf(download("a", "downloading", 5, null))).toBeNull();
    expect(downloadPercentOf(download("a", "queued", 0, 100))).toBeNull();
  });
});

describe("downloadStageOf", () => {
  it("names the stage of a model download", () => {
    expect(downloadStageOf(download("a", "downloading"))).toBe("Downloading");
    expect(downloadStageOf(download("a", "importing"))).toBe("Importing");
    expect(downloadStageOf(download("a", "queued"))).toBe("Waiting to download");
  });

  it("calls a runtime install by its own words", () => {
    const install: DownloadItem = {
      ...download("runtime:llama", "downloading"),
      runtime: { runtimeId: "llama", displayName: "llama.cpp" },
    };
    expect(downloadStageOf(install)).toBe("Installing");
  });
});

describe("downloadFactOf", () => {
  it("shows the percent while transferring and nothing otherwise", () => {
    expect(downloadFactOf(download("a", "downloading", 25, 100))).toBe("25%");
    expect(downloadFactOf(download("a", "queued"))).toBeUndefined();
  });
});
