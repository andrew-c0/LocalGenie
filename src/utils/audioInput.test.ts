import { describe, expect, it } from "vitest";
import { audioDropOutcome, audioInputBlockedReason } from "./audioInput";
import {
  DROP_ONE_WAV_MESSAGE,
  NO_AUDIO_INPUT_MESSAGE,
  RECORDING_IN_PROGRESS_REASON,
  RECORDING_SAVING_REASON,
} from "./audioText";
import { JOB_RUNNING_REASON } from "./playgroundText";
import { NOT_WAV_MESSAGE } from "./speechText";

describe("audioDropOutcome", () => {
  it("does nothing for an empty drop", () => {
    expect(audioDropOutcome([], true)).toEqual({ kind: "none" });
  });

  it("accepts one WAV file on a task that takes audio", () => {
    expect(audioDropOutcome(["C:/clips/take 1.wav"], true)).toEqual({
      kind: "accept",
      path: "C:/clips/take 1.wav",
    });
  });

  it("refuses a file that is not a WAV", () => {
    expect(audioDropOutcome(["C:/clips/song.mp3"], true)).toEqual({
      kind: "reject",
      message: NOT_WAV_MESSAGE,
    });
  });

  it("refuses more than one file", () => {
    expect(audioDropOutcome(["a.wav", "b.wav"], true)).toEqual({
      kind: "reject",
      message: DROP_ONE_WAV_MESSAGE,
    });
  });

  it("refuses every drop on a task that takes no audio", () => {
    expect(audioDropOutcome(["a.wav"], false)).toEqual({
      kind: "reject",
      message: NO_AUDIO_INPUT_MESSAGE,
    });
  });
});

describe("audioInputBlockedReason", () => {
  const idle = { takesAudio: true, jobRunning: false, recording: false, saving: false };

  it("is null when the input can be chosen", () => {
    expect(audioInputBlockedReason(idle)).toBeNull();
  });

  it("says a job holds the input", () => {
    expect(audioInputBlockedReason({ ...idle, jobRunning: true })).toBe(JOB_RUNNING_REASON);
  });

  it("says a task without audio takes no input", () => {
    expect(audioInputBlockedReason({ ...idle, takesAudio: false })).toBe(NO_AUDIO_INPUT_MESSAGE);
  });

  it("holds the input while a recording runs or saves", () => {
    expect(audioInputBlockedReason({ ...idle, recording: true })).toBe(
      RECORDING_IN_PROGRESS_REASON,
    );
    expect(audioInputBlockedReason({ ...idle, saving: true })).toBe(RECORDING_SAVING_REASON);
  });

  it("gives the job's reason before the task's", () => {
    expect(audioInputBlockedReason({ ...idle, takesAudio: false, jobRunning: true })).toBe(
      JOB_RUNNING_REASON,
    );
  });
});
