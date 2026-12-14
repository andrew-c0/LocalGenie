import { describe, expect, it } from "vitest";
import { CLEAN_CACHE_COPY, removeInstalledCopy, staleDownloadNames } from "./modelRemoval";

describe("removeInstalledCopy", () => {
  it("names the model in the title", () => {
    expect(removeInstalledCopy("org/chat:Q4_K_M").title).toBe("Remove org/chat:Q4_K_M?");
  });

  it("says what stays and whether it can be undone", () => {
    const { body } = removeInstalledCopy("org/chat");
    expect(body).toContain("Other models stay");
    expect(body).toContain("cannot be undone");
  });
});

describe("CLEAN_CACHE_COPY", () => {
  it("warns that the installed models go too, and that it cannot be undone", () => {
    expect(CLEAN_CACHE_COPY.body).toContain("including the installed ones");
    expect(CLEAN_CACHE_COPY.body).toContain("OCR models");
    expect(CLEAN_CACHE_COPY.body).toContain("cannot be undone");
  });
});

describe("staleDownloadNames", () => {
  it("returns every record when GenieX lists nothing", () => {
    expect(staleDownloadNames(["org/a", "org/b:Q4_0"], [])).toEqual(["org/a", "org/b:Q4_0"]);
  });

  it("keeps the record of a model still listed, with or without its precision", () => {
    expect(staleDownloadNames(["org/a:Q4_0", "org/b", "org/c"], ["org/a", "org/b:Q8_0"])).toEqual([
      "org/c",
    ]);
  });
});
