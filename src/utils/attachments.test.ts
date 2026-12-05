import { describe, expect, it } from "vitest";
import type { AttachmentKind, CapabilityEntry, CapabilityKey } from "../types";
import {
  attachedPathLine,
  attachmentGate,
  modelTakes,
  type PendingAttachment,
  referenceKindsFor,
  refusalOf,
  sendRefusals,
  shortFileName,
  userMessageContent,
} from "./attachments";
import { NOT_PICTURE_TEXT } from "./toolInputFile";
import { NOT_WAV_TEXT } from "./transcribeInput";

const NO_READER = new Set<AttachmentKind>();
const AUDIO_READ = new Set<AttachmentKind>(["audio"]);
const IMAGE_READ = new Set<AttachmentKind>(["image"]);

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

describe("attachmentGate with a reader tool on", () => {
  const rejectedAudio = [entry("audio", "rejected")];
  const rejectedVision = [entry("vision", "rejected")];

  it("allows audio the model cannot take, since it goes as a path", () => {
    expect(attachmentGate("audio", rejectedAudio, AUDIO_READ)).toEqual({ allowed: true });
    expect(attachmentGate("audio", null, AUDIO_READ)).toEqual({ allowed: true });
  });

  it("keeps refusing audio the model cannot take while transcription is off", () => {
    expect(attachmentGate("audio", rejectedAudio, NO_READER).allowed).toBe(false);
  });

  it("leaves images alone while only the audio reader is on", () => {
    expect(attachmentGate("image", rejectedAudio, AUDIO_READ).allowed).toBe(false);
  });

  it("allows a picture the model cannot see while the OCR tool is on", () => {
    expect(attachmentGate("image", rejectedVision, IMAGE_READ)).toEqual({ allowed: true });
    expect(attachmentGate("image", null, IMAGE_READ)).toEqual({ allowed: true });
  });

  it("refuses a picture the model cannot see while the OCR tool is off", () => {
    expect(attachmentGate("image", rejectedVision, NO_READER).allowed).toBe(false);
    expect(attachmentGate("image", null, NO_READER).allowed).toBe(false);
  });
});

describe("modelTakes and referenceKindsFor", () => {
  it("takes a kind as content only when its scan confirms the capability", () => {
    expect(modelTakes("image", [entry("vision", "works")])).toBe(true);
    expect(modelTakes("image", [entry("vision", "rejected")])).toBe(false);
    expect(modelTakes("image", null)).toBe(false);
    expect(modelTakes("text", null)).toBe(true);
  });

  it("sends a readable kind the model cannot take as a reference, and no other", () => {
    const readable = new Set<AttachmentKind>(["image", "audio"]);
    const entries = [entry("vision", "works"), entry("audio", "rejected")];
    expect(referenceKindsFor(readable, entries)).toEqual(new Set(["audio"]));
    expect(referenceKindsFor(IMAGE_READ, null)).toEqual(new Set(["image"]));
    expect(referenceKindsFor(NO_READER, null)).toEqual(new Set());
  });
});

describe("refusalOf", () => {
  const rejectedAudio = [entry("audio", "rejected")];
  const takesAudio = [entry("audio", "works")];
  const wav = { kind: "audio" as const, name: "meeting.WAV" };
  const mp3 = { kind: "audio" as const, name: "meeting.mp3" };

  it("lets a WAV clip through to a model that cannot take audio, as a path", () => {
    expect(refusalOf(wav, rejectedAudio, AUDIO_READ)).toBeNull();
  });

  it("refuses a non-WAV clip to a model that cannot take audio, with the WAV reason", () => {
    expect(refusalOf(mp3, rejectedAudio, AUDIO_READ)).toBe(NOT_WAV_TEXT);
  });

  it("sends any audio the model takes as it is, WAV or not", () => {
    expect(refusalOf(mp3, takesAudio, AUDIO_READ)).toBeNull();
    expect(refusalOf(mp3, takesAudio, NO_READER)).toBeNull();
  });

  it("keeps the scan reason for audio while transcription is off", () => {
    expect(refusalOf(wav, rejectedAudio, NO_READER)).toMatch(/scan/);
  });

  it("refuses an image the model cannot see while the OCR tool is off, with the gate's reason", () => {
    expect(refusalOf({ kind: "image", name: "a.png" }, null, NO_READER)).toMatch(/not loaded/);
  });

  it("lets a PNG or JPG picture through to a model that cannot see, while the OCR tool is on", () => {
    expect(refusalOf({ kind: "image", name: "a.PNG" }, null, IMAGE_READ)).toBeNull();
    expect(refusalOf({ kind: "image", name: "b.jpeg" }, null, IMAGE_READ)).toBeNull();
    expect(refusalOf({ kind: "image", name: "c.jpg" }, [], IMAGE_READ)).toBeNull();
  });

  it("refuses any other picture type to a model that cannot see, with the PNG or JPG reason", () => {
    expect(refusalOf({ kind: "image", name: "d.gif" }, null, IMAGE_READ)).toBe(NOT_PICTURE_TEXT);
    expect(refusalOf({ kind: "image", name: "e.webp" }, null, IMAGE_READ)).toBe(NOT_PICTURE_TEXT);
  });

  it("sends a picture the model can see as it is, whatever its type, while the OCR tool is on", () => {
    expect(
      refusalOf({ kind: "image", name: "f.webp" }, [entry("vision", "works")], IMAGE_READ),
    ).toBeNull();
  });

  it("allows text files always", () => {
    expect(refusalOf({ kind: "text", name: "notes.md" }, null, NO_READER)).toBeNull();
  });
});

