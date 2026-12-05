import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ServerWaitStoppedError,
  TOOL_BUSY_TEXT,
  TOOL_BUSY_TITLE,
  ToolBusyError,
} from "./serverLease";
import { toast } from "./toast";
import { reportIfToolBusy } from "./toolBusyToast";

vi.mock("./toast", () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

describe("reportIfToolBusy", () => {
  beforeEach(() => {
    vi.mocked(toast.info).mockClear();
  });

  it("shows the Model busy toast for a refused call and reports it handled", () => {
    expect(reportIfToolBusy(new ToolBusyError())).toBe(true);
    expect(toast.info).toHaveBeenCalledWith(TOOL_BUSY_TITLE, TOOL_BUSY_TEXT);
  });

  it("leaves other errors to the caller", () => {
    expect(reportIfToolBusy(new Error("server down"))).toBe(false);
    expect(reportIfToolBusy(new ServerWaitStoppedError())).toBe(false);
    expect(toast.info).not.toHaveBeenCalled();
  });
});
