import { describe, expect, it } from "vitest";
import type { BenchmarkRunSummary, RuntimeInfo } from "../types";
import type { ConversationEntry } from "./conversationEntries";
import {
  ACTIVITY_MAX,
  type ActivityItem,
  activityGroupsOf,
  benchmarkActivityOf,
  dayHeadingOf,
  downloadedModelActivityOf,
  downloadTimeOf,
  playgroundDownloadActivityOf,
  recentActivityOf,
  runtimeInstallActivityOf,
  scheduledRunActivityOf,
} from "./overviewActivity";

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();

function entry(
  id: string,
  status: ConversationEntry["status"],
  scheduleId: string | null,
  updatedAt: number,
): ConversationEntry {
  return {
    id,
    sessionId: id,
    title: `Task ${id}`,
    snippet: "",
    updatedAt,
    pinned: false,
    hasFiles: false,
    messageCount: 2,
    modelId: null,
    status,
    scheduleId,
    searchText: "",
  };
}

function run(
  id: string,
  status: BenchmarkRunSummary["status"],
  finishedAt: number | null,
  tokensPerSec: number | null,
): BenchmarkRunSummary {
  return {
    id,
    suiteId: "s1",
    suiteName: "Coding prompts",
    modelName: "unsloth/gemma-4-E4B-it-GGUF",
    modelKey: "gemma",
    compute: "gpu",
    mode: "conversation",
    warmupRuns: 0,
    repetitions: 1,
    status,
    error: null,
    startedAt: (finishedAt ?? NOW) - 1000,
    finishedAt,
    metrics: {
      stepsCompleted: 1,
      stepsFailed: 0,
      stepsSkipped: 0,
      meanTtftMs: null,
      meanTokensPerSec: tokensPerSec,
      meanTotalMs: null,
      keywordPassed: 0,
      keywordChecked: 0,
      peakModelMemoryBytes: null,
      meanCpu: null,
      meanGpu: null,
      meanNpu: null,
    },
    config: {
      configRecorded: false,
      precision: null,
      nctx: null,
      ngl: null,
      seed: null,
      temperature: null,
      topP: null,
      maxTokens: null,
      powerMode: null,
      windowsPowerPlan: null,
      onBattery: null,
      specType: null,
      specDraftModel: null,
      specNMax: null,
      specNMin: null,
      specPMin: null,
      geniexVersion: null,
      chipset: null,
      totalMemoryBytes: null,
    },
  };
}

describe("scheduledRunActivityOf", () => {
  it("keeps finished and failed scheduled runs only", () => {
    const items = scheduledRunActivityOf([
      entry("a", "done", "sched", NOW),
      entry("b", "failed", "sched", NOW),
      entry("c", "running", "sched", NOW),
      entry("d", "done", null, NOW),
      entry("e", "stopped", "sched", NOW),
    ]);
    expect(items.map((item) => [item.id, item.kind])).toEqual([
      ["run:a", "scheduled_done"],
      ["run:b", "scheduled_failed"],
    ]);
    expect(items[0]?.route).toBe("/dispatch/a");
  });
});

describe("downloadedModelActivityOf", () => {
  it("names each stored model as downloaded, with its precision", () => {
    const [item] = downloadedModelActivityOf([
      { name: "microsoft/Phi-4-mini-GGUF:Q4_K_M", precision: "Q4_K_M", created_at: NOW },
    ]);
    expect(item).toMatchObject({
      kind: "download",
      title: "Phi-4-mini-GGUF:Q4_K_M",
      detail: "Downloaded · Q4_K_M",
      at: NOW,
    });
    expect(item?.route).toBe("/models/local/microsoft%2FPhi-4-mini-GGUF%3AQ4_K_M");
  });

  it("says Downloaded alone when no precision is stored", () => {
    const [item] = downloadedModelActivityOf([{ name: "m", precision: null, created_at: NOW }]);
    expect(item?.detail).toBe("Downloaded");
  });
});

describe("benchmarkActivityOf", () => {
  it("keeps completed runs, with their mean speed and compute", () => {
    const [item] = benchmarkActivityOf([
      run("r1", "completed", NOW, 38.36),
      run("r2", "cancelled", NOW, 20),
      run("r3", "running", null, null),
    ]);
    expect(item).toMatchObject({
      id: "benchmark:r1",
      kind: "benchmark",
      title: "Coding prompts",
      detail: "Benchmark · gemma-4-E4B-it-GGUF · 38.4 tok/s · GPU",
      at: NOW,
    });
  });

  it("leaves the speed out when the run measured none", () => {
    const [item] = benchmarkActivityOf([run("r1", "completed", NOW, null)]);
    expect(item?.detail).toBe("Benchmark · gemma-4-E4B-it-GGUF · GPU");
  });
});

