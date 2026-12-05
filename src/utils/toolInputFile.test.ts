import { describe, expect, it } from "vitest";
import type { AttachmentRef, Message } from "../types";
import {
  comparablePath,
  conversationFilePath,
  conversationFiles,
  hasExtension,
  inputTypeProblem,
  isBareFileName,
  PICTURE_INPUT_RULE,
} from "./toolInputFile";
import { WAV_INPUT_RULE } from "./transcribeInput";

function message(partial: Partial<Message> & Pick<Message, "id" | "role">): Message {
  return { content: "", timestamp: 1, ...partial };
}

function ref(
  kind: AttachmentRef["kind"],
  path: string | undefined,
  id = path ?? kind,
): AttachmentRef {
  return { id, kind, name: path?.split(/[\\/]/).pop() ?? "file", size: 1, path };
}

describe("hasExtension", () => {
  it("matches the extensions in any letter case, ignoring spaces around the name", () => {
    expect(hasExtension(" C:/a/Scan.PNG ", ["png", "jpg"])).toBe(true);
    expect(hasExtension("photo.jpeg", ["png", "jpg", "jpeg"])).toBe(true);
  });

  it("refuses another extension, no extension, and an extension in the middle of the name", () => {
    expect(hasExtension("scan.gif", ["png", "jpg"])).toBe(false);
    expect(hasExtension("png", ["png"])).toBe(false);
    expect(hasExtension("scan.png.gif", ["png"])).toBe(false);
  });
});

describe("inputTypeProblem", () => {
  it("is null for an allowed picture type", () => {
    expect(inputTypeProblem("C:/a/p.JPG", PICTURE_INPUT_RULE)).toBeNull();
  });

  it("names the path for a picture that is not PNG or JPG", () => {
    expect(inputTypeProblem(" C:/a/p.bmp ", PICTURE_INPUT_RULE)).toBe(
      "Only PNG or JPG pictures can be read. C:/a/p.bmp is not one.",
    );
  });

  it("uses the WAV rule's sentence for a file that is not WAV", () => {
    expect(inputTypeProblem("C:/a/clip.mp3", WAV_INPUT_RULE)).toBe(
      "Only WAV audio can be transcribed. C:/a/clip.mp3 is not a .wav file.",
    );
  });
});

describe("comparablePath", () => {
  it("reads / as a backslash, and ignores case and surrounding spaces", () => {
    expect(comparablePath(" C:/Work/Clip.WAV ")).toBe("c:\\work\\clip.wav");
    expect(comparablePath("c:\\work\\clip.wav")).toBe("c:\\work\\clip.wav");
  });
});

describe("conversationFiles", () => {
  const messages: Message[] = [
    message({
      id: "u1",
      role: "user",
      attachments: [ref("audio", "C:/in/a.wav"), ref("image", "C:/in/p.png")],
    }),
    message({
      id: "t1",
      role: "tool",
      kind: "tool",
      toolRecord: {
        callId: "c1",
        name: "generate_image",
        arguments: "{}",
        status: "ok",
        approval: "auto",
        displayAttachments: [ref("image", "C:/out/made.png"), ref("image", undefined, "x")],
      },
    }),
  ];

  it("takes the files of the kind, from the attachments and the tool rows, with a path", () => {
    expect(conversationFiles(messages, "image").map((file) => file.path)).toEqual([
      "C:/in/p.png",
      "C:/out/made.png",
    ]);
    expect(conversationFiles(messages, "audio").map((file) => file.path)).toEqual(["C:/in/a.wav"]);
  });
});

describe("conversationFilePath", () => {
  const messages: Message[] = [
    message({ id: "u1", role: "user", attachments: [ref("audio", "C:/Clips/Meeting.wav")] }),
    message({ id: "u2", role: "user", attachments: [ref("image", "C:/Pics/Board.PNG")] }),
  ];

  it("returns the stored path when the path names a file of that kind, whatever its case or slashes", () => {
    expect(conversationFilePath("c:\\clips\\meeting.WAV", messages, "audio")).toBe(
      "C:/Clips/Meeting.wav",
    );
    expect(conversationFilePath("c:/pics/board.png", messages, "image")).toBe("C:/Pics/Board.PNG");
  });

  it("is null when no file of the kind in the conversation has that path", () => {
    expect(conversationFilePath("C:/Clips/Other.wav", messages, "audio")).toBeNull();
    expect(conversationFilePath("C:/Clips/Meeting.wav", [], "audio")).toBeNull();
  });

  it("does not match a file of another kind with the same path", () => {
    expect(conversationFilePath("C:/Clips/Meeting.wav", messages, "image")).toBeNull();
  });
});

describe("isBareFileName", () => {
  it("is true for a name with no folder, and false for a path", () => {
    expect(isBareFileName(" ocr-1.png ")).toBe(true);
    expect(isBareFileName("C:\\in\\ocr-1.png")).toBe(false);
    expect(isBareFileName("in/ocr-1.png")).toBe(false);
  });
});

describe("conversationFilePath with a bare file name", () => {
  const named = (name: string, path: string): AttachmentRef => ({
    id: path,
    kind: "image",
    name,
    size: 1,
    path,
  });

  it("returns the stored path of the one file with that name, whatever its case", () => {
    const messages = [
      message({ id: "u1", role: "user", attachments: [named("ocr-1.png", "C:/in/ocr-1.png")] }),
    ];
    expect(conversationFilePath("OCR-1.PNG", messages, "image")).toBe("C:/in/ocr-1.png");
  });

  it("matches the last part of the stored path as well as the name", () => {
    const messages = [
      message({ id: "u1", role: "user", attachments: [named("Scan", "C:/in/board.png")] }),
    ];
    expect(conversationFilePath("board.png", messages, "image")).toBe("C:/in/board.png");
  });

  it("uses the latest file when several share the name", () => {
    const messages = [
      message({ id: "u1", role: "user", attachments: [named("ocr.png", "C:/old/ocr.png")] }),
      message({ id: "u2", role: "user", attachments: [named("ocr.png", "C:/new/ocr.png")] }),
    ];
    expect(conversationFilePath("ocr.png", messages, "image")).toBe("C:/new/ocr.png");
  });

  it("is null for a file of another kind with that name, or a name the conversation does not hold", () => {
    const messages = [
      message({ id: "u1", role: "user", attachments: [named("ocr.png", "C:/in/ocr.png")] }),
    ];
    expect(conversationFilePath("ocr.png", messages, "audio")).toBeNull();
    expect(conversationFilePath("other.png", messages, "image")).toBeNull();
    expect(conversationFilePath("ocr.png", [], "image")).toBeNull();
  });
});
