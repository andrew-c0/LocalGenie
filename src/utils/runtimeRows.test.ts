import { describe, expect, it } from "vitest";
import type { RuntimeUpdateInfo } from "../types";
import { latestReleaseText, runtimeFactsLine, runtimeRowState } from "./runtimeRows";

const UPDATE: RuntimeUpdateInfo = {
  id: "geniex",
  installedVersion: "1.0.0",
  latestVersion: "1.1.0",
  updateAvailable: true,
  releaseUrl: "https://example.invalid/release",
};

const IDLE = { installing: false, removing: false };

describe("runtimeRowState", () => {
  it("offers Install in the header and Check again for a runtime that is not installed", () => {
    const state = runtimeRowState({ installed: false, update: undefined, ...IDLE });
    expect(state.primaryAction).toBe("install");
    expect(state.showCheckAgain).toBe(true);
    expect(state.showUninstall).toBe(false);
  });

  it("offers Update in the header when a newer release exists for an installed runtime", () => {
    const state = runtimeRowState({ installed: true, update: UPDATE, ...IDLE });
    expect(state.primaryAction).toBe("update");
    expect(state.showUninstall).toBe(true);
    expect(state.showCheckAgain).toBe(false);
  });

  it("shows no header button for an installed runtime that is up to date or was not checked", () => {
    expect(
      runtimeRowState({ installed: true, update: { ...UPDATE, updateAvailable: false }, ...IDLE })
        .primaryAction,
    ).toBe("none");
    expect(runtimeRowState({ installed: true, update: undefined, ...IDLE }).primaryAction).toBe(
      "none",
    );
  });

  it("never offers an update for a runtime that is not installed", () => {
    expect(runtimeRowState({ installed: false, update: UPDATE, ...IDLE }).primaryAction).toBe(
      "install",
    );
  });

  it("disables the header button and the expanded actions while an install or update runs", () => {
    const state = runtimeRowState({
      installed: true,
      update: UPDATE,
      installing: true,
      removing: false,
    });
    expect(state.primaryDisabled).toBe(true);
    expect(state.actionsDisabled).toBe(true);
  });

  it("disables the uninstall button while the runtime is being removed, and shows no header button", () => {
    const state = runtimeRowState({
      installed: true,
      update: UPDATE,
      installing: false,
      removing: true,
    });
    expect(state.actionsDisabled).toBe(true);
    expect(state.primaryAction).toBe("none");
    expect(state.showUninstall).toBe(true);
  });

  it("leaves the actions enabled when the runtime is idle", () => {
    const state = runtimeRowState({ installed: true, update: undefined, ...IDLE });
    expect(state.actionsDisabled).toBe(false);
    expect(state.primaryDisabled).toBe(false);
  });
});

describe("runtimeFactsLine", () => {
  it("joins the version, the role and the source with bars", () => {
    expect(
      runtimeFactsLine({ installedVersion: "1.2.3", repo: "owner/geniex" }, "Chat engine"),
    ).toBe("1.2.3 | Chat engine | owner/geniex");
  });

  it("says Not installed when there is no version", () => {
    expect(runtimeFactsLine({ installedVersion: null, repo: "owner/sd" }, "Image engine")).toBe(
      "Not installed | Image engine | owner/sd",
    );
  });

  it("leaves out the role when the runtime has none", () => {
    expect(runtimeFactsLine({ installedVersion: "2.0", repo: "owner/other" }, undefined)).toBe(
      "2.0 | owner/other",
    );
  });
});

describe("latestReleaseText", () => {
  it("shows the version when the latest release is known", () => {
    expect(latestReleaseText("1.1.0")).toBe("Version 1.1.0");
  });

  it("says Not known when no latest release was found", () => {
    expect(latestReleaseText(undefined)).toBe("Not known");
  });
});
