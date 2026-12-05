import { beforeEach, describe, expect, it, vi } from "vitest";
import { useToolStore } from "../stores/toolStore";
import type { AttachmentKind, CapabilityEntry, Message } from "../types";
import { NOT_WAV_TEXT } from "../utils/transcribeInput";

const AUDIO_LINES = new Set<AttachmentKind>(["audio"]);
const IMAGE_LINES = new Set<AttachmentKind>(["image"]);
const NONE = new Set<AttachmentKind>();

const checkToolInputFile = vi.fn();
vi.mock("./tools", () => ({
  checkToolInputFile: (path: string) => checkToolInputFile(path),
}));

const loadModelCapabilities = vi.fn();
vi.mock("./models", () => ({
  loadModelCapabilities: (model: string) => loadModelCapabilities(model),
}));

import { checkTranscribeInput, historyOptionsFor } from "./transcribeInput";

const SESSION = "s1";

const conversation: Message[] = [
  {
    id: "u1",
    role: "user",
    content: "Listen",
    timestamp: 1,
    attachments: [
      { id: "a1", kind: "audio", name: "meeting.wav", size: 1, path: "C:/in/meeting.wav" },
    ],
  },
];

function entry(status: CapabilityEntry["status"]): CapabilityEntry {
  return { key: "audio", status, detail: null, probedAt: 1, stale: false };
}

function visionEntry(status: CapabilityEntry["status"]): CapabilityEntry {
  return { key: "vision", status, detail: null, probedAt: 1, stale: false };
}

describe("checkTranscribeInput", () => {
  beforeEach(() => {
    checkToolInputFile.mockReset();
  });

  it("refuses a file that is not WAV without asking the backend", async () => {
    const result = await checkTranscribeInput("C:/in/meeting.mp3", conversation);
    expect(result).toEqual({
      ok: false,
      error: `${NOT_WAV_TEXT} C:/in/meeting.mp3 is not a .wav file.`,
    });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("accepts an audio file of the conversation under its stored path, without asking the backend", async () => {
    const result = await checkTranscribeInput("c:\\in\\MEETING.wav", conversation);
    expect(result).toEqual({ ok: true, path: "C:/in/meeting.wav" });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("asks the backend for any other path and reads the path it checked", async () => {
    checkToolInputFile.mockResolvedValue("C:/allowed/other.wav");
    const result = await checkTranscribeInput("  C:/allowed/other.wav ", conversation);
    expect(checkToolInputFile).toHaveBeenCalledWith("C:/allowed/other.wav");
    expect(result).toEqual({ ok: true, path: "C:/allowed/other.wav" });
  });

  it("returns the backend's reason to the model when the file is outside the allowed folders", async () => {
    checkToolInputFile.mockRejectedValue("The path is outside the folders the user allowed.");
    const result = await checkTranscribeInput("D:/elsewhere/a.wav", conversation);
    expect(result).toEqual({
      ok: false,
      error: "The path is outside the folders the user allowed.",
    });
  });
});

describe("historyOptionsFor", () => {
  beforeEach(() => {
    loadModelCapabilities.mockReset();
    useToolStore.setState({
      states: { transcribe_audio: "off" },
      dispatchStates: {},
      chatDisabled: {},
    });
  });

  it("sends nothing differently while the transcription tool is off", async () => {
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({});
    expect(loadModelCapabilities).not.toHaveBeenCalled();
  });

  it("sends audio as a path when the tool is on and the model cannot take audio", async () => {
    useToolStore.setState({ states: { transcribe_audio: "on" } });
    loadModelCapabilities.mockResolvedValue([entry("rejected")]);
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({
      pathLinesFor: AUDIO_LINES,
      asReference: AUDIO_LINES,
    });
  });

  it("keeps audio as audio when the model takes it", async () => {
    useToolStore.setState({ states: { transcribe_audio: "ask" } });
    loadModelCapabilities.mockResolvedValue([entry("works")]);
    expect(await historyOptionsFor(SESSION, "omni")).toEqual({
      pathLinesFor: AUDIO_LINES,
      asReference: NONE,
    });
  });

  it("sends audio as a path when the tool is on and the model's scan cannot be read", async () => {
    useToolStore.setState({ states: { transcribe_audio: "on" } });
    loadModelCapabilities.mockRejectedValue(new Error("no scan"));
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({
      pathLinesFor: AUDIO_LINES,
      asReference: AUDIO_LINES,
    });
  });

  it("does nothing for a chat that has the tool switched off", async () => {
    useToolStore.setState({
      states: { transcribe_audio: "on" },
      chatDisabled: { [SESSION]: ["transcribe_audio"] },
    });
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({});
  });

  it("gives a picture its path line as content when the model can see, while the OCR tool is on", async () => {
    useToolStore.setState({ states: { read_text_from_image: "on" } });
    loadModelCapabilities.mockResolvedValue([visionEntry("works")]);
    expect(await historyOptionsFor(SESSION, "omni")).toEqual({
      pathLinesFor: IMAGE_LINES,
      asReference: NONE,
    });
  });

  it("sends a picture as its reference line only when the model cannot see, while the OCR tool is on", async () => {
    useToolStore.setState({ states: { read_text_from_image: "on" } });
    loadModelCapabilities.mockResolvedValue([visionEntry("rejected")]);
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({
      pathLinesFor: IMAGE_LINES,
      asReference: IMAGE_LINES,
    });
  });

  it("gives both kinds a path line when both tools are on", async () => {
    useToolStore.setState({ states: { transcribe_audio: "on", read_text_from_image: "ask" } });
    loadModelCapabilities.mockResolvedValue([entry("works"), visionEntry("works")]);
    expect(await historyOptionsFor(SESSION, "omni")).toEqual({
      pathLinesFor: new Set(["image", "audio"]),
      asReference: NONE,
    });
  });

  it("gives no picture path line for a chat that has the OCR tool switched off", async () => {
    useToolStore.setState({
      states: { read_text_from_image: "on" },
      chatDisabled: { [SESSION]: ["read_text_from_image"] },
    });
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({});
  });

  it("reads the Dispatch states for a Dispatch conversation", async () => {
    useToolStore.setState({
      states: { read_text_from_image: "off" },
      dispatchStates: { read_text_from_image: "on" },
    });
    loadModelCapabilities.mockResolvedValue([visionEntry("works")]);
    expect(await historyOptionsFor(SESSION, "omni", "dispatch")).toEqual({
      pathLinesFor: IMAGE_LINES,
      asReference: NONE,
    });
  });

  it("leaves a Dispatch conversation's OCR off when only the chat has it on, its default being off", async () => {
    useToolStore.setState({ states: { read_text_from_image: "on" }, dispatchStates: {} });
    expect(await historyOptionsFor(SESSION, "qwen", "dispatch")).toEqual({});
  });

  it("ignores the Dispatch states in a chat", async () => {
    useToolStore.setState({
      states: { read_text_from_image: "off" },
      dispatchStates: { read_text_from_image: "on" },
    });
    expect(await historyOptionsFor(SESSION, "qwen")).toEqual({});
  });
});

describe("checkTranscribeInput with a bare file name", () => {
  beforeEach(() => {
    checkToolInputFile.mockReset();
  });

  it("accepts the name of a WAV file of the conversation, under its stored path", async () => {
    const result = await checkTranscribeInput("MEETING.wav", conversation);
    expect(result).toEqual({ ok: true, path: "C:/in/meeting.wav" });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("still refuses a bare name that is not WAV", async () => {
    const result = await checkTranscribeInput("meeting.mp3", conversation);
    expect(result.ok).toBe(false);
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });
});