describe("sendRefusals", () => {
  it("lists each distinct reason once", () => {
    const files = [
      { kind: "audio" as const, name: "a.mp3" },
      { kind: "audio" as const, name: "b.ogg" },
      { kind: "audio" as const, name: "c.wav" },
    ];
    expect(sendRefusals(files, [entry("audio", "rejected")], AUDIO_READ)).toEqual([NOT_WAV_TEXT]);
  });

  it("is empty when every file may be sent", () => {
    const files = [{ kind: "text" as const, name: "notes.md" }];
    expect(sendRefusals(files, null, NO_READER)).toEqual([]);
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
    const asReference = new Set<AttachmentKind>(["audio"]);
    expect(userMessageContent("Listen", [clip], { asReference })).toBe(
      "Listen\n\n[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
    expect(userMessageContent("", [clip], { asReference })).toBe(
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
        text: "Read it\n\n[Attached image: ocr-1.png, shown here, saved at C:\\in\\ocr-1.png. You can already see it; use this path only for a tool that needs the file, such as read_text_from_image.]",
      },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("adds the audio path line beside the audio when the transcribe tool is on", () => {
    const clip = file({
      kind: "audio",
      name: "a.wav",
      path: "C:/in/a.wav",
      mime: "audio/wav",
      data: "AAAA",
    });
    expect(userMessageContent("Listen", [clip], { pathLinesFor: new Set(["audio"]) })).toEqual([
      {
        type: "text",
        text: "Listen\n\n[Attached audio: a.wav, heard here, saved at C:/in/a.wav. You can already hear it; use this path only for a tool that needs the file, such as transcribe_audio.]",
      },
      { type: "input_audio", input_audio: { data: "AAAA", format: "wav" } },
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
    expect(
      userMessageContent("Listen", [clip], { pathLinesFor: new Set<AttachmentKind>(["audio"]) }),
    ).toEqual([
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
      asReference: new Set<AttachmentKind>(["audio"]),
      pathLinesFor: new Set<AttachmentKind>(["audio"]),
    });
    expect(text).toBe(
      "Listen\n\n[Attached audio: a.wav at C:/in/a.wav. Call transcribe_audio with this path to read it.]",
    );
  });

  it("sends a picture the model cannot see as its reference line only, with no image part", () => {
    const picture = file({
      kind: "image",
      name: "ocr-1.png",
      path: "C:\\in\\ocr-1.png",
      mime: "image/png",
      data: "AAAA",
    });
    expect(
      userMessageContent("Read it", [picture], {
        asReference: new Set<AttachmentKind>(["image"]),
        pathLinesFor: new Set<AttachmentKind>(["image"]),
      }),
    ).toBe(
      "Read it\n\n[Attached image: ocr-1.png at C:\\in\\ocr-1.png. Call read_text_from_image with this path to read its text.]",
    );
  });

  it("keeps a picture the model can see as an image part with its path line, unchanged", () => {
    const picture = file({
      kind: "image",
      name: "ocr-1.png",
      path: "C:/in/ocr-1.png",
      mime: "image/png",
      data: "AAAA",
    });
    expect(
      userMessageContent("Read it", [picture], {
        pathLinesFor: new Set<AttachmentKind>(["image"]),
      }),
    ).toEqual([
      { type: "text", text: `Read it\n\n${attachedPathLine(picture)}` },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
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
