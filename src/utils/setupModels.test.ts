import { describe, expect, it } from "vitest";
import type { GGUFFile, GGUFGroup } from "../services/hubModels";
import type { DownloadItem } from "../stores/downloadStore";
import {
  installedOutsideRecommended,
  isSameRepoModel,
  pickSetupVariant,
  RECOMMENDED_CHAT_MODELS,
  setupDownloadBytes,
  setupDownloadPercent,
  setupModelState,
  setupProgressLabel,
} from "./setupModels";

/** A GGUF file as the Hub listing gives it. */
function file(precision: string, size?: number): GGUFFile {
  return {
    filename: `model-${precision}.gguf`,
    precision,
    sizeLabel: null,
    shard: null,
    size,
  };
}

function group(precision: string, size?: number, sidecars: GGUFFile[] = []): GGUFGroup {
  return { main: file(precision, size), sidecars };
}

describe("pickSetupVariant", () => {
  it("prefers Q4_0 over the other 4-bit files", () => {
    const picked = pickSetupVariant([group("Q8_0"), group("Q4_K_M"), group("Q4_0")]);
    expect(picked?.main.precision).toBe("Q4_0");
  });

  it("falls back to Q4_K_M when there is no Q4_0", () => {
    const picked = pickSetupVariant([group("Q8_0"), group("Q4_K_M")]);
    expect(picked?.main.precision).toBe("Q4_K_M");
  });

  it("takes another 4-bit file when neither preferred one is there", () => {
    const picked = pickSetupVariant([group("Q8_0"), group("IQ4_XS")]);
    expect(picked?.main.precision).toBe("IQ4_XS");
  });

  it("returns null when the repo has no 4-bit file", () => {
    expect(pickSetupVariant([group("Q8_0"), group("F16")])).toBeNull();
    expect(pickSetupVariant([])).toBeNull();
  });
});

describe("setupDownloadBytes", () => {
  it("adds the projector to the main file", () => {
    const withProjector = group("Q4_0", 1000, [file("F16", 200)]);
    expect(setupDownloadBytes(withProjector)).toBe(1200);
  });

  it("is null when the main file's size is not listed", () => {
    expect(setupDownloadBytes(group("Q4_0"))).toBeNull();
  });
});

describe("isSameRepoModel", () => {
  it("matches the repo with or without the org and the precision", () => {
    expect(isSameRepoModel("unsloth/Qwen3-4B-GGUF", "unsloth/Qwen3-4B-GGUF")).toBe(true);
    expect(isSameRepoModel("unsloth/Qwen3-4B-GGUF:Q4_K_M", "unsloth/Qwen3-4B-GGUF")).toBe(true);
    expect(isSameRepoModel("Qwen3-4B-GGUF", "unsloth/Qwen3-4B-GGUF")).toBe(true);
  });

  it("does not match a different repo", () => {
    expect(isSameRepoModel("unsloth/Qwen3-GGUF", "unsloth/Qwen3-4B-GGUF")).toBe(false);
  });
});

describe("installedOutsideRecommended", () => {
  it("keeps only the installed models that are not in the recommended list", () => {
    const first = RECOMMENDED_CHAT_MODELS[0]?.repoId ?? "";
    const names = [first, "someone/Other-GGUF"];
    expect(installedOutsideRecommended(names, RECOMMENDED_CHAT_MODELS)).toEqual([
      "someone/Other-GGUF",
    ]);
  });
});

describe("setupModelState", () => {
  it("shows a loaded model as loaded, even when it is also installed", () => {
    expect(setupModelState({ installed: true, loaded: true, downloadStatus: "finished" })).toBe(
      "loaded",
    );
  });

  it("shows an installed model as installed, once its download has finished", () => {
    expect(setupModelState({ installed: true, loaded: false, downloadStatus: "finished" })).toBe(
      "installed",
    );
    expect(setupModelState({ installed: true, loaded: false, downloadStatus: undefined })).toBe(
      "installed",
    );
  });

  it("follows a running download through its stages", () => {
    const base = { installed: false, loaded: false };
    expect(setupModelState({ ...base, downloadStatus: "queued" })).toBe("queued");
    expect(setupModelState({ ...base, downloadStatus: "downloading" })).toBe("downloading");
    expect(setupModelState({ ...base, downloadStatus: "importing" })).toBe("importing");
  });

  it("offers a failed download again, and a cancelled or new one as available", () => {
    const base = { installed: false, loaded: false };
    expect(setupModelState({ ...base, downloadStatus: "error" })).toBe("failed");
    expect(setupModelState({ ...base, downloadStatus: "cancelled" })).toBe("available");
    expect(setupModelState({ ...base, downloadStatus: undefined })).toBe("available");
  });
});

describe("setupDownloadPercent", () => {
  it("is the share of the total, rounded and capped at 100", () => {
    expect(setupDownloadPercent(250, 1000)).toBe(25);
    expect(setupDownloadPercent(1200, 1000)).toBe(100);
  });

  it("is null while the total is unknown", () => {
    expect(setupDownloadPercent(250, null)).toBeNull();
    expect(setupDownloadPercent(0, 0)).toBeNull();
  });
});

describe("setupProgressLabel", () => {
  function entry(
    partial: Partial<DownloadItem>,
  ): Pick<DownloadItem, "status" | "received" | "total" | "importingProgress"> {
    return { status: "downloading", received: 0, total: null, ...partial };
  }

  it("names the queue and the import", () => {
    expect(setupProgressLabel(entry({ status: "queued" }))).toBe("Starting…");
    expect(setupProgressLabel(entry({ status: "importing" }))).toBe("Importing…");
    expect(
      setupProgressLabel(entry({ status: "importing", importingProgress: "Copying the model" })),
    ).toBe("Copying the model");
  });

  it("gives the bytes received, and the total when it is known", () => {
    expect(setupProgressLabel(entry({ received: 1024, total: null }))).toBe("Downloading 1.0 KB");
    expect(setupProgressLabel(entry({ received: 1024, total: 2048 }))).toBe(
      "Downloading 1.0 KB of 2.0 KB",
    );
  });
});
