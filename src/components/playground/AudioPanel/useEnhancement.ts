import { enhanceAudio } from "../../../services/playground";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechAudioInput, SpeechModel } from "../../../types";
import { buildEnhanceRequest } from "../../../utils/audioEnhance";
import { runSpeechPageJob } from "./speechJobRun";

/** The job as the requests that wait for it name it. */
const AUDIO_JOB_LABEL = "audio processing";

/**
 * Start a clean up or split job. It waits its turn and frees the chat model when it needs the memory. Progress and the
 * saved files come from the `PlaygroundRuntime` listeners; a job that never starts is reported by `runSpeechPageJob`.
 */
export function useEnhancement(): {
  enhance: (model: SpeechModel, audio: SpeechAudioInput) => void;
} {
  const startJob = useSpeechStore((s) => s.startJob);

  const enhance = (model: SpeechModel, audio: SpeechAudioInput) => {
    const request = buildEnhanceRequest(crypto.randomUUID(), model, audio);
    startJob({
      jobId: request.jobId,
      kind: model.kind,
      modelId: model.id,
      startedAt: Date.now(),
      phase: "loading",
    });
    runSpeechPageJob({
      jobId: request.jobId,
      kind: model.kind,
      label: AUDIO_JOB_LABEL,
      modelName: model.name,
      modelBytes: model.sizeBytes,
      start: () => enhanceAudio(request),
    });
  };

  return { enhance };
}
