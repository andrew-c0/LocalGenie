import { describe, expect, it } from "vitest";
import type { CapabilityEntry, CapabilityKey } from "../types";
import {
  attachedPathLine,
  attachmentGate,
  type PendingAttachment,
  refusalOf,
  sendRefusals,
  shortFileName,
  userMessageContent,
} from "./attachments";
import { NOT_WAV_TEXT } from "./transcribeInput";

function entry(
  key: CapabilityKey,
  status: CapabilityEntry["status"],
  stale = false,
): CapabilityEntry {
  return { key, status, detail: null, probedAt: 1, stale };
}

function file(
  partial: Partial<PendingAttachment> & Pick<PendingAttachment, "kind">,
): PendingAttachment {
  return {
    id: "f1",
    path: "/files/file",
    name: "file",
    size: 1,
    mime: null,
    data: null,
    text: null,
    ...partial,
  };
}

describe("attachmentGate", () => {
  const scanned = [entry("vision", "works"), entry("audio", "rejected")];

  it("always allows text files", () => {
    expect(attachmentGate("text", null).allowed).toBe(true);
    expect(attachmentGate("text", [])).toEqual({ allowed: true });
  });

  it("allows an image only when vision is confirmed as works", () => {
    expect(attachmentGate("image", scanned).allowed).toBe(true);
    expect(attachmentGate("image", [entry("vision", "accepted")]).allowed).toBe(false);
    expect(attachmentGate("image", [entry("vision", "works", true)]).allowed).toBe(false);
    expect(attachmentGate("image", []).allowed).toBe(false);
  });

  it("refuses audio when the scan rejected it", () => {
    const gate = attachmentGate("audio", scanned);
    expect(gate.allowed).toBe(false);
    expect(gate.reason).toMatch(/scan/);
  });

  it("refuses media while the model's results are not loaded", () => {
    expect(attachmentGate("image", null).allowed).toBe(false);
  });
});

describe("attachmentGate with transcription on", () => {
  const rejectedAudio = [entry("audio", "rejected")];

  it("allows audio the model cannot take, since it goes as a path", () => {
    expect(attachmentGate("audio", rejectedAudio, true)).toEqual({ allowed: true });
    expect(attachmentGate("audio", null, true)).toEqual({ allowed: true });
  });

  it("keeps refusing audio the model cannot take while transcription is off", () => {
    expect(attachmentGate("audio", rejectedAudio, false).allowed).toBe(false);
  });

  it("leaves images alone", () => {
    expect(attachmentGate("image", rejectedAudio, true).allowed).toBe(false);
  });
});

describe("refusalOf", () => {
  const rejectedAudio = [entry("audio", "rejected")];
  const takesAudio = [entry("audio", "works")];
  const wav = { kind: "audio" as const, name: "meeting.WAV" };
  const mp3 = { kind: "audio" as const, name: "meeting.mp3" };

  it("lets a WAV clip through to a model that cannot take audio, as a path", () => {
    expect(refusalOf(wav, rejectedAudio, true)).toBeNull();
  });

  it("refuses a non-WAV clip to a model that cannot take audio, with the WAV reason", () => {
    expect(refusalOf(mp3, rejectedAudio, true)).toBe(NOT_WAV_TEXT);
  });

  it("sends any audio the model takes as it is, WAV or not", () => {
    expect(refusalOf(mp3, takesAudio, true)).toBeNull();
    expect(refusalOf(mp3, takesAudio, false)).toBeNull();
  });

  it("keeps the scan reason for audio while transcription is off", () => {
    expect(refusalOf(wav, rejectedAudio, false)).toMatch(/scan/);
  });

  it("refuses an image the model cannot see, with the gate's reason", () => {
    expect(refusalOf({ kind: "image", name: "a.png" }, null, true)).toMatch(/not loaded/);
  });

  it("allows text files always", () => {
    expect(refusalOf({ kind: "text", name: "notes.md" }, null, false)).toBeNull();
  });
});

describe("sendRefusals", () => {
  it("lists each distinct reason once", () => {
    const files = [
      { kind: "audio" as const, name: "a.mp3" },
      { kind: "audio" as const, name: "b.ogg" },
      { kind: "audio" as const, name: "c.wav" },
    ];
    expect(sendRefusals(files, [entry("audio", "rejected")], true)).toEqual([NOT_WAV_TEXT]);
  });

  it("is empty when every file may be sent", () => {
    const files = [{ kind: "text" as const, name: "notes.md" }];
    expect(sendRefusals(files, null, false)).toEqual([]);
  });
});

