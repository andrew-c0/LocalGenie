import { describe, expect, it } from "vitest";
import { firstRunAction } from "./setupFirstRun";

describe("firstRunAction", () => {
  it("opens the guide on a fresh install with nothing installed", () => {
    expect(
      firstRunAction({ completed: null, geniexInstalled: false, chatModelDownloaded: false }),
    ).toBe("show");
  });

  it("opens the guide when the preference is absent and only one of GenieX or a model is there", () => {
    expect(
      firstRunAction({ completed: null, geniexInstalled: true, chatModelDownloaded: false }),
    ).toBe("show");
    expect(
      firstRunAction({ completed: null, geniexInstalled: false, chatModelDownloaded: true }),
    ).toBe("show");
  });

  it("marks an existing install done when the preference is absent but GenieX and a model are there", () => {
    expect(
      firstRunAction({ completed: null, geniexInstalled: true, chatModelDownloaded: true }),
    ).toBe("markDone");
  });

  it("does not open the guide once the preference is set, whatever is installed", () => {
    expect(
      firstRunAction({ completed: true, geniexInstalled: false, chatModelDownloaded: false }),
    ).toBe("skip");
    expect(
      firstRunAction({ completed: true, geniexInstalled: true, chatModelDownloaded: true }),
    ).toBe("skip");
  });

  it("does not mark an already decided install again", () => {
    expect(
      firstRunAction({ completed: false, geniexInstalled: true, chatModelDownloaded: true }),
    ).toBe("skip");
  });
});
