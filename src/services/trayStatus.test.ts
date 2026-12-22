import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());
const getPreferenceMock = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));
vi.mock("./database", () => ({
  getPreference: getPreferenceMock,
  setPreference: vi.fn(),
}));

import { notifyIfHidden } from "./trayStatus";

beforeEach(() => {
  invokeMock.mockReset();
  getPreferenceMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("notifyIfHidden gating", () => {
  it("shows nothing while the master switch is off", async () => {
    getPreferenceMock.mockResolvedValue(false);

    await expect(notifyIfHidden("Dispatch", "Turn ended")).resolves.toBe(false);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("calls notify_if_hidden when the switch is on", async () => {
    getPreferenceMock.mockResolvedValue(true);
    invokeMock.mockResolvedValue(true);

    await expect(notifyIfHidden("Dispatch", "Turn ended")).resolves.toBe(true);
    expect(invokeMock).toHaveBeenCalledWith("notify_if_hidden", {
      title: "Dispatch",
      body: "Turn ended",
    });
  });

  it("resolves to false when the command fails", async () => {
    getPreferenceMock.mockResolvedValue(true);
    invokeMock.mockRejectedValue(new Error("tray gone"));

    await expect(notifyIfHidden("Dispatch", "Turn ended")).resolves.toBe(false);
  });
});
