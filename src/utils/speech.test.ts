import { describe, expect, it } from "vitest";
import type {
  PlaygroundSpeechDone,
  SpeechForm,
  SpeechKind,
  SpeechModel,
  SpeechResult,
  SpeechVoice,
} from "../types";
import {
  audioJobBlockedReason,
  buildSynthesizeRequest,
  buildTranscribeRequest,
  CLONE_SAMPLE_RATE,
  canSynthesize,
  clearDeletedSelection,
  failedSpeechResult,
  fileNameOf,
  isWavPath,
  keepSpeechSelection,
  recordingName,
  recordingSampleRate,
  resolveVoiceId,
  STT_SAMPLE_RATE,
  shownSpeechResult,
  sortVoices,
  speechModelsOfKind,
  speechResultOf,
  speechTimingLabel,
  synthesizeBlockedReason,
  voiceGroup,
  voiceOptions,
} from "./speech";

const model = (overrides: Partial<SpeechModel> = {}): SpeechModel => ({
  id: "whisper-tiny-en",
  kind: "stt",
  name: "Whisper tiny.en",
  description: "Small English recogniser",
  license: "MIT",
  licenseUrl: "https://example.com/license",
  links: { cardRepo: null, sourceUrl: "", docsUrl: null },
  sizeBytes: 40_000_000,
  languages: ["en"],
  downloaded: true,
  voices: [],
  needsReference: false,
  tested: true,
  assetName: "",
  ...overrides,
});

const tts = (overrides: Partial<SpeechModel> = {}): SpeechModel =>
  model({
    id: "kokoro",
    kind: "tts",
    name: "Kokoro",
    languages: ["en-us", "en-gb"],
    voices: [],
    ...overrides,
  });

const denoise = (overrides: Partial<SpeechModel> = {}): SpeechModel =>
  model({
    id: "gtcrn-simple",
    kind: "denoise",
    name: "GTCRN simple",
    languages: [],
    ...overrides,
  });

const separate = (overrides: Partial<SpeechModel> = {}): SpeechModel =>
  model({
    id: "spleeter-2stems-int8",
    kind: "separate",
    name: "Spleeter 2 stems int8",
    languages: [],
    ...overrides,
  });

const voice = (id: number, label: string): SpeechVoice => ({
  id,
  name: label.split(" (")[0],
  label,
});

const VOICES: SpeechVoice[] = [
  voice(3, "Heart (US female)"),
  voice(10, "Adam (US male)"),
  voice(20, "Emma (UK female)"),
  voice(30, "Narrator"),
];

const form = (overrides: Partial<SpeechForm> = {}): SpeechForm => ({
  text: "Hello there",
  voiceId: 3,
  speed: 1,
  ...overrides,
});

describe("speech model selection", () => {
  const catalog = [
    model({ id: "whisper", downloaded: false }),
    model({ id: "moonshine", downloaded: true }),
    tts({ id: "kokoro", downloaded: false }),
    denoise({ id: "gtcrn", downloaded: true }),
    separate({ id: "spleeter", downloaded: false }),
  ];

  it("keeps each kind's selection while its model is still installed", () => {
    const next = keepSpeechSelection(
      { stt: "moonshine", tts: null, denoise: "gtcrn", separate: null },
      catalog,
    );
    expect(next).toEqual({ stt: "moonshine", tts: null, denoise: "gtcrn", separate: null });
  });

  it("clears a kind whose selected model is listed but not installed", () => {
    const next = keepSpeechSelection(
      { stt: "whisper", tts: "kokoro", denoise: null, separate: "spleeter" },
      catalog,
    );
    expect(next).toEqual({ stt: null, tts: null, denoise: null, separate: null });
  });

  it("clears a kind whose selected model is gone", () => {
    const next = keepSpeechSelection(
      { stt: "gone", tts: null, denoise: null, separate: "gone" },
      catalog,
    );
    expect(next).toEqual({ stt: null, tts: null, denoise: null, separate: null });
  });

  it("never chooses a model when nothing is selected", () => {
    const next = keepSpeechSelection(
      { stt: null, tts: null, denoise: null, separate: null },
      catalog,
    );
    expect(next).toEqual({ stt: null, tts: null, denoise: null, separate: null });
  });

  it("does not keep a model selected under another kind", () => {
    const next = keepSpeechSelection(
      { stt: "gtcrn", tts: "moonshine", denoise: "moonshine", separate: "kokoro" },
      catalog,
    );
    expect(next).toEqual({ stt: null, tts: null, denoise: null, separate: null });
  });

  it("clears only the selection of the deleted model", () => {
    const next = clearDeletedSelection(
      { stt: "moonshine", tts: "kokoro", denoise: "gtcrn", separate: "spleeter" },
      "gtcrn",
    );
    expect(next).toEqual({ stt: "moonshine", tts: "kokoro", denoise: null, separate: "spleeter" });
  });
});

