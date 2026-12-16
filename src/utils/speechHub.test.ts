import { describe, expect, it } from "vitest";
import type { SpeechHubRelease, SpeechModel } from "../types";
import {
  filterSpeechHubReleases,
  isHubSpeechModel,
  isListedSpeechModel,
  isSelectableSpeechModel,
  isSpeechHubTool,
  shapeSpeechHubReleases,
  sortSpeechHubReleases,
  speechHubCatalogWait,
  speechHubDetailStatusOf,
  speechHubEngineLabel,
  speechHubFactsOf,
  speechHubModelIdOf,
  speechHubModelIdOfRelease,
  speechHubModelOf,
  speechHubRowData,
  speechHubStateOf,
  speechHubToolInfoOf,
  speechHubViewPathOf,
} from "./speechHub";

const MB = 1024 * 1024;

const release = (overrides: Partial<SpeechHubRelease> = {}): SpeechHubRelease => ({
  assetName: "sherpa-onnx-whisper-tiny.en.tar.bz2",
  name: "Whisper tiny (English)",
  sizeBytes: 100 * MB,
  downloadCount: 500,
  updatedAt: "2026-03-01T00:00:00Z",
  engine: "whisper",
  engineLabel: "Whisper",
  unsupportedReason: null,
  modelId: null,
  ...overrides,
});

const model = (overrides: Partial<SpeechModel> = {}): SpeechModel => ({
  id: "whisper",
  kind: "stt",
  name: "Whisper",
  description: "",
  license: "",
  licenseUrl: "",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: MB,
  languages: [],
  downloaded: false,
  voices: [],
  needsReference: false,
  tested: true,
  assetName: "",
  ...overrides,
});

const hubModel = (overrides: Partial<SpeechModel> = {}): SpeechModel =>
  model({
    id: "hub:sherpa-onnx-moonshine.tar.bz2",
    tested: false,
    assetName: "sherpa-onnx-moonshine.tar.bz2",
    ...overrides,
  });

describe("speech hub model predicates", () => {
  it("treats a model as added from the releases only when it is not tested", () => {
    expect(isHubSpeechModel(model())).toBe(false);
    expect(isHubSpeechModel(hubModel())).toBe(true);
  });

  it("lists a curated model always, and an added one only while downloaded or downloading", () => {
    const busy = new Set(["hub:sherpa-onnx-moonshine.tar.bz2"]);
    expect(isListedSpeechModel(model({ downloaded: false }), new Set())).toBe(true);
    expect(isListedSpeechModel(hubModel(), new Set())).toBe(false);
    expect(isListedSpeechModel(hubModel({ downloaded: true }), new Set())).toBe(true);
    expect(isListedSpeechModel(hubModel(), busy)).toBe(true);
  });

  it("offers an added model to the selector only once it is downloaded", () => {
    expect(isSelectableSpeechModel(model({ downloaded: false }))).toBe(true);
    expect(isSelectableSpeechModel(hubModel({ downloaded: false }))).toBe(false);
    expect(isSelectableSpeechModel(hubModel({ downloaded: true }))).toBe(true);
  });
});

describe("speech hub release to model", () => {
  it("uses the curated model's id for a release that names one, else the hub id", () => {
    expect(speechHubModelIdOfRelease(release({ modelId: "whisper-tiny" }))).toBe("whisper-tiny");
    expect(speechHubModelIdOfRelease(release())).toBe("hub:sherpa-onnx-whisper-tiny.en.tar.bz2");
    expect(speechHubModelIdOf("a.tar.bz2")).toBe("hub:a.tar.bz2");
  });

  it("finds the catalog model a release stands for, or none while it is not listed", () => {
    const curated = model({ id: "whisper-tiny" });
    expect(speechHubModelOf(release({ modelId: "whisper-tiny" }), [curated])).toBe(curated);
    expect(speechHubModelOf(release({ modelId: "missing" }), [curated])).toBeNull();
    const added = hubModel({ id: "hub:sherpa-onnx-whisper-tiny.en.tar.bz2" });
    expect(speechHubModelOf(release(), [added])).toBe(added);
    expect(speechHubModelOf(release(), [])).toBeNull();
  });

  it("reads installed from the catalog model, and downloading from the running downloads", () => {
    const curated = model({ id: "whisper-tiny", downloaded: true });
    expect(speechHubStateOf(release({ modelId: "whisper-tiny" }), [curated], new Set())).toEqual({
      installed: true,
      downloading: false,
    });
    expect(
      speechHubStateOf(release(), [], new Set(["hub:sherpa-onnx-whisper-tiny.en.tar.bz2"])),
    ).toEqual({ installed: false, downloading: true });
  });
});

