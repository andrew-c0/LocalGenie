import { describe, expect, it } from "vitest";
import {
  chatSettingsFor,
  contextWindowFor,
  DEFAULT_CONTEXT_CAP,
  defaultContextFor,
  draftModelDisabledReason,
  engineOf,
  hasFixedContext,
  LOAD_TIME_LOCK_REASON,
  LOAD_TIME_SETTING_KEYS,
  loadSettingDisabledReason,
  loadTimeLocks,
  loadTimeSettingsOf,
  modelNumberRule,
  modelSettingsKey,
  resolveLoadParams,
  SCAN_RECIPE,
  sameModel,
  sameServerOptions,
  usesDraftModel,
} from "./modelSettings";

describe("hasFixedContext", () => {
  it("is true for a QAIRT bundle, whose window is fixed when it is compiled", () => {
    expect(hasFixedContext("qairt")).toBe(true);
  });

  it("is false for a llama.cpp model, whose window a load can set", () => {
    expect(hasFixedContext("llama_cpp")).toBe(false);
  });
});

describe("SCAN_RECIPE", () => {
  it("is the default context window and nothing else", () => {
    expect(SCAN_RECIPE).toStrictEqual({ nctx: 4096 });
  });
});

describe("defaultContextFor", () => {
  it("is the model's own length up to the 8K cap", () => {
    expect(DEFAULT_CONTEXT_CAP).toBe(8192);
    expect(defaultContextFor(40960)).toBe(8192);
    expect(defaultContextFor(8192)).toBe(8192);
    expect(defaultContextFor(2048)).toBe(2048);
  });

  it("is null when the model's own length is not known", () => {
    expect(defaultContextFor(null)).toBeNull();
  });
});

describe("contextWindowFor", () => {
  it("is the saved window, else the default for the model, else null", () => {
    expect(contextWindowFor({ nctx: 16384 }, 40960)).toBe(16384);
    expect(contextWindowFor({}, 40960)).toBe(8192);
    expect(contextWindowFor({}, 2048)).toBe(2048);
    expect(contextWindowFor({}, null)).toBeNull();
  });
});

describe("context window fallback", () => {
  it("defaults to the model's own window, capped at 8K, when none is saved", () => {
    const params = resolveLoadParams({}, "llama_cpp", "npu", 40960);
    expect(params.nctx).toBe(8192);
  });

  it("uses the model's own window when it is shorter than the cap", () => {
    const params = resolveLoadParams({}, "llama_cpp", "npu", 2048);
    expect(params.nctx).toBe(2048);
  });

  it("prefers the saved context window over the default", () => {
    const params = resolveLoadParams({ nctx: 32768 }, "llama_cpp", "npu", 40960);
    expect(params.nctx).toBe(32768);
  });

  it("leaves the context window to the server when neither is known", () => {
    const params = resolveLoadParams({}, "llama_cpp", "npu", null);
    expect(params).not.toHaveProperty("nctx");
  });
});

describe("sameModel", () => {
  it("matches a model with and without its precision suffix", () => {
    expect(sameModel("Qwen3.5-0.8B-GGUF", "Qwen3.5-0.8B-GGUF:Q8_K_XL")).toBe(true);
  });

  it("does not match different models", () => {
    expect(sameModel("Qwen3.5-0.8B-GGUF", "unsloth/gemma-4-E4B-it-GGUF:Q4_1")).toBe(false);
  });
});

describe("modelSettingsKey", () => {
  it("strips the precision suffix", () => {
    expect(modelSettingsKey("org/repo:W4A16")).toBe("org/repo");
    expect(modelSettingsKey("org/repo")).toBe("org/repo");
  });
});

describe("engineOf", () => {
  it("uses QAIRT for AI Hub bundles and llama.cpp otherwise", () => {
    expect(engineOf({ source: "aihub" })).toBe("qairt");
    expect(engineOf({ source: "localfs" })).toBe("llama_cpp");
    expect(engineOf(undefined)).toBe("llama_cpp");
  });
});

describe("loadSettingDisabledReason", () => {
  it("disables llama.cpp-only settings on QAIRT", () => {
    expect(loadSettingDisabledReason("compute", "qairt", "npu")).toBeDefined();
    expect(loadSettingDisabledReason("nctx", "qairt", "npu")).toBeDefined();
    expect(loadSettingDisabledReason("ngl", "qairt", "npu")).toBeDefined();
    expect(loadSettingDisabledReason("spec", "qairt", "npu")).toBeDefined();
  });

  it("disables GPU layers on CPU but not on NPU or GPU", () => {
    expect(loadSettingDisabledReason("ngl", "llama_cpp", "cpu")).toBeDefined();
    expect(loadSettingDisabledReason("ngl", "llama_cpp", "npu")).toBeUndefined();
    expect(loadSettingDisabledReason("ngl", "llama_cpp", "gpu")).toBeUndefined();
  });

  it("enables everything on llama.cpp with a GPU or NPU target", () => {
    expect(loadSettingDisabledReason("compute", "llama_cpp", "gpu")).toBeUndefined();
    expect(loadSettingDisabledReason("nctx", "llama_cpp", "gpu")).toBeUndefined();
    expect(loadSettingDisabledReason("spec", "llama_cpp", "gpu")).toBeUndefined();
  });
});

describe("draftModelDisabledReason", () => {
  it("needs a speculation type, and only draft-* types take a draft model", () => {
    expect(draftModelDisabledReason("llama_cpp", undefined)).toBeDefined();
    expect(draftModelDisabledReason("llama_cpp", "ngram-simple")).toBeDefined();
    expect(draftModelDisabledReason("llama_cpp", "draft-mtp")).toBeUndefined();
    expect(draftModelDisabledReason("qairt", "draft-mtp")).toBeDefined();
    expect(usesDraftModel("draft-eagle3")).toBe(true);
    expect(usesDraftModel("ngram-cache")).toBe(false);
  });
});

