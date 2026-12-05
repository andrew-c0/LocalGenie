import { describe, expect, it } from "vitest";
import {
  canRead,
  canWrite,
  IDLE_LEASE,
  isHeldExclusively,
  readAcquired,
  readReleased,
  writeAbandoned,
  writeReleased,
  writeStarted,
  writeWaiting,
} from "./serverLease";

describe("shared requests", () => {
  it("run together while no swap holds or waits for the server", () => {
    const two = readAcquired(readAcquired(IDLE_LEASE));
    expect(two.readers).toBe(2);
    expect(canRead(two)).toBe(true);
  });

  it("are refused while a swap holds the server", () => {
    const held = writeStarted(IDLE_LEASE, "image generation");
    expect(canRead(held)).toBe(false);
  });

  it("wait behind a swap that is waiting for them, so the swap is not starved", () => {
    const waiting = writeWaiting(readAcquired(IDLE_LEASE));
    expect(canRead(waiting)).toBe(false);
  });

  it("release without going below zero", () => {
    expect(readReleased(IDLE_LEASE).readers).toBe(0);
    expect(readReleased(readAcquired(IDLE_LEASE)).readers).toBe(0);
  });
});

describe("the exclusive swap", () => {
  it("starts only when no shared request runs", () => {
    expect(canWrite(readAcquired(IDLE_LEASE))).toBe(false);
    expect(canWrite(IDLE_LEASE)).toBe(true);
  });

  it("does not start while another swap holds the server", () => {
    expect(canWrite(writeStarted(IDLE_LEASE, "speech"))).toBe(false);
  });

  it("counts as waiting until it starts or gives up", () => {
    const waiting = writeWaiting(IDLE_LEASE);
    expect(waiting.writersWaiting).toBe(1);
    const started = writeStarted(waiting, "speech");
    expect(started.writersWaiting).toBe(0);
    expect(writeAbandoned(waiting).writersWaiting).toBe(0);
  });

  it("is held from its start until it is released", () => {
    const held = writeStarted(IDLE_LEASE, "speech");
    expect(isHeldExclusively(held)).toBe(true);
    expect(held.writer).toBe("speech");
    expect(isHeldExclusively(writeReleased(held))).toBe(false);
    expect(canRead(writeReleased(held))).toBe(true);
  });
});
