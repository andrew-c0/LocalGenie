import { describe, expect, it } from "vitest";
import type { DownloadStatus } from "../stores/downloadStore";
import {
  DISCARD_CONFIRM_BYTES,
  discardConfirmText,
  discardNeedsConfirm,
  discardOrderOf,
  hasFilesToDiscard,
  isRunningStatus,
} from "./downloadDiscard";

const MB = 1024 * 1024;

describe("isRunningStatus", () => {
  it("is true only while a backend run is downloading or importing", () => {
    expect(isRunningStatus("downloading")).toBe(true);
    expect(isRunningStatus("importing")).toBe(true);
    const notRunning: DownloadStatus[] = ["queued", "finished", "error", "cancelled"];
    for (const status of notRunning) expect(isRunningStatus(status)).toBe(false);
  });
});

describe("hasFilesToDiscard", () => {
  it("is false only for a finished download, whose files were imported or removed", () => {
    expect(hasFilesToDiscard({ status: "finished" })).toBe(false);
    const withFiles: DownloadStatus[] = [
      "queued",
      "downloading",
      "importing",
      "error",
      "cancelled",
    ];
    for (const status of withFiles) expect(hasFilesToDiscard({ status })).toBe(true);
  });
});

describe("discardNeedsConfirm", () => {
  it("asks for a paused download at the size threshold and above", () => {
    expect(discardNeedsConfirm({ status: "cancelled", received: DISCARD_CONFIRM_BYTES })).toBe(
      true,
    );
    expect(discardNeedsConfirm({ status: "cancelled", received: DISCARD_CONFIRM_BYTES + 1 })).toBe(
      true,
    );
  });

  it("deletes a small partial file without asking", () => {
    expect(discardNeedsConfirm({ status: "cancelled", received: DISCARD_CONFIRM_BYTES - 1 })).toBe(
      false,
    );
    expect(discardNeedsConfirm({ status: "cancelled", received: 10 * MB })).toBe(false);
  });

  it("does not ask about a finished download, which has no files to delete", () => {
    expect(discardNeedsConfirm({ status: "finished", received: 4_000 * MB })).toBe(false);
  });

  it("asks for a large running download too, since its partial file can be resumed", () => {
    expect(discardNeedsConfirm({ status: "downloading", received: 2_000 * MB })).toBe(true);
  });
});

describe("discardOrderOf", () => {
  it("stops a running download before dropping its card", () => {
    expect(discardOrderOf({ status: "downloading" })).toBe("stop-then-drop");
    expect(discardOrderOf({ status: "importing" })).toBe("stop-then-drop");
  });

  it("drops a queued, paused or failed entry first, so no run can restart it", () => {
    expect(discardOrderOf({ status: "queued" })).toBe("drop-then-delete");
    expect(discardOrderOf({ status: "cancelled" })).toBe("drop-then-delete");
    expect(discardOrderOf({ status: "error" })).toBe("drop-then-delete");
  });
});

describe("discardConfirmText", () => {
  it("names the entry and the size on disk, and says the download cannot be resumed", () => {
    const text = discardConfirmText({ label: "owner/model", received: 1_500 * MB });
    expect(text.title).toBe("Delete downloaded files?");
    expect(text.message).toContain("owner/model");
    expect(text.message).toContain("1.46 GB");
    expect(text.message).toContain("cannot be resumed");
  });
});
