import { describe, expect, it } from "vitest";
import type { AttachmentRef, ToolRecord } from "../types";
import { displayMediaOf } from "./toolMedia";

function ref(kind: AttachmentRef["kind"], id: string): AttachmentRef {
  return { id, kind, name: `${id}.file`, size: 1, path: `C:/out/${id}` };
}

function record(displayAttachments?: AttachmentRef[]): ToolRecord {
  return {
    callId: "call-1",
    name: "generate_image",
    arguments: "{}",
    status: "ok",
    approval: "auto",
    displayAttachments,
  };
}

describe("displayMediaOf", () => {
  it("is empty without a record", () => {
    expect(displayMediaOf(undefined)).toEqual([]);
  });

  it("is empty when the call made nothing to show", () => {
    expect(displayMediaOf(record())).toEqual([]);
    expect(displayMediaOf(record([]))).toEqual([]);
  });

  it("keeps pictures and speech clips in order", () => {
    const shown = displayMediaOf(record([ref("image", "a"), ref("audio", "b")]));
    expect(shown.map((file) => file.id)).toEqual(["a", "b"]);
  });

  it("drops text files, which are never shown this way", () => {
    const shown = displayMediaOf(record([ref("text", "notes"), ref("image", "pic")]));
    expect(shown.map((file) => file.id)).toEqual(["pic"]);
  });
});
