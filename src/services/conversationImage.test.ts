import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachmentFile, AttachmentRef, Message } from "../types";
import { conversationImageResult } from "./conversationImage";

const readAttachment = vi.fn();
vi.mock("./attachments", () => ({
  readAttachment: (path: string) => readAttachment(path),
}));

const PICTURE_PATH = "C:\\chat\\photo.png";

function picture(path: string = PICTURE_PATH): AttachmentRef {
  return { id: "att-1", kind: "image", name: "photo.png", size: 2048, path };
}

/** A conversation whose prompt carries `attachments`. */
function chatWith(attachments: AttachmentRef[]): Message[] {
  return [
    {
      id: "user-1",
      role: "user",
      content: "Look at this",
      timestamp: 1,
      attachments,
    },
  ];
}

function readArgs(path: string): string {
  return JSON.stringify({ path });
}

const storedFile: AttachmentFile = {
  kind: "image",
  name: "photo.png",
  size: 2048,
  path: PICTURE_PATH,
  mime: "image/png",
  data: "DATA",
  text: null,
};

describe("conversationImageResult", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readAttachment.mockResolvedValue(storedFile);
  });

  it("passes over a call that is not read_image", async () => {
    const result = await conversationImageResult(
      "read_text_file",
      readArgs(PICTURE_PATH),
      chatWith([picture()]),
    );
    expect(result).toBeNull();
    expect(readAttachment).not.toHaveBeenCalled();
  });

  it("passes over arguments with no path", async () => {
    const messages = chatWith([picture()]);
    expect(await conversationImageResult("read_image", "{}", messages)).toBeNull();
    expect(await conversationImageResult("read_image", "not json", messages)).toBeNull();
    expect(await conversationImageResult("read_image", readArgs("   "), messages)).toBeNull();
    expect(readAttachment).not.toHaveBeenCalled();
  });

  it("passes over a path the conversation does not hold, so the backend checks it", async () => {
    const result = await conversationImageResult(
      "read_image",
      readArgs("C:\\other\\b.png"),
      chatWith([picture()]),
    );
    expect(result).toBeNull();
    expect(readAttachment).not.toHaveBeenCalled();
  });

  it("reads a conversation picture by its full path, from the stored path", async () => {
    const result = await conversationImageResult(
      "read_image",
      readArgs("c:/chat/PHOTO.png"),
      chatWith([picture()]),
    );
    expect(readAttachment).toHaveBeenCalledWith(PICTURE_PATH);
    expect(result).toEqual({
      ok: true,
      content: "Image photo.png, image/png, 2.0 KB. It is attached below.",
      truncated: false,
      durationMs: expect.any(Number),
      attachment: { path: PICTURE_PATH, name: "photo.png", mime: "image/png" },
    });
  });

  it("reads a conversation picture by its bare file name", async () => {
    const result = await conversationImageResult(
      "read_image",
      readArgs("photo.png"),
      chatWith([picture()]),
    );
    expect(readAttachment).toHaveBeenCalledWith(PICTURE_PATH);
    expect(result?.ok).toBe(true);
  });

  it("finds a picture a tool row displays, as well as an attachment", async () => {
    const messages: Message[] = [
      {
        id: "tool-1",
        role: "tool",
        kind: "tool",
        content: "Made it",
        timestamp: 2,
        toolRecord: {
          callId: "c1",
          name: "generate_image",
          arguments: "{}",
          status: "ok",
          approval: "auto",
          displayAttachments: [picture("C:\\made\\gen.png")],
        },
      },
    ];
    const result = await conversationImageResult("read_image", readArgs("gen.png"), messages);
    expect(readAttachment).toHaveBeenCalledWith("C:\\made\\gen.png");
    expect(result?.ok).toBe(true);
  });

  it("returns a failed result when the stored picture cannot be read", async () => {
    readAttachment.mockRejectedValue(new Error("The file is gone."));
    const result = await conversationImageResult(
      "read_image",
      readArgs(PICTURE_PATH),
      chatWith([picture()]),
    );
    expect(result).toEqual({
      ok: false,
      content: "The file is gone.",
      truncated: false,
      durationMs: expect.any(Number),
    });
  });

  it("returns a failed result when the picture has no MIME type", async () => {
    readAttachment.mockResolvedValue({ ...storedFile, mime: null });
    const result = await conversationImageResult(
      "read_image",
      readArgs(PICTURE_PATH),
      chatWith([picture()]),
    );
    expect(result).toMatchObject({ ok: false, content: "This picture could not be read." });
    expect(result?.attachment).toBeUndefined();
  });
});