describe("speechModelsOfKind", () => {
  const catalog = [
    model({ id: "whisper" }),
    tts({ id: "kokoro" }),
    denoise({ id: "gtcrn" }),
    denoise({ id: "dpdfnet4" }),
    separate({ id: "spleeter" }),
  ];

  it("lists only the models of the tab's kind", () => {
    expect(speechModelsOfKind(catalog, "denoise").map((m) => m.id)).toEqual(["gtcrn", "dpdfnet4"]);
    expect(speechModelsOfKind(catalog, "separate").map((m) => m.id)).toEqual(["spleeter"]);
  });

  it("keeps the audio to audio models out of the speech to text and text to speech lists", () => {
    const sttAndTts: SpeechKind[] = ["stt", "tts"];
    for (const kind of sttAndTts) {
      const ids = speechModelsOfKind(catalog, kind).map((m) => m.id);
      expect(ids).not.toContain("gtcrn");
      expect(ids).not.toContain("dpdfnet4");
      expect(ids).not.toContain("spleeter");
    }
    expect(speechModelsOfKind(catalog, "stt").map((m) => m.id)).toEqual(["whisper"]);
    expect(speechModelsOfKind(catalog, "tts").map((m) => m.id)).toEqual(["kokoro"]);
  });
});

describe("voices", () => {
  it("takes the group from the brackets in the label", () => {
    expect(voiceGroup("Heart (US female)")).toBe("US female");
    expect(voiceGroup("Narrator")).toBe("Other");
  });

  it("sorts by group, then by name", () => {
    const names = sortVoices(VOICES).map((v) => v.name);
    // Groups: "Other", "UK female", "US female", "US male".
    expect(names).toEqual(["Narrator", "Emma", "Heart", "Adam"]);
  });

  it("sorts numbered voices by number, not by text", () => {
    const voice = (id: number): SpeechVoice => ({ id, name: `Voice ${id}`, label: `Voice ${id}` });
    const names = sortVoices([voice(10), voice(2), voice(1), voice(0)]).map((v) => v.name);
    expect(names).toEqual(["Voice 0", "Voice 1", "Voice 2", "Voice 10"]);
  });

  it("builds dropdown options with the id as value and the group as description", () => {
    const options = voiceOptions(VOICES);
    expect(options[1]).toEqual({
      value: "20",
      label: "Emma",
      selectedLabel: "Emma (UK female)",
      description: "UK female",
    });
  });

  it("keeps a selected voice the model still has", () => {
    expect(resolveVoiceId(10, VOICES)).toBe(10);
  });

  it("starts on Heart when nothing is selected", () => {
    expect(resolveVoiceId(null, VOICES)).toBe(3);
  });

  it("falls back to the first voice in list order when Heart is absent", () => {
    expect(resolveVoiceId(null, [voice(10, "Adam (US male)"), voice(30, "Narrator")])).toBe(30);
  });

  it("is null for a model with no voices", () => {
    expect(resolveVoiceId(null, [])).toBeNull();
  });

  it("replaces a selected voice the model does not have", () => {
    expect(resolveVoiceId(999, VOICES)).toBe(3);
  });
});

describe("speechTimingLabel", () => {
  it("names the time taken and the audio length", () => {
    expect(speechTimingLabel(2.34, 10)).toBe("Took 2.3 s for 10.0 s of audio.");
  });

  it("leaves out the audio length when it is not known", () => {
    expect(speechTimingLabel(0.5, null)).toBe("Took 0.5 s.");
  });

  it("is null when the time is not known", () => {
    expect(speechTimingLabel(null, 4)).toBeNull();
  });
});

