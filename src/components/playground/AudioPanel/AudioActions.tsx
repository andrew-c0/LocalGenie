import { Button } from "@fluentui/react-components";
import type { AudioTask, EnhanceKind } from "../../../types";
import {
  AUDIO_USE_AS_INPUT_LABEL,
  audioActionLabel,
  COPY_TRANSCRIPT_LABEL,
  NO_RESULT_YET_REASON,
} from "../../../utils/audioText";
import { resultActionReason, SHOW_IN_FOLDER_LABEL } from "../../../utils/playgroundText";
import { RunButton } from "../RunButton/RunButton";

interface AudioActionsProps {
  task: AudioTask;
  enhanceKind: EnhanceKind;
  /** The file the finished job saved, or null. */
  savedPath: string | null;
  /** The transcript of the finished transcription, or an empty string. */
  transcript: string;
  jobRunning: boolean;
  /** Why the task's run is off. Null when it can run. */
  blockedReason: string | null;
  onRun: () => void;
  onCancel: () => void;
  onReveal: (path: string) => void;
  onCopy: (text: string) => void;
  /** Takes the saved speech as the input clip of the transcribe task. */
  onUseAsInput: (path: string) => void;
}

/**
 * The composer's button row for the Audio tool. Left to right: the task's secondary actions, then the primary action,
 * which becomes Cancel while the job runs. A secondary action is shown only once it can be used: Copy after a
 * transcript, Show in folder and Use as input after a saved file, and never while a job runs.
 */
export function AudioActions({
  task,
  enhanceKind,
  savedPath,
  transcript,
  jobRunning,
  blockedReason,
  onRun,
  onCancel,
  onReveal,
  onCopy,
  onUseAsInput,
}: AudioActionsProps) {
  const canCopy = resultActionReason(jobRunning, transcript !== "", NO_RESULT_YET_REASON) === null;
  const canUseFile =
    resultActionReason(jobRunning, savedPath !== null, NO_RESULT_YET_REASON) === null;

  return (
    <>
      {task === "transcribe" && canCopy && (
        <Button appearance="secondary" onClick={() => onCopy(transcript)}>
          {COPY_TRANSCRIPT_LABEL}
        </Button>
      )}
      {task !== "transcribe" && canUseFile && savedPath !== null && (
        <Button appearance="secondary" onClick={() => onReveal(savedPath)}>
          {SHOW_IN_FOLDER_LABEL}
        </Button>
      )}
      {task === "speak" && canUseFile && savedPath !== null && (
        <Button appearance="secondary" onClick={() => onUseAsInput(savedPath)}>
          {AUDIO_USE_AS_INPUT_LABEL}
        </Button>
      )}
      <RunButton
        label={audioActionLabel(task, enhanceKind)}
        blockedReason={blockedReason}
        running={jobRunning}
        onRun={onRun}
        onCancel={onCancel}
      />
    </>
  );
}
