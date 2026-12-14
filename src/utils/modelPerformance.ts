import type { BenchmarkRunSummary, ChatSession, Message } from "../types";
import { chatSessionsOf } from "./conversations";
import { shortName } from "./format";
import { modelSettingsKey } from "./modelSettings";

/** Where a speed figure was measured: a finished benchmark run, or a chat reply. */
export type PerformanceSource = "benchmark" | "chat";

/** The measured speed and first-token time of one model, with where and when. */
export interface PerformanceFigure {
  source: PerformanceSource;
  /** Tokens per second, or null when the source has none. */
  tokensPerSec: number | null;
  /** Seconds from send to the first token, or null when the source has none. */
  firstTokenSeconds: number | null;
  /** The compute target the figure was measured on ("npu", "gpu" or "cpu"), or null. */
  compute: string | null;
  /** When it was measured, in epoch milliseconds. */
  measuredAt: number;
}

/** State of the benchmark read: still reading, failed with a message, or read. */
export type BenchmarkRead =
  | { state: "reading" }
  | { state: "failed"; message: string }
  | { state: "ready" };

/** One stat tile's text. `needsBenchmark` offers the way to a benchmark when the figure is not from one. */
export interface StatText {
  value: string;
  sub: string;
  needsBenchmark: boolean;
}

/**
 * The best benchmark figure for a model: the newest completed run with a figure, on the compute target
 * chosen in the header when there is one. Runs of other models are never used.
 */
export function benchmarkFigure(
  runs: BenchmarkRunSummary[],
  settingsKey: string,
  compute: string | undefined,
): PerformanceFigure | null {
  const usable = runs
    .filter(
      (run) =>
        run.status === "completed" &&
        modelSettingsKey(run.modelKey) === settingsKey &&
        (run.metrics.meanTokensPerSec !== null || run.metrics.meanTtftMs !== null),
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  const run = usable.find((candidate) => candidate.compute === compute) ?? usable[0];
  if (!run) return null;
  return {
    source: "benchmark",
    tokensPerSec: run.metrics.meanTokensPerSec,
    firstTokenSeconds: millisecondsToSeconds(run.metrics.meanTtftMs),
    compute: run.compute,
    measuredAt: run.startedAt,
  };
}

/** The base name of a model for matching chat replies, which hold short names. No org, no precision. */
function baseNameOf(model: string): string {
  return shortName(modelSettingsKey(model));
}

/** The newest chat reply of a model that has a time and a token count. Dispatch conversations are left out. */
export function chatFigure(sessions: ChatSession[], settingsKey: string): PerformanceFigure | null {
  const target = baseNameOf(settingsKey);
  let newest: Message | null = null;
  for (const session of chatSessionsOf(sessions)) {
    for (const message of session.messages) {
      if (
        message.role === "assistant" &&
        message.modelId !== undefined &&
        baseNameOf(message.modelId) === target &&
        message.stats !== undefined &&
        message.stats.totalTime > 0 &&
        message.stats.tokenCount > 0 &&
        (newest === null || message.timestamp > newest.timestamp)
      ) {
        newest = message;
      }
    }
  }
  if (!newest?.stats) return null;
  return {
    source: "chat",
    tokensPerSec: newest.stats.tokenCount / (newest.stats.totalTime / 1000),
    firstTokenSeconds:
      newest.stats.timeToFirstToken > 0 ? newest.stats.timeToFirstToken / 1000 : null,
    compute: newest.compute ?? null,
    measuredAt: newest.timestamp,
  };
}

function millisecondsToSeconds(ms: number | null): number | null {
  return ms === null ? null : ms / 1000;
}

/** The compute target in capitals, for example "NPU". Null when the figure has none. */
export function computeLabel(compute: string | null): string | null {
  return compute ? compute.toUpperCase() : null;
}

/** Where and when a figure was measured, for example "NPU · Benchmark, 12/3/2026". */
function sourceLine(figure: PerformanceFigure): string {
  const source = figure.source === "benchmark" ? "Benchmark" : "From chat";
  const when = new Date(figure.measuredAt).toLocaleDateString();
  return [computeLabel(figure.compute), `${source}, ${when}`].filter(Boolean).join(" · ");
}

function missingText(read: BenchmarkRead): StatText {
  switch (read.state) {
    case "reading":
      return { value: "…", sub: "Reading benchmark results", needsBenchmark: false };
    case "failed":
      return { value: "Unknown", sub: read.message, needsBenchmark: false };
    case "ready":
      return {
        value: "Not benchmarked",
        sub: "No benchmark run for this model yet",
        needsBenchmark: true,
      };
  }
}

/**
 * The Speed tile. A figure from this model's benchmark is preferred, then the chat reply. With neither, the tile
 * says the model is not benchmarked; it never borrows another model's number.
 */
export function speedText(figure: PerformanceFigure | null, read: BenchmarkRead): StatText {
  if (!figure) return missingText(read);
  const needsBenchmark = figure.source !== "benchmark";
  if (figure.tokensPerSec === null) {
    return { value: "Unknown", sub: sourceLine(figure), needsBenchmark };
  }
  return {
    value: `${figure.tokensPerSec.toFixed(1)} tok/s`,
    sub: sourceLine(figure),
    needsBenchmark,
  };
}

/** The First token tile, from the same figure as the Speed tile. */
export function firstTokenText(figure: PerformanceFigure | null, read: BenchmarkRead): StatText {
  if (!figure) return missingText(read);
  const needsBenchmark = figure.source !== "benchmark";
  if (figure.firstTokenSeconds === null) {
    return { value: "Unknown", sub: sourceLine(figure), needsBenchmark };
  }
  return {
    value: `${figure.firstTokenSeconds.toFixed(2)} s`,
    sub: sourceLine(figure),
    needsBenchmark,
  };
}
