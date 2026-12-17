import type {
  BenchmarkRunSummary,
  PlaygroundDownloadKind,
  PlaygroundDownloadRecord,
  RuntimeInfo,
} from "../types";
import { dayDistance } from "./conversationDates";
import type { ConversationEntry } from "./conversationEntries";
import { shortName } from "./format";
import { computeLabel } from "./modelPerformance";

/** Recent activity lists at most this many rows. */
export const ACTIVITY_MAX = 8;

/** What an activity row is about. Each kind has its own icon in the page. */
export type ActivityKind =
  | "scheduled_done"
  | "scheduled_failed"
  | "download"
  | "benchmark"
  | "runtime_install";

/** One line of Recent activity: a thing that finished, and the route that opens it. */
export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  /** When it happened (epoch ms). */
  at: number;
  route: string;
}

/** The stored fields of a downloaded model that the activity reads. */
export interface StoredModelRecord {
  name: string;
  precision: string | null;
  created_at: number;
}

/** A finished scheduled run: a Dispatch conversation a schedule started, that is done or failed. */
export function scheduledRunActivityOf(entries: readonly ConversationEntry[]): ActivityItem[] {
  return entries.flatMap((entry) => {
    if (entry.scheduleId === null) return [];
    if (entry.status !== "done" && entry.status !== "failed") return [];
    const failed = entry.status === "failed";
    return [
      {
        id: `run:${entry.id}`,
        kind: failed ? "scheduled_failed" : "scheduled_done",
        title: entry.title,
        detail: failed ? "Scheduled run failed" : "Scheduled run finished",
        at: entry.updatedAt,
        route: `/dispatch/${encodeURIComponent(entry.id)}`,
      },
    ];
  });
}

/** A model kept on this device: "Downloaded", with its precision when known. */
export function downloadActivityOf(models: readonly StoredModelRecord[]): ActivityItem[] {
  return models.map((model) => ({
    id: `model:${model.name}`,
    kind: "download",
    title: shortName(model.name),
    detail: model.precision ? `Downloaded · ${model.precision}` : "Downloaded",
    at: model.created_at,
    route: `/models/local/${encodeURIComponent(model.name)}`,
  }));
}

/** The name of each Playground download kind in its row, and the Playground tool the row opens. */
const PLAYGROUND_DOWNLOAD_KINDS: Record<PlaygroundDownloadKind, { label: string; route: string }> =
  {
    image: { label: "Image model", route: "/playground/text-to-image" },
    upscale: { label: "Upscaling model", route: "/playground/image-upscaling" },
    stt: { label: "Speech to text model", route: "/playground/audio" },
    tts: { label: "Text to speech model", route: "/playground/audio" },
    audio: { label: "Audio to audio model", route: "/playground/audio" },
  };

/**
 * A download time as epoch ms: a number written as text, or an ISO date. Null for anything else, so a row is left out
 * rather than given a guessed time.
 */
export function downloadTimeOf(value: string): number | null {
  const at = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
  return Number.isFinite(at) ? at : null;
}

/**
 * A Playground model the app downloaded (image, speech and upscaling models, curated or added from Hugging Face):
 * "Downloaded · <kind>", opening its tool. Those files are not imported into GenieX, so they are not in the
 * downloaded models list; the backend lists them instead.
 */
export function playgroundDownloadActivityOf(
  records: readonly PlaygroundDownloadRecord[],
): ActivityItem[] {
  return records.flatMap((record) => {
    const at = downloadTimeOf(record.downloadedAt);
    const kind = PLAYGROUND_DOWNLOAD_KINDS[record.kind];
    if (at === null || !kind) return [];
    return [
      {
        id: `playground:${record.kind}:${record.modelId}`,
        kind: "download",
        title: record.name,
        detail: `Downloaded · ${kind.label}`,
        at,
        route: kind.route,
      },
    ];
  });
}

/**
 * A benchmark run that completed: its suite, its model, and the mean speed when the run measured one. Runs that were
 * cancelled or failed are not finished work and are left out.
 */
export function benchmarkActivityOf(runs: readonly BenchmarkRunSummary[]): ActivityItem[] {
  return runs.flatMap((run) => {
    if (run.status !== "completed" || run.finishedAt === null) return [];
    const speed = run.metrics.meanTokensPerSec;
    const compute = computeLabel(run.compute);
    const parts = [`Benchmark · ${shortName(run.modelName)}`];
    if (speed !== null) parts.push(`${speed.toFixed(1)} tok/s`);
    if (compute) parts.push(compute);
    return [
      {
        id: `benchmark:${run.id}`,
        kind: "benchmark",
        title: run.suiteName,
        detail: parts.join(" · "),
        at: run.finishedAt,
        route: `/benchmarks/runs/${encodeURIComponent(run.id)}`,
      },
    ];
  });
}

/**
 * A runtime the app installed, with the time it was installed: "Installed · <version>". A runtime that is not installed,
 * or has no stored install time (the GenieX CLI), is left out rather than given a guessed time.
 */
export function runtimeInstallActivityOf(runtimes: readonly RuntimeInfo[]): ActivityItem[] {
  return runtimes.flatMap((runtime) => {
    if (runtime.installedVersion === null || typeof runtime.installedAt !== "number") return [];
    return [
      {
        id: `runtime:${runtime.id}`,
        kind: "runtime_install",
        title: runtime.displayName,
        detail: `Installed · ${runtime.installedVersion}`,
        at: runtime.installedAt,
        route: "/settings/runtimes",
      },
    ];
  });
}

/** The newest activity first, at most `max` rows. Returns a new array. */
export function recentActivityOf(
  items: readonly ActivityItem[],
  max = ACTIVITY_MAX,
): ActivityItem[] {
  return [...items].sort((a, b) => b.at - a.at).slice(0, max);
}

/** A run of activity rows under one day heading. */
export interface ActivityGroup {
  key: string;
  label: string;
  items: ActivityItem[];
}

/**
 * The heading of a day: "Today", "Yesterday", or the date (with the year when it is not this year). A moment in the
 * future counts as today.
 */
export function dayHeadingOf(at: number, now: number): string {
  const days = dayDistance(at, now);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** The items split under their day headings, in the order the days first appear. Items keep their order. */
export function activityGroupsOf(items: readonly ActivityItem[], now: number): ActivityGroup[] {
  const groups = new Map<string, ActivityGroup>();
  for (const item of items) {
    const label = dayHeadingOf(item.at, now);
    const group = groups.get(label) ?? { key: label, label, items: [] };
    group.items.push(item);
    groups.set(label, group);
  }
  return [...groups.values()];
}
