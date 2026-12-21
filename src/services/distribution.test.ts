import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

/** A fresh module per test, so the once-per-session cache starts empty. */
async function loadService() {
  vi.resetModules();
  return import("./distribution");
}

describe("getDistributionChannel", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("reads the channel from the backend", async () => {
    invokeMock.mockResolvedValue("store");
    const { getDistributionChannel } = await loadService();
    await expect(getDistributionChannel()).resolves.toBe("store");
    expect(invokeMock).toHaveBeenCalledWith("distribution_channel");
  });

  it("reads the channel once per session", async () => {
    invokeMock.mockResolvedValue("direct");
    const { getDistributionChannel } = await loadService();
    await getDistributionChannel();
    await getDistributionChannel();
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to direct when the call fails", async () => {
    invokeMock.mockRejectedValue(new Error("command not found"));
    const { getDistributionChannel } = await loadService();
    await expect(getDistributionChannel()).resolves.toBe("direct");
  });

  it("treats an unexpected answer as direct", async () => {
    invokeMock.mockResolvedValue("msix");
    const { getDistributionChannel } = await loadService();
    await expect(getDistributionChannel()).resolves.toBe("direct");
  });
});
