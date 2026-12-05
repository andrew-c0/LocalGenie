import { beforeEach, describe, expect, it, vi } from "vitest";

const readAttachment = vi.fn();
const revealAttachment = vi.fn();
vi.mock("./attachments", () => ({
  readAttachment: (path: string) => readAttachment(path),
  revealAttachment: (path: string) => revealAttachment(path),
}));

const readImage = vi.fn();
const readAudio = vi.fn();
const revealImage = vi.fn();
const revealAudio = vi.fn();
vi.mock("./playground", () => ({
  readImage: (path: string) => readImage(path),
  readAudio: (path: string) => readAudio(path),
  revealImage: (path: string) => revealImage(path),
  revealAudio: (path: string) => revealAudio(path),
}));

import type { AttachmentFile } from "../types";
import {
  NO_ATTACHMENT_DATA_MESSAGE,
  readToolAudio,
  readToolImage,
  revealToolAudio,
  revealToolImage,
} from "./toolResultFiles";

const PATH = "C:/Users/me/Downloads/ocr-1.png";

/** An attachment as `readAttachment` returns it for a picked file. */
function picked(partial: Partial<AttachmentFile>): AttachmentFile {
  return {
    kind: "image",
    name: "ocr-1.png",
    size: 4,
    path: PATH,
    mime: "image/png",
    data: "iVBORw==",
    text: null,
    ...partial,
  };
}

describe("readToolImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the Playground reader when it accepts the path", async () => {
    readImage.mockResolvedValue("data:image/png;base64,SAVED");

    await expect(readToolImage(PATH)).resolves.toBe("data:image/png;base64,SAVED");
    expect(readAttachment).not.toHaveBeenCalled();
  });

  it("falls back to the attachment reader when the Playground refuses the path", async () => {
    readImage.mockRejectedValue(new Error("not in an images folder"));
    readAttachment.mockResolvedValue(picked({}));

    await expect(readToolImage(PATH)).resolves.toBe("data:image/png;base64,iVBORw==");
    expect(readAttachment).toHaveBeenCalledWith(PATH);
  });

  it("uses the MIME type the attachment reader reports", async () => {
    readImage.mockRejectedValue(new Error("refused"));
    readAttachment.mockResolvedValue(picked({ mime: "image/jpeg", data: "/9j/" }));

    await expect(readToolImage(PATH)).resolves.toBe("data:image/jpeg;base64,/9j/");
  });

  it("rejects with the attachment reader's error when both readers fail", async () => {
    readImage.mockRejectedValue(new Error("not in an images folder"));
    readAttachment.mockRejectedValue(new Error("cannot read file: no such file"));

    await expect(readToolImage(PATH)).rejects.toThrow("cannot read file: no such file");
  });

  it("rejects when the attachment has no data to show", async () => {
    readImage.mockRejectedValue(new Error("refused"));
    readAttachment.mockResolvedValue(picked({ data: null }));

    await expect(readToolImage(PATH)).rejects.toThrow(NO_ATTACHMENT_DATA_MESSAGE);
  });
});

describe("readToolAudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the Playground reader when it accepts the path", async () => {
    readAudio.mockResolvedValue("data:audio/wav;base64,SAVED");

    await expect(readToolAudio("C:/clips/take.wav")).resolves.toBe("data:audio/wav;base64,SAVED");
    expect(readAttachment).not.toHaveBeenCalled();
  });

  it("falls back to the attachment reader for an input clip outside the Playground folders", async () => {
    readAudio.mockRejectedValue(new Error("not in an audio folder"));
    readAttachment.mockResolvedValue(
      picked({ kind: "audio", name: "take.wav", mime: "audio/wav", data: "UklGRg==" }),
    );

    await expect(readToolAudio("C:/clips/take.wav")).resolves.toBe(
      "data:audio/wav;base64,UklGRg==",
    );
  });

  it("rejects with the attachment reader's error when both readers fail", async () => {
    readAudio.mockRejectedValue(new Error("not in an audio folder"));
    readAttachment.mockRejectedValue(new Error("Only images (png, jpg, webp) can be attached."));

    await expect(readToolAudio("C:/clips/take.xyz")).rejects.toThrow(
      "Only images (png, jpg, webp) can be attached.",
    );
  });
});

describe("revealToolImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the folder through the Playground when it accepts the path", async () => {
    revealImage.mockResolvedValue(undefined);

    await revealToolImage(PATH);

    expect(revealImage).toHaveBeenCalledWith(PATH);
    expect(revealAttachment).not.toHaveBeenCalled();
  });

  it("falls back to the attachment reveal when the Playground refuses the path", async () => {
    revealImage.mockRejectedValue(new Error("not in an images folder"));
    revealAttachment.mockResolvedValue(undefined);

    await revealToolImage(PATH);

    expect(revealAttachment).toHaveBeenCalledWith(PATH);
  });

  it("rejects with the attachment reveal's error when both fail", async () => {
    revealImage.mockRejectedValue(new Error("not in an images folder"));
    revealAttachment.mockRejectedValue(new Error("is no longer at this path"));

    await expect(revealToolImage(PATH)).rejects.toThrow("is no longer at this path");
  });
});

describe("revealToolAudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the folder through the Playground when it accepts the path", async () => {
    revealAudio.mockResolvedValue(undefined);

    await revealToolAudio("C:/clips/take.wav");

    expect(revealAudio).toHaveBeenCalledWith("C:/clips/take.wav");
    expect(revealAttachment).not.toHaveBeenCalled();
  });

  it("falls back to the attachment reveal when the Playground refuses the path", async () => {
    revealAudio.mockRejectedValue(new Error("not in an audio folder"));
    revealAttachment.mockResolvedValue(undefined);

    await revealToolAudio("C:/clips/take.wav");

    expect(revealAttachment).toHaveBeenCalledWith("C:/clips/take.wav");
  });
});
