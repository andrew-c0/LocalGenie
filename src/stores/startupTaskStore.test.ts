import { beforeEach, describe, expect, it, vi } from "vitest";

const getStartupTaskState = vi.fn();
const setStartupTask = vi.fn();
const backgroundStartWithWindowsSet = vi.fn();
const toastError = vi.fn();

vi.mock("../services/background", () => ({
  getStartupTaskState: () => getStartupTaskState(),
  setStartupTask: (enabled: boolean) => setStartupTask(enabled),
  // Mocked only to prove the store never reaches it.
  setStartWithWindows: (enabled: boolean) => backgroundStartWithWindowsSet(enabled),
}));
vi.mock("../utils/toast", () => ({
  toast: { error: (title: string, body?: string) => toastError(title, body) },
}));

import { useStartupTaskStore } from "./startupTaskStore";

describe("startupTaskStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useStartupTaskStore.setState({ status: null });
  });

  it("reads the entry state", async () => {
    getStartupTaskState.mockResolvedValue("disabled_by_user");
    await useStartupTaskStore.getState().load();
    expect(useStartupTaskStore.getState().status).toBe("disabled_by_user");
  });

  it("reads a failed read as unavailable, so the row is hidden", async () => {
    getStartupTaskState.mockRejectedValue("command not found");
    await useStartupTaskStore.getState().load();
    expect(useStartupTaskStore.getState().status).toBe("unavailable");
  });

  it("shows the state Windows reports after a change, not the requested one", async () => {
    useStartupTaskStore.setState({ status: "disabled" });
    setStartupTask.mockResolvedValue("disabled");
    await useStartupTaskStore.getState().setEnabled(true);
    expect(setStartupTask).toHaveBeenCalledWith(true);
    expect(useStartupTaskStore.getState().status).toBe("disabled");
  });

  it("keeps the real state and says so when the change fails", async () => {
    useStartupTaskStore.setState({ status: "disabled" });
    setStartupTask.mockRejectedValue("Windows refused the startup entry.");
    await useStartupTaskStore.getState().setEnabled(true);
    expect(useStartupTaskStore.getState().status).toBe("disabled");
    expect(toastError).toHaveBeenCalledWith(
      "Could not change starting with Windows",
      "Windows refused the startup entry.",
    );
  });

  it("only ever calls the Store startup commands, never the direct switch", async () => {
    getStartupTaskState.mockResolvedValue("enabled");
    setStartupTask.mockResolvedValue("enabled");
    await useStartupTaskStore.getState().load();
    await useStartupTaskStore.getState().setEnabled(false);
    expect(getStartupTaskState).toHaveBeenCalledTimes(1);
    expect(setStartupTask).toHaveBeenCalledTimes(1);
    expect(backgroundStartWithWindowsSet).not.toHaveBeenCalled();
  });
});