describe("audio paths", () => {
  it("recognises a WAV file by extension, in any case", () => {
    expect(isWavPath("C:\\clips\\hello.wav")).toBe(true);
    expect(isWavPath("/tmp/HELLO.WAV")).toBe(true);
    expect(isWavPath("clip.mp3")).toBe(false);
    expect(isWavPath("wav")).toBe(false);
  });

  it("takes the file name from a Windows or POSIX path", () => {
    expect(fileNameOf("C:\\clips\\hello.wav")).toBe("hello.wav");
    expect(fileNameOf("/tmp/hello.wav")).toBe("hello.wav");
    expect(fileNameOf("hello.wav")).toBe("hello.wav");
  });

  it("names a recording by its length", () => {
    expect(recordingName(12.4)).toBe("Recording (0:12)");
    expect(recordingName(65)).toBe("Recording (1:05)");
  });
});

describe("audioJobBlockedReason", () => {
  const ready = {
    runtime: "installed" as const,
    model: model(),
    audioPath: "C:\\clips\\hello.wav",
    jobRunning: false,
  };

  it("is null when the job can run", () => {
    expect(audioJobBlockedReason(ready)).toBeNull();
  });

  it("names the runtime when it is missing", () => {
    expect(audioJobBlockedReason({ ...ready, runtime: "missing" })).toBe(
      "Install sherpa-onnx in Settings > Runtimes first.",
    );
  });

  it("asks for a model, a download and audio, in that order", () => {
    expect(audioJobBlockedReason({ ...ready, model: null })).toBe("Choose a model first.");
    expect(audioJobBlockedReason({ ...ready, model: model({ downloaded: false }) })).toBe(
      "Download the model first.",
    );
    expect(audioJobBlockedReason({ ...ready, audioPath: null })).toBe(
      "Choose a .wav file or record one first.",
    );
  });

  it("blocks while a speech job runs", () => {
    expect(audioJobBlockedReason({ ...ready, jobRunning: true })).toBe(
      "A speech job is already running.",
    );
  });

  it("applies the same gate to a clean-up or split model", () => {
    expect(audioJobBlockedReason({ ...ready, model: denoise({ downloaded: false }) })).toBe(
      "Download the model first.",
    );
    expect(audioJobBlockedReason({ ...ready, model: separate() })).toBeNull();
  });
});

describe("synthesizeBlockedReason", () => {
  const ready = {
    runtime: "installed" as const,
    model: tts(),
    text: "Hello there",
    voiceId: 3,
    referencePath: null,
    jobRunning: false,
  };

  it("is null when the job can run", () => {
    expect(synthesizeBlockedReason(ready)).toBeNull();
  });

  it("asks for text when it is blank", () => {
    expect(synthesizeBlockedReason({ ...ready, text: "   " })).toBe("Write some text first.");
  });

  it("asks for a voice when the model has none picked", () => {
    expect(synthesizeBlockedReason({ ...ready, voiceId: null })).toBe("Choose a voice first.");
  });

  it("checks the runtime before the model", () => {
    expect(synthesizeBlockedReason({ ...ready, runtime: "checking", model: null })).toBe(
      "Checking the runtime…",
    );
  });
});

describe("voice cloning", () => {
  const cloner = tts({ id: "pocket-tts-int8", needsReference: true });
  const gate = {
    runtime: "installed" as const,
    model: cloner,
    text: "Hello",
    voiceId: null,
    referencePath: "/tmp/ref.wav",
    jobRunning: false,
  };

  it("runs without a voice once a reference clip is chosen", () => {
    expect(canSynthesize(gate)).toBe(true);
  });

  it("is blocked without a reference clip", () => {
    expect(synthesizeBlockedReason({ ...gate, referencePath: null })).toBe(
      "Choose or record a voice to copy first.",
    );
  });

  it("still needs text", () => {
    expect(canSynthesize({ ...gate, text: " " })).toBe(false);
  });

  it("does not need a reference for a normal model", () => {
    expect(canSynthesize({ ...gate, model: tts(), voiceId: 3, referencePath: null })).toBe(true);
  });

  it("sends the clip and voice 0", () => {
    expect(buildSynthesizeRequest("j", cloner, form({ text: "Hi" }), 5, "/tmp/ref.wav")).toEqual({
      jobId: "j",
      modelId: "pocket-tts-int8",
      text: "Hi",
      voiceId: 0,
      speed: 1,
      referenceAudioPath: "/tmp/ref.wav",
    });
  });
});

