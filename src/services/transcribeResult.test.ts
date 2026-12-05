import { describe, expect, it } from "vitest";
import type { PlaygroundSpeechDone } from "../types";
import { noSpeechFoundText } from "../utils/appToolText";
import { TOOL_TEXT } from "../utils/toolLoop";
import { transcribeResult } from "./playgroundToolJobs";

const AUDIO = "C:/clips/meeting.wav";
const BIG_BUDGET = 8000;

function done(partial: Partial<PlaygroundSpeechDone>): PlaygroundSpeechDone {
  return { jobId: "job-1", kind: "stt", status: "ok", ...partial };
}

describe("transcribeResult", () => {
  it("gives the transcript under a line that names the file, and shows the clip", () => {
    const result = transcribeResult(done({ text: "Hello there." }), AUDIO, "job-1", BIG_BUDGET);
    expect(result.status).toBe("ok");
    expect(result.content).toBe("Transcript of meeting.wav:\nHello there.");
    expect(result.truncated).toBe(false);
    expect(result.displayAttachments).toEqual([
      { id: "job-1", kind: "audio", name: "meeting.wav", size: 0, path: AUDIO },
    ]);
  });

  it("trims the transcript's surrounding space", () => {
    const result = transcribeResult(done({ text: "  Hi.  \n" }), AUDIO, "job-1", BIG_BUDGET);
    expect(result.content).toBe("Transcript of meeting.wav:\nHi.");
  });

  it("says no speech was found when the transcript is empty", () => {
    const result = transcribeResult(done({ text: "   " }), AUDIO, "job-1", BIG_BUDGET);
    expect(result).toMatchObject({ status: "ok", content: noSpeechFoundText("meeting.wav") });
  });

  it("cuts a long transcript to the budget, marks it truncated, and keeps the line", () => {
    const result = transcribeResult(done({ text: "x".repeat(20) }), AUDIO, "job-1", 5);
    expect(result.content).toBe(
      "Transcript of meeting.wav:\nxxxxx\n[truncated: showing 5 of 20 characters]",
    );
    expect(result.truncated).toBe(true);
  });

  it("reports a cancelled job as cancelled, with no transcript", () => {
    const result = transcribeResult(done({ status: "cancelled" }), AUDIO, "job-1", BIG_BUDGET);
    expect(result).toEqual({ status: "cancelled", content: TOOL_TEXT.cancelled });
  });

  it("reports a failed job with its reason", () => {
    const result = transcribeResult(
      done({ status: "error", error: "the model file is missing" }),
      AUDIO,
      "job-1",
      BIG_BUDGET,
    );
    expect(result).toEqual({
      status: "error",
      content: "Transcribing the audio failed: the model file is missing",
    });
  });

  it("says no transcript was made when a failed job gives no reason", () => {
    const result = transcribeResult(
      done({ status: "error", error: null }),
      AUDIO,
      "job-1",
      BIG_BUDGET,
    );
    expect(result.content).toBe("Transcribing the audio failed: no transcript was made.");
  });
});
