import {
  DROP_ONE_WAV_MESSAGE,
  NO_AUDIO_INPUT_MESSAGE,
  RECORDING_IN_PROGRESS_REASON,
  RECORDING_SAVING_REASON,
} from "./audioText";
import { classifyDrop, type DropOutcome } from "./fileDrop";
import { JOB_RUNNING_REASON } from "./playgroundText";
import { isWavPath } from "./speech";
import { NOT_WAV_MESSAGE } from "./speechText";

/**
 * What a drop of files on the Audio stage means: nothing, the one WAV file to use as the input clip, or a refusal with
 * its reason. A task that takes no audio refuses every drop.
 */
export function audioDropOutcome(paths: string[], takesAudio: boolean): DropOutcome {
  if (paths.length === 0) return { kind: "none" };
  if (!takesAudio) return { kind: "reject", message: NO_AUDIO_INPUT_MESSAGE };
  return classifyDrop(paths, isWavPath, {
    tooMany: DROP_ONE_WAV_MESSAGE,
    unsupported: NOT_WAV_MESSAGE,
  });
}

/** What holds the input controls (choose, record) off, in the order the user can fix it. Null when they can be used. */
export function audioInputBlockedReason(gate: {
  takesAudio: boolean;
  jobRunning: boolean;
  recording: boolean;
  saving: boolean;
}): string | null {
  if (gate.jobRunning) return JOB_RUNNING_REASON;
  if (!gate.takesAudio) return NO_AUDIO_INPUT_MESSAGE;
  if (gate.recording) return RECORDING_IN_PROGRESS_REASON;
  if (gate.saving) return RECORDING_SAVING_REASON;
  return null;
}
