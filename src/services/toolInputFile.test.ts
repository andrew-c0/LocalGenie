import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachmentRef, Message } from "../types";
import { checkPictureInput } from "./toolInputFile";

const checkToolInputFile = vi.fn();
vi.mock("./tools", () => ({
  checkToolInputFile: (path: string) => checkToolInputFile(path),
}));

function picture(path: string): AttachmentRef {
  return { id: path, kind: "image", name: "p.png", size: 1, path };
}

const conversation: Message[] = [
  {
    id: "u1",
    role: "user",
    content: "Read this",
    timestamp: 1,
    attachments: [picture("C:/in/receipt.png")],
  },
  {
    id: "t1",
    role: "tool",
    content: "",
    timestamp: 2,
    kind: "tool",
    toolRecord: {
      callId: "c1",
      name: "generate_image",
      arguments: "{}",
      status: "ok",
      approval: "auto",
      displayAttachments: [picture("C:/out/made.png")],
    },
  },
];

describe("checkPictureInput", () => {
  beforeEach(() => {
    checkToolInputFile.mockReset();
  });

  it("refuses a file that is not PNG or JPG, without asking the backend", async () => {
    const result = await checkPictureInput("C:/in/receipt.gif", conversation);
    expect(result).toEqual({
      ok: false,
      error: "Only PNG or JPG pictures can be read. C:/in/receipt.gif is not one.",
    });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("accepts a picture of the conversation under its stored path, whatever its case", async () => {
    const result = await checkPictureInput("c:\\in\\RECEIPT.png", conversation);
    expect(result).toEqual({ ok: true, path: "C:/in/receipt.png" });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("accepts a picture a tool of the conversation made", async () => {
    const result = await checkPictureInput("C:/out/made.png", conversation);
    expect(result).toEqual({ ok: true, path: "C:/out/made.png" });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("asks the backend for any other picture, and reads the path it checked", async () => {
    checkToolInputFile.mockResolvedValue("C:/allowed/scan.jpg");
    const result = await checkPictureInput("  C:/allowed/scan.jpg ", conversation);
    expect(checkToolInputFile).toHaveBeenCalledWith("C:/allowed/scan.jpg");
    expect(result).toEqual({ ok: true, path: "C:/allowed/scan.jpg" });
  });

  it("returns the backend's reason when the picture is outside the allowed folders", async () => {
    checkToolInputFile.mockRejectedValue("Outside the allowed folders");
    const result = await checkPictureInput("C:/secret/scan.png", conversation);
    expect(result).toEqual({ ok: false, error: "Outside the allowed folders" });
  });
});

describe("checkPictureInput with a bare file name", () => {
  beforeEach(() => {
    checkToolInputFile.mockReset();
  });

  it("accepts the name of a picture of the conversation, under its stored path", async () => {
    const result = await checkPictureInput("receipt.png", conversation);
    expect(result).toEqual({ ok: true, path: "C:/in/receipt.png" });
    expect(checkToolInputFile).not.toHaveBeenCalled();
  });

  it("does not take the name of a file of another kind as a picture", async () => {
    const audioConversation: Message[] = [
      {
        id: "u2",
        role: "user",
        content: "Listen",
        timestamp: 3,
        attachments: [
          { id: "a1", kind: "audio", name: "meeting.wav", size: 1, path: "C:/in/meeting.wav" },
        ],
      },
    ];
    checkToolInputFile.mockResolvedValue("C:/allowed/meeting.png");
    const result = await checkPictureInput("meeting.png", audioConversation);
    expect(checkToolInputFile).toHaveBeenCalledWith("meeting.png");
    expect(result).toEqual({ ok: true, path: "C:/allowed/meeting.png" });
  });
});
