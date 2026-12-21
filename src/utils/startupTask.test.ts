import { describe, expect, it } from "vitest";
import { parseStartupTaskStatus, STORE_STARTUP_NOTE, startupTaskRowView } from "./startupTask";

describe("parseStartupTaskStatus", () => {
  it("keeps each word the backend can send", () => {
    for (const word of [
      "enabled",
      "disabled",
      "disabled_by_user",
      "disabled_by_policy",
      "enabled_by_policy",
      "unavailable",
    ]) {
      expect(parseStartupTaskStatus(word)).toBe(word);
    }
  });

  it("reads anything else as unavailable", () => {
    expect(parseStartupTaskStatus("Enabled")).toBe("unavailable");
    expect(parseStartupTaskStatus(undefined)).toBe("unavailable");
    expect(parseStartupTaskStatus(null)).toBe("unavailable");
    expect(parseStartupTaskStatus(3)).toBe("unavailable");
  });
});

describe("startupTaskRowView", () => {
  it("shows an enabled entry as on, and lets the user turn it off", () => {
    expect(startupTaskRowView("enabled")).toEqual({
      visible: true,
      checked: true,
      disabled: false,
      message: null,
      messageTone: null,
    });
  });

  it("shows a disabled entry as off, and lets the user turn it on", () => {
    expect(startupTaskRowView("disabled")).toMatchObject({ checked: false, disabled: false });
  });

  it("locks the toggle off and says where to turn it back on when Windows turned it off", () => {
    const view = startupTaskRowView("disabled_by_user");
    expect(view).toMatchObject({
      visible: true,
      checked: false,
      disabled: true,
      messageTone: "warning",
    });
    expect(view.message).toContain("Windows Settings > Apps > Startup");
  });

  it("locks the toggle on when the organization enables it", () => {
    expect(startupTaskRowView("enabled_by_policy")).toMatchObject({
      checked: true,
      disabled: true,
      messageTone: "neutral",
    });
  });

  it("locks the toggle off when the organization disables it", () => {
    expect(startupTaskRowView("disabled_by_policy")).toMatchObject({
      checked: false,
      disabled: true,
      messageTone: "neutral",
    });
  });

  it("hides the row when the entry is unavailable", () => {
    expect(startupTaskRowView("unavailable").visible).toBe(false);
  });

  it("keeps the toggle locked and off until the status is read", () => {
    expect(startupTaskRowView(null)).toMatchObject({
      visible: true,
      checked: false,
      disabled: true,
    });
  });

  it("states that the Store window opens at start", () => {
    expect(STORE_STARTUP_NOTE).toBe("On the Store version the window opens when Windows starts.");
  });
});
