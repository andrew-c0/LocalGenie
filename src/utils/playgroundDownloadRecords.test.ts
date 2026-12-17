import { describe, expect, it } from "vitest";
import type { PlaygroundDownloadRecord } from "../types";
import {
  afterPlaygroundDownloadsRead,
  LOADING_PLAYGROUND_DOWNLOADS,
  type PlaygroundDownloadsState,
} from "./playgroundDownloadRecords";

const RECORD: PlaygroundDownloadRecord = {
  kind: "upscale",
  modelId: "real-esrgan",
  name: "Real ESRGAN",
  downloadedAt: "2026-12-01T10:00:00Z",
};

const READY: PlaygroundDownloadsState = { status: "ready", records: [RECORD], error: null };

describe("afterPlaygroundDownloadsRead", () => {
  it("starts loading with no records", () => {
    expect(LOADING_PLAYGROUND_DOWNLOADS).toEqual({ status: "loading", records: [], error: null });
  });

  it("is ready with the records of a good read", () => {
    const next = afterPlaygroundDownloadsRead(LOADING_PLAYGROUND_DOWNLOADS, {
      ok: true,
      records: [RECORD],
    });
    expect(next).toEqual(READY);
  });

  it("keeps the last records when a later read fails, and reports the failure", () => {
    const next = afterPlaygroundDownloadsRead(READY, { ok: false, error: "disk gone" });
    expect(next).toEqual({ status: "error", records: [RECORD], error: "disk gone" });
  });

  it("reports a first read that fails with no records", () => {
    const next = afterPlaygroundDownloadsRead(LOADING_PLAYGROUND_DOWNLOADS, {
      ok: false,
      error: "x",
    });
    expect(next).toEqual({ status: "error", records: [], error: "x" });
  });
});
