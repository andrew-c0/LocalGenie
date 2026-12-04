import { describe, expect, it } from "vitest";
import { VOICE_CONSTRAINTS } from "./microphone";

describe("VOICE_CONSTRAINTS", () => {
  it("asks for mono and leaves the device processing at its default", () => {
    expect(VOICE_CONSTRAINTS).toEqual({ channelCount: 1 });
  });

  it("uses no exact constraints, so an unsupported one is ignored", () => {
    for (const value of Object.values(VOICE_CONSTRAINTS)) {
      expect(typeof value).not.toBe("object");
    }
  });
});
