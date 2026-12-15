import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (command: string, args?: unknown) => invoke(command, args),
}));

const listenEvent = vi.fn();
vi.mock("./events", () => ({
  listenEvent: (event: string, handler: unknown) => listenEvent(event, handler),
}));

import {
  APPROVAL_TOAST_ACTION_EVENT,
  listenApprovalToastActions,
  showApprovalToast,
} from "./approvalToast";

describe("approval toast service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("asks the backend for a toast and resolves to what it reports", async () => {
    invoke.mockResolvedValue(true);

    await expect(showApprovalToast("r1", "Title", "Body")).resolves.toBe(true);

    expect(invoke).toHaveBeenCalledWith("approval_toast_show", {
      requestId: "r1",
      title: "Title",
      body: "Body",
    });
  });

  it("resolves to false and logs when the toast cannot be shown, without throwing", async () => {
    invoke.mockRejectedValue("notifications are off");

    await expect(showApprovalToast("r1", "Title", "Body")).resolves.toBe(false);

    expect(console.warn).toHaveBeenCalledWith(
      "[approvalToast] Could not show the approval toast:",
      "notifications are off",
    );
  });

  it("listens to the approval-toast-action event and passes each action to the handler", async () => {
    const stop = vi.fn();
    listenEvent.mockResolvedValue(stop);
    const handler = vi.fn();

    const unlisten = await listenApprovalToastActions(handler);

    expect(APPROVAL_TOAST_ACTION_EVENT).toBe("approval-toast-action");
    expect(listenEvent).toHaveBeenCalledWith(APPROVAL_TOAST_ACTION_EVENT, handler);
    expect(unlisten).toBe(stop);
  });
});