describe("resolveLoadParams", () => {
  it("sends every load option for llama.cpp on NPU", () => {
    const params = resolveLoadParams({ nctx: 8192, ngl: 20 }, "llama_cpp", "npu");
    expect(params).toEqual({ compute: "npu", nctx: 8192, ngl: 20 });
  });

  it("leaves out disabled options so the server default applies", () => {
    const qairt = resolveLoadParams({ nctx: 8192, ngl: 20 }, "qairt", "npu");
    expect(qairt).not.toHaveProperty("compute");
    expect(qairt).not.toHaveProperty("nctx");
    expect(qairt).not.toHaveProperty("ngl");

    const cpu = resolveLoadParams({ ngl: 20 }, "llama_cpp", "cpu");
    expect(cpu).not.toHaveProperty("ngl");
    expect(cpu.compute).toBe("cpu");
  });

  it("sends power mode when set, and omits it when empty", () => {
    expect(resolveLoadParams({ powerMode: "high_performance" }, "qairt", "npu").powerMode).toBe(
      "high_performance",
    );
    expect(resolveLoadParams({ powerMode: "" }, "qairt", "npu")).not.toHaveProperty("powerMode");
  });

  it("sends speculation on llama.cpp only, and the draft model only for draft-* types", () => {
    const draft = resolveLoadParams(
      { specType: "draft-mtp", specDraftModel: "org/draft:Q4_0", specNMax: 3 },
      "llama_cpp",
      "npu",
    );
    expect(draft).toMatchObject({
      specType: "draft-mtp",
      specDraftModel: "org/draft:Q4_0",
      specNMax: 3,
    });

    const ngram = resolveLoadParams(
      { specType: "ngram-simple", specDraftModel: "org/draft:Q4_0" },
      "llama_cpp",
      "npu",
    );
    expect(ngram.specType).toBe("ngram-simple");
    expect(ngram).not.toHaveProperty("specDraftModel");

    const qairt = resolveLoadParams({ specType: "draft-mtp" }, "qairt", "npu");
    expect(qairt).not.toHaveProperty("specType");
  });
});

describe("chatSettingsFor", () => {
  it("keeps sampling settings and adds load parameters, without server settings", () => {
    // Rows saved before origins and keepalive moved to the app settings still carry them.
    const saved = {
      temperature: 0.5,
      think: false,
      grammarString: 'root ::= "yes"',
      nctx: 4096,
      ngl: -1,
      compute: "npu",
      origins: "*",
      keepalive: 300,
    };
    const settings = chatSettingsFor(saved, "llama_cpp", "npu");
    expect(settings).toEqual({
      temperature: 0.5,
      think: false,
      grammarString: 'root ::= "yes"',
      nctx: 4096,
      ngl: -1,
      compute: "npu",
    });
  });
});

describe("sameServerOptions", () => {
  const options = { origins: "*", keepalive: 300 };

  it("matches identical server settings and rejects any difference", () => {
    expect(sameServerOptions(options, { ...options })).toBe(true);
    expect(sameServerOptions(options, { ...options, keepalive: 60 })).toBe(false);
    expect(sameServerOptions(null, options)).toBe(false);
  });
});

describe("load-time settings", () => {
  it("lists the settings that the model reads when it loads", () => {
    expect([...LOAD_TIME_SETTING_KEYS]).toEqual([
      "nctx",
      "ngl",
      "powerMode",
      "specType",
      "specDraftModel",
      "specNMax",
      "specNMin",
      "specPMin",
    ]);
  });

  it("locks no setting while the model is not loaded", () => {
    expect(loadTimeLocks(false)).toEqual({});
  });

  it("locks every load-time setting, with the same reason, while the model is loaded", () => {
    const locks = loadTimeLocks(true);
    expect(Object.keys(locks).sort()).toEqual([...LOAD_TIME_SETTING_KEYS].sort());
    expect(Object.values(locks).every((reason) => reason === LOAD_TIME_LOCK_REASON)).toBe(true);
  });

  it("keeps only the load-time settings that are set", () => {
    expect(
      loadTimeSettingsOf({
        temperature: 0.4,
        maxTokens: 512,
        nctx: 8192,
        specType: "ngram-simple",
        ngl: undefined,
      }),
    ).toEqual({ nctx: 8192, specType: "ngram-simple" });
  });
});

describe("modelNumberRule", () => {
  it("caps the context window at the model's own length when it is known", () => {
    expect(modelNumberRule("nctx", 32768).range).toMatchObject({ min: 512, max: 32768 });
  });

  it("caps the context window at 128K when the model's length is not known", () => {
    expect(modelNumberRule("nctx", null).range.max).toBe(131072);
  });

  it("makes an empty field valid for the optional settings only", () => {
    expect(modelNumberRule("maxTokens", null).optional).toBe(true);
    expect(modelNumberRule("topK", null).optional).toBe(false);
    expect(modelNumberRule("repetitionPenalty", null).optional).toBe(false);
    expect(modelNumberRule("ngl", null).optional).toBe(false);
  });

  it("uses the sampling bounds for the sampling settings", () => {
    expect(modelNumberRule("topK", null).range).toMatchObject({ min: 1, max: 100 });
    expect(modelNumberRule("repetitionPenalty", null).range).toMatchObject({ min: 1, max: 2 });
  });
});
