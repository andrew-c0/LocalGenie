import { describe, expect, it } from "vitest";
import { diskSizeOf, diskTotalBytes, sizeBytesOfLabel } from "./modelSize";

describe("sizeBytesOfLabel", () => {
  it("reads the GiB, MiB and B labels the backend writes", () => {
    expect(sizeBytesOfLabel("4.1 GiB")).toBeCloseTo(4.1 * 1024 ** 3);
    expect(sizeBytesOfLabel("512.0 MiB")).toBe(512 * 1024 ** 2);
    expect(sizeBytesOfLabel("123 B")).toBe(123);
  });

  it("reads the GB and MB forms the frontend writes", () => {
    expect(sizeBytesOfLabel("2.00 GB")).toBe(2 * 1024 ** 3);
  });

  it("gives null for the em dash, 'unknown' and other text", () => {
    expect(sizeBytesOfLabel("—")).toBeNull();
    expect(sizeBytesOfLabel("unknown")).toBeNull();
    expect(sizeBytesOfLabel("")).toBeNull();
  });
});

describe("diskTotalBytes", () => {
  it("adds the sizes that can be read and skips the rest", () => {
    expect(diskTotalBytes(["1 GiB", "—", "512 MiB"])).toBe(1024 ** 3 + 512 * 1024 ** 2);
  });

  it("is zero for no models", () => {
    expect(diskTotalBytes([])).toBe(0);
  });
});

describe("diskSizeOf", () => {
  it("gives the size when the model has one", () => {
    expect(diskSizeOf("4.1 GiB")).toBe("4.1 GiB");
  });

  it("gives null for the em dash, 'unknown' and an empty size", () => {
    expect(diskSizeOf("—")).toBeNull();
    expect(diskSizeOf("unknown")).toBeNull();
    expect(diskSizeOf("  ")).toBeNull();
  });
});