describe("userMessageContent", () => {
  it("stays a plain string for text-only messages", () => {
    expect(userMessageContent("hello", [])).toBe("hello");
  });

  it("inlines a text file with the file delimiters", () => {
    const notes = file({ kind: "text", name: "notes.md", text: "# Notes\nBe brief." });
    expect(userMessageContent("Summarise", [notes])).toBe(
      "Summarise\n\n--- file: notes.md ---\n# Notes\nBe brief.\n--- end of file ---",
    );
  });

  it("returns content parts when an image is attached", () => {
    const image = file({ kind: "image", mime: "image/png", data: "AAAA" });
    expect(userMessageContent("What is this?", [image])).toEqual([
      { type: "text", text: "What is this?" },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("omits the text part when the message has only media", () => {
    const clip = file({ kind: "audio", mime: "audio/wav", data: "BBBB" });
    expect(userMessageContent("", [clip])).toEqual([
      { type: "input_audio", input_audio: { data: "BBBB", format: "wav" } },
    ]);
  });

  it("sends a clip as a line with its path when audio goes as a reference", () => {
    const clip = file({
      kind: "audio",
      name: "a.wav",
      path: "C:/in/a.wav",
      mime: "audio/wav",
      data: "BBBB",
    });
    expect(userMessageContent("Listen", [clip], { audioAsReference: true })).toBe(
      "Listen\n\n[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
    expect(userMessageContent("", [clip], { audioAsReference: true })).toBe(
      "[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
  });

  it("adds a path line beside the picture, when the OCR tool is on", () => {
    const image = file({
      kind: "image",
      name: "ocr-1.png",
      path: "C:\\in\\ocr-1.png",
      mime: "image/png",
      data: "AAAA",
    });
    expect(userMessageContent("Read it", [image], { pathLinesFor: new Set(["image"]) })).toEqual([
      {
        type: "text",
        text: "Read it\n\n[Attached image: ocr-1.png at C:\\in\\ocr-1.png. Tools that read files can use this path.]",
      },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("adds no path line for a picture while the OCR tool is off", () => {
    const image = file({
      kind: "image",
      name: "ocr-1.png",
      path: "C:/in/ocr-1.png",
      mime: "image/png",
      data: "AAAA",
    });
    expect(userMessageContent("Read it", [image], {})).toEqual([
      { type: "text", text: "Read it" },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("adds a path line beside audio a model takes as audio, when transcription is on", () => {
    const clip = file({
      kind: "audio",
      name: "a.wav",
      path: "C:/in/a.wav",
      mime: "audio/wav",
      data: "BBBB",
    });
    expect(userMessageContent("Listen", [clip], { pathLinesFor: new Set(["audio"]) })).toEqual([
      { type: "text", text: `Listen\n\n${attachedPathLine(clip)}` },
      { type: "input_audio", input_audio: { data: "BBBB", format: "wav" } },
    ]);
  });

  it("gives audio sent as a reference one line only, not a second path line", () => {
    const clip = file({
      kind: "audio",
      name: "a.wav",
      path: "C:/in/a.wav",
      mime: "audio/wav",
      data: "BBBB",
    });
    const text = userMessageContent("Listen", [clip], {
      audioAsReference: true,
      pathLinesFor: new Set(["audio"]),
    });
    expect(text).toBe(
      "Listen\n\n[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
  });

  it("adds no path line for a file without a path", () => {
    const image = file({ kind: "image", name: "p.png", path: "", mime: "image/png", data: "AAAA" });
    expect(userMessageContent("", [image], { pathLinesFor: new Set(["image"]) })).toEqual([
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("still sends the clip as audio when audio is not a reference", () => {
    const clip = file({ kind: "audio", mime: "audio/wav", data: "BBBB" });
    expect(userMessageContent("", [clip], {})).toEqual([
      { type: "input_audio", input_audio: { data: "BBBB", format: "wav" } },
    ]);
  });

  it("sends mp3 clips as mp3", () => {
    const clip = file({ kind: "audio", mime: "audio/mpeg", data: "CCCC" });
    expect(userMessageContent("", [clip])).toEqual([
      { type: "input_audio", input_audio: { data: "CCCC", format: "mp3" } },
    ]);
  });

  it("puts inlined text ahead of the media parts", () => {
    const notes = file({ kind: "text", name: "a.txt", text: "context", id: "t" });
    const image = file({ kind: "image", mime: "image/webp", data: "DDDD", id: "i" });
    const content = userMessageContent("Describe", [notes, image]);
    expect(Array.isArray(content) && content[0]).toEqual({
      type: "text",
      text: "Describe\n\n--- file: a.txt ---\ncontext\n--- end of file ---",
    });
    expect(Array.isArray(content) && content[1]).toEqual({
      type: "image_url",
      image_url: { url: "data:image/webp;base64,DDDD" },
    });
  });
});

describe("shortFileName", () => {
  it("leaves a name of 30 characters or fewer alone", () => {
    expect(shortFileName("notes.md")).toBe("notes.md");
    const exact = `${"a".repeat(26)}.txt`;
    expect(exact).toHaveLength(30);
    expect(shortFileName(exact)).toBe(exact);
  });

  it("cuts a long name to 30 characters with dots and keeps the extension", () => {
    const short = shortFileName("a-very-long-recording-name-that-goes-on-and-on.wav");
    expect(short).toBe("a-very-long-recording-na...wav");
    expect(short).toHaveLength(30);
  });

  it("keeps the extension of a long name with a short extension", () => {
    const short = shortFileName(`${"x".repeat(40)}.mp3`);
    expect(short.endsWith("...mp3")).toBe(true);
    expect(short).toHaveLength(30);
  });

  it("cuts a long name with no extension to 30 characters ending in dots", () => {
    const short = shortFileName("q".repeat(50));
    expect(short).toBe(`${"q".repeat(27)}...`);
  });
});
