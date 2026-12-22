import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());
const getPreferenceMock = vi.hoisted(() => vi.fn());
const setPreferenceMock = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));
vi.mock("./database", () => ({
  getPreference: getPreferenceMock,
  setPreference: setPreferenceMock,
}));

import { NOTIFICATIONS_OFF_ERROR } from "../utils/notificationPrefs";
import {
  getNotificationsEnabled,
  notify,
  notifyResult,
  saveNotificationsEnabled,
} from "./notifications";

beforeEach(() => {
  invokeMock.mockReset();
  getPreferenceMock.mockReset();
  setPreferenceMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("getNotificationsEnabled", () => {
  it("is on when nothing is stored", async () => {
    getPreferenceMock.mockResolvedValue(null);
    await expect(getNotificationsEnabled()).resolves.toBe(true);
  });

  it("reads the saved value under the notifications key", async () => {
    getPreferenceMock.mockResolvedValue(false);
    await expect(getNotificationsEnabled()).resolves.toBe(false);
    expect(getPreferenceMock).toHaveBeenCalledWith("notifications_enabled");
  });

  it("is on when the store cannot be read", async () => {
    getPreferenceMock.mockRejectedValue(new Error("db locked"));
    await expect(getNotificationsEnabled()).resolves.toBe(true);
  });
});

describe("saveNotificationsEnabled", () => {
  it("saves the switch as a boolean preference", async () => {
    setPreferenceMock.mockResolvedValue(undefined);
    await saveNotificationsEnabled(false);
    expect(setPreferenceMock).toHaveBeenCalledWith("notifications_enabled", false, "boolean");
  });
});

describe("notify gating", () => {
  it("sends nothing and reports the switch when it is off", async () => {
    getPreferenceMock.mockResolvedValue(false);

    await expect(notify("Title", "Body")).resolves.toBe(false);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("returns the off error from notifyResult when the switch is off", async () => {
    getPreferenceMock.mockResolvedValue(false);

    await expect(notifyResult("Title", "Body")).resolves.toEqual({
      sent: false,
      error: NOTIFICATIONS_OFF_ERROR,
    });
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("sends through notification_show when the switch is on", async () => {
    getPreferenceMock.mockResolvedValue(true);
    invokeMock.mockResolvedValue(undefined);

    await expect(notify("Title", "Body")).resolves.toBe(true);
    expect(invokeMock).toHaveBeenCalledWith("notification_show", {
      title: "Title",
      body: "Body",
    });
  });

  it("sends when nothing is stored, because the default is on", async () => {
    getPreferenceMock.mockResolvedValue(null);
    invokeMock.mockResolvedValue(undefined);

    await expect(notifyResult("Title", "Body")).resolves.toEqual({ sent: true });
  });

  it("returns the error text when the command fails", async () => {
    getPreferenceMock.mockResolvedValue(true);
    invokeMock.mockRejectedValue("notifications are blocked");

    await expect(notifyResult("Title", "Body")).resolves.toEqual({
      sent: false,
      error: "notifications are blocked",
    });
    await expect(notify("Title", "Body")).resolves.toBe(false);
  });
});
