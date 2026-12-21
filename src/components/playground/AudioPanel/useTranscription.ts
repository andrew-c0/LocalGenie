import { transcribeSpeech } from "../../../services/playground";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechAudioInput, SpeechModel } from "../../../types";
import { buildTranscribeRequest } from "../../../utils/speech";
import { runSpeechPageJob } from "./speechJobRun";

/** The job as the requests that wait for it name it. */
const TRANSCRIPTION_JOB_LABEL = "transcription";

/**
 * Start a transcription. It waits its turn and frees the chat model when it needs the memory. Progress and the
 * transcript come from the `PlaygroundRuntime` listeners; a job that never starts is reported by `runSpeechPageJob`.
 */
export function useTranscription(): {
  transcribe: (model: SpeechModel, audio: SpeechAudioInput) => void;
} {
  const startJob = useSpeechStore((s) => s.startJob);

  const transcribe = (model: SpeechModel, audio: SpeechAudioInput) => {
    const request = buildTranscribeRequest(crypto.randomUUID(), model, audio);
    startJob({
      jobId: request.jobId,
      kind: "stt",
      modelId: model.id,
      startedAt: Date.now(),
      phase: "loading",
    });
    runSpeechPageJob({
      jobId: request.jobId,
      kind: "stt",
      label: TRANSCRIPTION_JOB_LABEL,
      modelName: model.name,
      modelBytes: model.sizeBytes,
      start: () => transcribeSpeech(request),
    });
  };

  return { transcribe };
}
