import { describe, expect, it } from "vitest";
import type { DispatchStatus } from "../types";
import { conversationActionsOf, type StatusKey, statusIconOf } from "./dispatchStatus";

const ALL_STATUSES: StatusKey[] = [
  "queued",
  "running",
  "needs_you",
  "done",
  "failed",
  "stopped",
  "interrupted",
  "off",
  "not_run",
];

describe("statusIconOf", () => {
  it("names the statuses the way the page reads them", () => {
    expect(statusIconOf("queued")).toMatchObject({ label: "Queued", tone: "default" });
    expect(statusIconOf("running")).toMatchObject({ label: "Working", tone: "blue" });
    expect(statusIconOf("done")).toMatchObject({ label: "Ready", tone: "green" });
    expect(statusIconOf("failed")).toMatchObject({ label: "Failed", tone: "red" });
    expect(statusIconOf("stopped")).toMatchObject({ label: "Stopped", tone: "default" });
    expect(statusIconOf("interrupted")).toMatchObject({ label: "Interrupted", tone: "cyan" });
  });

  it("names a conversation waiting for the user as Needs you, in amber", () => {
    expect(statusIconOf("needs_you")).toMatchObject({ label: "Needs you", tone: "amber" });
  });

  it("names a schedule's own states", () => {
    expect(statusIconOf("off")).toMatchObject({ label: "Off", tone: "default" });
    expect(statusIconOf("not_run")).toMatchObject({ label: "Not run yet", tone: "default" });
  });

  it("gives every status its own glyph, so colour is never the only sign", () => {
    const glyphs = ALL_STATUSES.map((status) => statusIconOf(status).glyph);
    expect(new Set(glyphs).size).toBe(ALL_STATUSES.length);
  });
});

describe("conversationActionsOf", () => {
  it("offers no header button while a turn works, waits or is queued (Stop is in the message field)", () => {
    expect(conversationActionsOf("running")).toEqual([]);
    expect(conversationActionsOf("needs_you")).toEqual([]);
    expect(conversationActionsOf("queued")).toEqual([]);
  });

  it("offers Continue and Delete to a stopped or interrupted conversation", () => {
    expect(conversationActionsOf("stopped")).toEqual(["continue", "delete"]);
    expect(conversationActionsOf("interrupted")).toEqual(["continue", "delete"]);
  });

  it("offers only Delete to a finished one", () => {
    expect(conversationActionsOf("done")).toEqual(["delete"]);
    expect(conversationActionsOf("failed")).toEqual(["delete"]);
  });

  it("gives every status a list", () => {
    const all: DispatchStatus[] = [
      "queued",
      "running",
      "needs_you",
      "done",
      "failed",
      "stopped",
      "interrupted",
    ];
    for (const status of all) expect(Array.isArray(conversationActionsOf(status))).toBe(true);
  });
});
