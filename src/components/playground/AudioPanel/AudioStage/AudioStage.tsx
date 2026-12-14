import type { AudioTask, SpeechAudioInput, SpeechJob, SpeechResult } from "../../../../types";
import { INPUT_LABEL_PREFIX } from "../../../../utils/audioText";
import { AudioWaveformPlayer } from "../../AudioWaveformPlayer/AudioWaveformPlayer";
import { readInputAudio } from "../../AudioWaveformPlayer/readInputAudio";
import { SpeechJobProgress } from "../../SpeechJobProgress/SpeechJobProgress";
import { StageEmpty } from "../../StageEmpty/StageEmpty";
import { EnhanceResult } from "../EnhanceResult";
import { SpeechOutput } from "../SpeechOutput";
import { TranscriptResult } from "../TranscriptResult";
import "./AudioStage.css";

interface AudioStageProps {
  task: AudioTask;
  /** The input clip the task takes, shown as a player. Null when there is none, or while a recording runs. */
  clip: SpeechAudioInput | null;
  /** Shown in the empty frame while the task has no input and no result. */
  emptyMessage: string;
  /** The running job of any task, or null. */
  job: SpeechJob | null;
  /** The finished job of the task's kind, or null. */
  result: SpeechResult | null;
  /** Takes a saved file as the input clip, and switches to the task given. */
  onUseAsInput: (path: string, next: AudioTask) => void;
}

/**
 * The Audio content area, top to bottom: the input clip's player, the running job, then the task's finished result
 * (transcript, generated audio, or the cleaned up or split files). It scrolls when the result is longer than the area.
 */
export function AudioStage({
  task,
  clip,
  emptyMessage,
  job,
  result,
  onUseAsInput,
}: AudioStageProps) {
  const isEmpty = clip === null && job === null && result === null;

  return (
    <div className="audio-stage">
      {clip && (
        <AudioWaveformPlayer
          path={clip.audioPath}
          label={`${INPUT_LABEL_PREFIX}${clip.audioName}`}
          read={readInputAudio}
        />
      )}
      {job && <SpeechJobProgress job={job} />}
      {result && task === "transcribe" && <TranscriptResult result={result} />}
      {result && task === "speak" && <SpeechOutput result={result} />}
      {result && task === "enhance" && (
        <EnhanceResult result={result} onUseAsInput={(path) => onUseAsInput(path, "enhance")} />
      )}
      {isEmpty && <StageEmpty message={emptyMessage} />}
    </div>
  );
}
