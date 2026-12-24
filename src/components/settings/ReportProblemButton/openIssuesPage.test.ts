import { beforeEach, describe, expect, it, vi } from "vitest";
import { openExternal } from "../../../services/system";
import { ISSUES_URL } from "../../../utils/aboutInfo";
import { toast } from "../../../utils/toast";
import { openIssuesPage } from "./openIssuesPage";

vi.mock("../../../services/system", () => ({
  openExternal: vi.fn(),
}));

vi.mock("../../../utils/toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

const openExternalMock = vi.mocked(openExternal);
const toastErrorMock = vi.mocked(toast.error);

describe("openIssuesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the GitHub Issues page through the external-link service", () => {
    openExternalMock.mockResolvedValue(undefined);

    openIssuesPage();

    expect(ISSUES_URL).toBe("https://github.com/andrew-c0/LocalGenie/issues");
    expect(openExternalMock).toHaveBeenCalledWith(ISSUES_URL);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("shows an error toast when the link cannot be opened", async () => {
    openExternalMock.mockRejectedValue(new Error("no browser"));

    openIssuesPage();
    await vi.waitFor(() => expect(toastErrorMock).toHaveBeenCalledTimes(1));

    expect(toastErrorMock).toHaveBeenCalledWith(
      "Could not open the GitHub Issues page",
      expect.stringContaining("no browser"),
    );
  });
});
