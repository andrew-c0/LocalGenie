import { describe, expect, it } from "vitest";
import { deleteBlockedReason, downloadBlockedReason } from "./modelActions";

describe("downloadBlockedReason", () => {
  it("is null when the download can start", () => {
    expect(
      downloadBlockedReason({ cliLock: null, isDownloading: false, isAnotherDownloading: false }),
    ).toBeNull();
  });

  it("names the missing CLI first, even when a download also runs", () => {
    expect(
      downloadBlockedReason({
        cliLock: "Install the GenieX CLI",
        isDownloading: true,
        isAnotherDownloading: true,
      }),
    ).toBe("Install the GenieX CLI");
  });

  it("says this model is downloading before it says another download runs", () => {
    expect(
      downloadBlockedReason({ cliLock: null, isDownloading: true, isAnotherDownloading: true }),
    ).toBe("This model is downloading");
  });

  it("says another Playground download runs", () => {
    expect(
      downloadBlockedReason({ cliLock: null, isDownloading: false, isAnotherDownloading: true }),
    ).toBe("Another Playground download is running");
  });
});

describe("deleteBlockedReason", () => {
  it("is null when the model can be deleted", () => {
    expect(deleteBlockedReason({ cliLock: null, isDeleting: false })).toBeNull();
  });

  it("names the missing CLI first", () => {
    expect(deleteBlockedReason({ cliLock: "Install the GenieX CLI", isDeleting: true })).toBe(
      "Install the GenieX CLI",
    );
  });

  it("says the model is being deleted", () => {
    expect(deleteBlockedReason({ cliLock: null, isDeleting: true })).toBe(
      "This model is being deleted",
    );
  });
});
