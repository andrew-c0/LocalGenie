import { describe, expect, it } from "vitest";
import type { ForceStopResult } from "../types";
import type { RunningWork } from "./runningWork";
import { stopServerBlockedReason, stopServerSuccessBody } from "./serverStop";

const IDLE: RunningWork = {
  downloads: [],
  dispatchTasks: [],
  dispatchTitles: {},
  chatStreaming: false,
  chatCompacting: false,
  benchmarkRunning: false,
  playgroundImageJob: false,
  playgroundSpeechJob: false,
  ocrJob: false,
  runtimeUninstalling: false,
  appUpdateBusy: false,
};

describe("stopServerBlockedReason", () => {
  it("is null when nothing uses the server", () => {
    expect(stopServerBlockedReason(IDLE)).toBeNull();
  });

  it("is null for image and speech jobs, which run outside the GenieX server", () => {
    expect(
      stopServerBlockedReason({ ...IDLE, playgroundImageJob: true, playgroundSpeechJob: true }),
    ).toBeNull();
  });

  it("blocks while a chat reply streams", () => {
    expect(stopServerBlockedReason({ ...IDLE, chatStreaming: true })).toMatch(/chat reply/);
  });

  it("blocks while a Dispatch turn runs", () => {
    const task = { status: "running" } as RunningWork["dispatchTasks"][number];
    expect(stopServerBlockedReason({ ...IDLE, dispatchTasks: [task] })).toMatch(/Dispatch turn/);
  });

  it("does not block for a Dispatch conversation that only waits for approval", () => {
    const task = { status: "needs_you" } as RunningWork["dispatchTasks"][number];
    expect(stopServerBlockedReason({ ...IDLE, dispatchTasks: [task] })).toBeNull();
  });

  it("blocks while a summary is written or a benchmark runs", () => {
    expect(stopServerBlockedReason({ ...IDLE, chatCompacting: true })).toMatch(/summary/);
    expect(stopServerBlockedReason({ ...IDLE, benchmarkRunning: true })).toMatch(/benchmark/);
  });

  it("blocks while a Playground OCR job uses the server", () => {
    expect(stopServerBlockedReason({ ...IDLE, ocrJob: true })).toMatch(/OCR/);
  });

  it("names the chat reply first when several things run", () => {
    expect(stopServerBlockedReason({ ...IDLE, chatStreaming: true, ocrJob: true })).toMatch(
      /chat reply/,
    );
  });
});

describe("stopServerSuccessBody", () => {
  const result = (stoppedOwn: boolean, stoppedExternal: number): ForceStopResult => ({
    stoppedOwn,
    stoppedExternal,
  });

  it("adds nothing when no outside server was stopped", () => {
    expect(stopServerSuccessBody(result(true, 0))).toBeNull();
  });

  it("names one outside server", () => {
    expect(stopServerSuccessBody(result(false, 1))).toBe("Also stopped an outside server.");
  });

  it("counts several outside servers", () => {
    expect(stopServerSuccessBody(result(true, 2))).toBe("Also stopped 2 outside servers.");
  });
});