describe("recentActivityOf", () => {
  it("sorts newest first and keeps at most the limit", () => {
    const items: ActivityItem[] = Array.from({ length: ACTIVITY_MAX + 3 }, (_, i) => ({
      id: `i${i}`,
      kind: "download",
      title: "t",
      detail: "d",
      at: NOW - i * 1000,
      route: "/",
    }));
    const shown = recentActivityOf(items);
    expect(shown).toHaveLength(ACTIVITY_MAX);
    expect(shown[0]?.id).toBe("i0");
    expect(items[0]?.id).toBe("i0");
  });
});

describe("dayHeadingOf and activityGroupsOf", () => {
  it("names today and yesterday, and dates the rest", () => {
    expect(dayHeadingOf(NOW - 3_600_000, NOW)).toBe("Today");
    expect(dayHeadingOf(NOW - DAY, NOW)).toBe("Yesterday");
    expect(dayHeadingOf(NOW - 3 * DAY, NOW)).toBe(
      new Date(NOW - 3 * DAY).toLocaleDateString([], { month: "short", day: "numeric" }),
    );
  });

  it("groups items under their headings in the order the days first appear", () => {
    const items: ActivityItem[] = [
      { id: "a", kind: "download", title: "a", detail: "", at: NOW, route: "/" },
      { id: "b", kind: "download", title: "b", detail: "", at: NOW - 1000, route: "/" },
      { id: "c", kind: "download", title: "c", detail: "", at: NOW - DAY - 1000, route: "/" },
    ];
    const groups = activityGroupsOf(items, NOW);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday"]);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("runtimeInstallActivityOf", () => {
  function runtime(
    id: string,
    installedVersion: string | null,
    installedAt: number | null,
  ): RuntimeInfo {
    return { id, displayName: `Runtime ${id}`, repo: "org/repo", installedVersion, installedAt };
  }

  it("lists an installed runtime with its version and install time, opening the runtimes page", () => {
    const [item] = runtimeInstallActivityOf([runtime("sd-cpp", "1.4.0", NOW - DAY)]);
    expect(item).toEqual({
      id: "runtime:sd-cpp",
      kind: "runtime_install",
      title: "Runtime sd-cpp",
      detail: "Installed · 1.4.0",
      at: NOW - DAY,
      route: "/settings/runtimes",
    });
  });

  it("leaves out a runtime that is not installed", () => {
    expect(runtimeInstallActivityOf([runtime("sherpa", null, null)])).toEqual([]);
  });

  it("leaves out the GenieX CLI, which has no stored install time", () => {
    expect(runtimeInstallActivityOf([runtime("geniex", "0.9.2", null)])).toEqual([]);
  });

  it("sorts runtime installs with the other activity by time", () => {
    const items = recentActivityOf([
      ...runtimeInstallActivityOf([runtime("a", "1.0", NOW - 2 * DAY)]),
      ...downloadedModelActivityOf([{ name: "m", precision: null, created_at: NOW - DAY }]),
    ]);
    expect(items.map((item) => item.kind)).toEqual(["download", "runtime_install"]);
  });
});

describe("downloadTimeOf", () => {
  it("reads an ISO date and a number written as text", () => {
    expect(downloadTimeOf("2026-12-01T10:00:00Z")).toBe(Date.parse("2026-12-01T10:00:00Z"));
    expect(downloadTimeOf("1700000000000")).toBe(1_700_000_000_000);
  });

  it("gives no time for text it cannot read", () => {
    expect(downloadTimeOf("yesterday-ish")).toBeNull();
    expect(downloadTimeOf("")).toBeNull();
  });
});

describe("playgroundDownloadActivityOf", () => {
  const at = "2026-12-01T10:00:00Z";

  it("makes one download row per record, with its kind and the tool it opens", () => {
    const rows = playgroundDownloadActivityOf([
      { kind: "image", modelId: "sd-turbo", name: "SD Turbo", downloadedAt: at },
      { kind: "upscale", modelId: "esrgan", name: "Real ESRGAN", downloadedAt: at },
      { kind: "tts", modelId: "voice-a", name: "Voice A", downloadedAt: at },
    ]);
    expect(rows.map((row) => [row.kind, row.title, row.detail, row.route])).toEqual([
      ["download", "SD Turbo", "Downloaded · Image model", "/playground/text-to-image"],
      ["download", "Real ESRGAN", "Downloaded · Upscaling model", "/playground/image-upscaling"],
      ["download", "Voice A", "Downloaded · Text to speech model", "/playground/audio"],
    ]);
    expect(rows[0]?.at).toBe(Date.parse(at));
  });

  it("keeps a speech model of each task apart by its kind and id", () => {
    const rows = playgroundDownloadActivityOf([
      { kind: "stt", modelId: "m1", name: "Whisper", downloadedAt: at },
      { kind: "audio", modelId: "m1", name: "Whisper", downloadedAt: at },
    ]);
    expect(rows.map((row) => row.id)).toEqual(["playground:stt:m1", "playground:audio:m1"]);
  });

  it("leaves out a record whose time cannot be read, rather than guessing one", () => {
    expect(
      playgroundDownloadActivityOf([
        { kind: "image", modelId: "x", name: "X", downloadedAt: "soon" },
      ]),
    ).toEqual([]);
  });
});