describe("filterSpeechHubReleases", () => {
  const list = [
    release({ name: "Whisper tiny (English)", assetName: "sherpa-onnx-whisper-tiny.en.tar.bz2" }),
    release({ name: "SenseVoice", assetName: "sherpa-onnx-sense-voice.tar.bz2" }),
  ];

  it("keeps every release for a blank search", () => {
    expect(filterSpeechHubReleases(list, "   ")).toHaveLength(2);
  });

  it("matches the name or the asset name, ignoring case and surrounding spaces", () => {
    expect(filterSpeechHubReleases(list, " WHISPER ").map((r) => r.name)).toEqual([
      "Whisper tiny (English)",
    ]);
    expect(filterSpeechHubReleases(list, "sense-voice").map((r) => r.name)).toEqual(["SenseVoice"]);
    expect(filterSpeechHubReleases(list, "nothing")).toEqual([]);
  });
});

describe("sortSpeechHubReleases", () => {
  const small = release({ assetName: "a", name: "A", sizeBytes: 10, downloadCount: 5 });
  const big = release({
    assetName: "b",
    name: "B",
    sizeBytes: 90,
    downloadCount: 50,
    updatedAt: "2026-06-01T00:00:00Z",
  });
  const newest = release({
    assetName: "c",
    name: "C",
    sizeBytes: 40,
    downloadCount: 1,
    updatedAt: "2026-12-01T00:00:00Z",
  });

  it("sorts by most downloads, newest first, or smallest first", () => {
    const names = (sort: Parameters<typeof sortSpeechHubReleases>[1]) =>
      sortSpeechHubReleases([small, big, newest], sort).map((r) => r.name);
    expect(names("downloads")).toEqual(["B", "A", "C"]);
    expect(names("newest")).toEqual(["C", "B", "A"]);
    expect(names("size")).toEqual(["A", "C", "B"]);
  });

  it("lists every supported release before the unsupported ones, whatever the sort", () => {
    const unsupported = release({
      assetName: "u",
      name: "U",
      downloadCount: 9999,
      unsupportedReason: "Engine not supported yet",
    });
    for (const sort of ["downloads", "newest", "size"] as const) {
      const names = sortSpeechHubReleases([unsupported, small], sort).map((r) => r.name);
      expect(names).toEqual(["A", "U"]);
    }
  });

  it("puts a release with no readable date last among its group when sorting by newest", () => {
    const undated = release({ assetName: "d", name: "D", updatedAt: "not a date" });
    const dated = release({ assetName: "e", name: "E", updatedAt: "2026-01-01T00:00:00Z" });
    expect(sortSpeechHubReleases([undated, dated], "newest").map((r) => r.name)).toEqual([
      "E",
      "D",
    ]);
  });

  it("sorts the whole list for a blank search, and only the matches for a search", () => {
    expect(
      shapeSpeechHubReleases([big, small, newest], { query: "", sort: "size" }).map((r) => r.name),
    ).toEqual(["A", "C", "B"]);
    expect(
      shapeSpeechHubReleases([small, big, newest], { query: "c", sort: "size" }).map((r) => r.name),
    ).toEqual(["C"]);
  });
});

