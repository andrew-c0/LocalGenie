import { describe, expect, it } from "vitest";
import { modelsSummaryOf } from "./modelsSummary";

describe("modelsSummaryOf", () => {
  it("counts the installed models and adds up their disk use", () => {
    const lines = modelsSummaryOf({
      installedSizes: ["1 GiB", "512 MiB", "—"],
      loaded: [],
      downloadLabels: [],
    });
    expect(lines.installed).toBe("3 models · 1.50 GB on disk");
  });

  it("uses the singular for one model", () => {
    const lines = modelsSummaryOf({ installedSizes: ["1 GiB"], loaded: [], downloadLabels: [] });
    expect(lines.installed).toBe("1 model · 1.00 GB on disk");
  });

  it("says the size is unknown when no size can be read", () => {
    const lines = modelsSummaryOf({ installedSizes: ["—"], loaded: [], downloadLabels: [] });
    expect(lines.installed).toBe("1 model · size unknown");
  });

  it("names the loaded model, and counts the others", () => {
    expect(
      modelsSummaryOf({ installedSizes: [], loaded: ["a/one"], downloadLabels: [] }).loaded,
    ).toBe("a/one");
    expect(
      modelsSummaryOf({ installedSizes: [], loaded: ["a/one", "b/two", "c/3"], downloadLabels: [] })
        .loaded,
    ).toBe("a/one and 2 more");
    expect(modelsSummaryOf({ installedSizes: [], loaded: [], downloadLabels: [] }).loaded).toBe(
      "No model is loaded on the server",
    );
  });

  it("lists the downloads in progress, or says none", () => {
    expect(
      modelsSummaryOf({ installedSizes: [], loaded: [], downloadLabels: ["A", "B"] }).downloads,
    ).toBe("A, B");
    expect(modelsSummaryOf({ installedSizes: [], loaded: [], downloadLabels: [] }).downloads).toBe(
      "Nothing is downloading",
    );
  });
});
