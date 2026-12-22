import { describe, expect, it } from "vitest";
import {
  NOTIFICATIONS_ENABLED_DEFAULT,
  NOTIFICATIONS_OFF_ERROR,
  resolveNotificationsEnabled,
  TEST_OFF_MESSAGE,
  TEST_SENT_MESSAGE,
  testNotificationView,
} from "./notificationPrefs";

describe("resolveNotificationsEnabled", () => {
  it("is on by default", () => {
    expect(NOTIFICATIONS_ENABLED_DEFAULT).toBe(true);
    expect(resolveNotificationsEnabled(null)).toBe(true);
    expect(resolveNotificationsEnabled(undefined)).toBe(true);
  });

  it("keeps a stored boolean", () => {
    expect(resolveNotificationsEnabled(false)).toBe(false);
    expect(resolveNotificationsEnabled(true)).toBe(true);
  });

  it("treats text, numbers and lists as the default", () => {
    expect(resolveNotificationsEnabled("false")).toBe(true);
    expect(resolveNotificationsEnabled(0)).toBe(true);
    expect(resolveNotificationsEnabled([false])).toBe(true);
  });
});

describe("testNotificationView", () => {
  it("shows nothing before a test was sent while the switch is on", () => {
    expect(testNotificationView(null, true)).toEqual({ message: null, tone: "neutral" });
  });

  it("shows nothing while the saved switch is still loading", () => {
    expect(testNotificationView(null, null)).toEqual({ message: null, tone: "neutral" });
  });

  it("says why the test is blocked while the switch is off", () => {
    expect(testNotificationView(null, false)).toEqual({
      message: TEST_OFF_MESSAGE,
      tone: "neutral",
    });
    expect(testNotificationView({ sent: false, error: NOTIFICATIONS_OFF_ERROR }, false)).toEqual({
      message: TEST_OFF_MESSAGE,
      tone: "neutral",
    });
  });

  it("tells the user a sent test shows in the notification area", () => {
    const view = testNotificationView({ sent: true }, true);
    expect(view.message).toBe(TEST_SENT_MESSAGE);
    expect(view.message).toContain("Windows notification area");
    expect(view.message).toContain("Focus assist");
    expect(view.tone).toBe("neutral");
  });

  it("shows the error text returned for a failed test", () => {
    expect(testNotificationView({ sent: false, error: "shell blocked" }, true)).toEqual({
      message: "shell blocked",
      tone: "error",
    });
  });
});