describe("speech hub rows and facts", () => {
  it("shows the reason first and greys the row for an unsupported release", () => {
    const row = speechHubRowData(release({ unsupportedReason: "Engine not supported yet" }), {
      installed: false,
      downloading: false,
    });
    expect(row.unavailable).toBe(true);
    expect(row.facts.startsWith("Engine not supported yet · ")).toBe(true);
  });

  it("states an installed and a downloading release", () => {
    const row = speechHubRowData(release(), { installed: true, downloading: false });
    expect(row.unavailable).toBeUndefined();
    expect(row.states.map((s) => s.kind)).toEqual(["installed"]);
    const busy = speechHubRowData(release(), { installed: false, downloading: true });
    expect(busy.states.map((s) => s.kind)).toEqual(["downloading"]);
    expect(row.facts).toBe("100.0 MB · Whisper · 500 downloads");
  });

  it("names an unknown engine and reads a missing date as unknown in the facts", () => {
    expect(speechHubEngineLabel(release({ engineLabel: null }))).toBe("Unknown engine");
    const facts = speechHubFactsOf(
      release({ engine: "nemo_transducer", engineLabel: "NeMo transducer", updatedAt: "bad" }),
    );
    expect(facts).toEqual([
      { label: "Engine", value: "NeMo transducer" },
      { label: "Size", value: "100.0 MB" },
      { label: "Updated", value: "Unknown" },
      { label: "Downloads", value: "500" },
    ]);
  });
});

describe("speech hub detail status and catalog wait", () => {
  it("is ready once the release is in the list, whatever else is set", () => {
    expect(speechHubDetailStatusOf({ hasRelease: true, error: "offline", isListRead: true })).toBe(
      "ready",
    );
  });

  it("is an error while the list failed, and loading until it has been read once", () => {
    expect(
      speechHubDetailStatusOf({ hasRelease: false, error: "offline", isListRead: false }),
    ).toBe("error");
    expect(speechHubDetailStatusOf({ hasRelease: false, error: null, isListRead: false })).toBe(
      "loading",
    );
    expect(speechHubDetailStatusOf({ hasRelease: false, error: null, isListRead: true })).toBe(
      "notFound",
    );
  });

  it("waits for the catalog only for a curated release whose model is not there", () => {
    const curatedRelease = release({ modelId: "whisper-tiny" });
    expect(speechHubCatalogWait(release(), null, false)).toBeNull();
    expect(speechHubCatalogWait(curatedRelease, model({ id: "whisper-tiny" }), false)).toBeNull();
    expect(speechHubCatalogWait(curatedRelease, null, false)).toBe(
      "The speech models are still being read.",
    );
    expect(speechHubCatalogWait(curatedRelease, null, true)).toBe(
      "This model is not in the Playground catalog.",
    );
  });
});

describe("speech hub tools", () => {
  it("is true for the three speech tools and false for the others", () => {
    expect(isSpeechHubTool("stt")).toBe(true);
    expect(isSpeechHubTool("tts")).toBe(true);
    expect(isSpeechHubTool("audioToAudio")).toBe(true);
    expect(isSpeechHubTool("ocr")).toBe(false);
    expect(isSpeechHubTool("upscale")).toBe(false);
    expect(isSpeechHubTool("all")).toBe(false);
  });

  it("maps each tool to its release kind and its own release page", () => {
    expect(speechHubToolInfoOf("stt").kind).toBe("stt");
    expect(speechHubToolInfoOf("tts").kind).toBe("tts");
    expect(speechHubToolInfoOf("audioToAudio").kind).toBe("audio");
    expect(speechHubToolInfoOf("stt").releasesUrl).toMatch(/asr-models$/);
    expect(speechHubToolInfoOf("tts").releasesUrl).toMatch(/tts-models$/);
    expect(speechHubToolInfoOf("audioToAudio").releasesUrl).not.toBe(
      speechHubToolInfoOf("tts").releasesUrl,
    );
  });

  it("returns to the Hugging Face view on the tool's own tab", () => {
    expect(speechHubViewPathOf("tts")).toBe("/models/playground?source=huggingface&tool=tts");
    expect(speechHubViewPathOf("audioToAudio")).toBe(
      "/models/playground?source=huggingface&tool=audioToAudio",
    );
  });
});
