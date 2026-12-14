import { describe, expect, it } from "vitest";
import type { ServerLogLine } from "../types";
import { MAX_LIVE_LINES, mergeLiveLines } from "./serverLogLines";

function line(seq: number, message = `line ${seq}`): ServerLogLine {
  return { seq, timestamp: 1_000 + seq, stream: "stdout", message };
}

function seqs(lines: readonly ServerLogLine[]): number[] {
  return lines.map((item) => item.seq);
}

describe("mergeLiveLines", () => {
  it("appends a new event after the backlog", () => {
    expect(seqs(mergeLiveLines([line(1), line(2)], [line(3)]))).toEqual([1, 2, 3]);
  });

  it("skips a line the backlog already has", () => {
    // The backlog and the first events can overlap; a repeated seq is kept once.
    expect(seqs(mergeLiveLines([line(1), line(2), line(3)], [line(3), line(4)]))).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it("skips a line older than the last kept one", () => {
    expect(seqs(mergeLiveLines([line(5)], [line(2), line(6)]))).toEqual([5, 6]);
  });

  it("takes every incoming line into an empty view", () => {
    expect(seqs(mergeLiveLines([], [line(1), line(2)]))).toEqual([1, 2]);
  });

  it("merges events that arrived before the backlog onto it", () => {
    // Events that arrived while the backlog loaded are merged onto it, not dropped.
    expect(seqs(mergeLiveLines([line(1), line(2), line(3)], [line(2), line(4)]))).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it("keeps only the newest lines", () => {
    const backlog = Array.from({ length: MAX_LIVE_LINES }, (_, index) => line(index));
    const merged = mergeLiveLines(backlog, [line(MAX_LIVE_LINES)]);
    expect(merged).toHaveLength(MAX_LIVE_LINES);
    expect(merged[0]?.seq).toBe(1);
    expect(merged[merged.length - 1]?.seq).toBe(MAX_LIVE_LINES);
  });

  it("does not change the lists it was given", () => {
    const base = [line(1)];
    const incoming = [line(2)];
    mergeLiveLines(base, incoming);
    expect(seqs(base)).toEqual([1]);
    expect(seqs(incoming)).toEqual([2]);
  });
});