describe("request builders", () => {
  it("sends the model, the file and the job id for a transcription", () => {
    expect(
      buildTranscribeRequest("job-1", model(), { audioPath: "/tmp/a.wav", audioName: "a.wav" }),
    ).toEqual({ jobId: "job-1", modelId: "whisper-tiny-en", audioPath: "/tmp/a.wav" });
  });

  it("sends the trimmed text and the chosen voice and speed for a synthesis", () => {
    expect(
      buildSynthesizeRequest("job-2", tts(), form({ text: "  Hi there  ", speed: 1.5 }), 3),
    ).toEqual({
      jobId: "job-2",
      modelId: "kokoro",
      text: "Hi there",
      voiceId: 3,
      speed: 1.5,
    });
  });
});

describe("failedSpeechResult", () => {
  it("is an error result with nothing to show but the reason", () => {
    expect(failedSpeechResult("job-3", "tts", "No runtime")).toEqual({
      jobId: "job-3",
      kind: "tts",
      status: "error",
      text: null,
      outputPath: null,
      outputs: [],
      audioSeconds: null,
      elapsedSeconds: null,
      error: "No runtime",
    });
  });
});

describe("shownSpeechResult", () => {
  const result = (status: SpeechResult["status"]): SpeechResult => ({
    jobId: "job-5",
    kind: "tts",
    status,
    text: null,
    outputPath: status === "ok" ? "C:\\out\\speech.wav" : null,
    outputs: [],
    audioSeconds: null,
    elapsedSeconds: null,
    error: status === "error" ? "sherpa-onnx exited with code 1" : null,
  });

  it("shows a finished job's result", () => {
    const finished = result("ok");
    expect(shownSpeechResult(finished, false)).toBe(finished);
  });

  it("keeps a cancelled job's result, so its line is shown", () => {
    const cancelled = result("cancelled");
    expect(shownSpeechResult(cancelled, false)).toBe(cancelled);
  });

  it("hides a failed job's result, since its toast carries the reason", () => {
    expect(shownSpeechResult(result("error"), false)).toBeNull();
  });

  it("shows nothing while a job runs, even with a previous result", () => {
    expect(shownSpeechResult(result("ok"), true)).toBeNull();
  });

  it("shows nothing when there is no result", () => {
    expect(shownSpeechResult(null, false)).toBeNull();
  });
});

describe("speechResultOf", () => {
  const done = (overrides: Partial<PlaygroundSpeechDone> = {}): PlaygroundSpeechDone => ({
    jobId: "job-4",
    kind: "separate",
    status: "ok",
    ...overrides,
  });

  it("keeps the outputs of an audio to audio job in the order the backend sent them", () => {
    const outputs = [
      { label: "Voice", path: "C:\\out\\voice.wav" },
      { label: "Music and other sounds", path: "C:\\out\\accompaniment.wav" },
    ];
    const result = speechResultOf(done({ outputs }));
    expect(result.outputs).toEqual(outputs);
    expect(result.kind).toBe("separate");
    expect(result.status).toBe("ok");
  });

  it("has no outputs when the event leaves them out", () => {
    expect(speechResultOf(done({ kind: "stt", text: "hi" })).outputs).toEqual([]);
  });

  it("fills the missing optional fields with null", () => {
    expect(speechResultOf(done({ status: "cancelled" }))).toEqual({
      jobId: "job-4",
      kind: "separate",
      status: "cancelled",
      text: null,
      outputPath: null,
      outputs: [],
      audioSeconds: null,
      elapsedSeconds: null,
      error: null,
    });
  });
});

describe("recordingSampleRate", () => {
  it("saves a voice to copy at the clone rate when the device captures faster", () => {
    expect(CLONE_SAMPLE_RATE).toBe(24000);
    expect(recordingSampleRate("speak", 48000)).toBe(24000);
  });

  it("saves speech to text at 16 kHz", () => {
    expect(STT_SAMPLE_RATE).toBe(16000);
    expect(recordingSampleRate("transcribe", 48000)).toBe(16000);
  });

  it("keeps the speech to text rate for the other audio tasks", () => {
    expect(recordingSampleRate("enhance", 48000)).toBe(16000);
  });

  it("never upsamples a capture below the target", () => {
    expect(recordingSampleRate("speak", 16000)).toBe(16000);
    expect(recordingSampleRate("transcribe", 8000)).toBe(8000);
    expect(recordingSampleRate("speak", 24000)).toBe(24000);
  });
});
