import { synthesizeSpeech } from "../../../services/playground";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechForm, SpeechModel } from "../../../types";
import { buildSynthesizeRequest } from "../../../utils/speech";
import { runSpeechPageJob } from "./speechJobRun";

/** The job as the requests that wait for it name it. */
const SPEECH_JOB_LABEL = "speech";

/**
 * Start a speech synthesis. It waits its turn and frees the chat model when it needs the memory. Progress and the saved
 * file come from the `PlaygroundRuntime` listeners; a job that never starts is reported by `runSpeechPageJob`.
 */
export function useSynthesis(): {
  synthesize: (
    model: SpeechModel,
    form: SpeechForm,
    voiceId: number,
    referencePath?: string | null,
  ) => void;
} {
  const startJob = useSpeechStore((s) => s.startJob);

  const synthesize = (
    model: SpeechModel,
    form: SpeechForm,
    voiceId: number,
    referencePath: string | null = null,
  ) => {
    const request = buildSynthesizeRequest(
      crypto.randomUUID(),
      model,
      form,
      voiceId,
      referencePath,
    );
    startJob({
      jobId: request.jobId,
      kind: "tts",
      modelId: model.id,
      startedAt: Date.now(),
      phase: "loading",
    });
    runSpeechPageJob({
      jobId: request.jobId,
      kind: "tts",
      label: SPEECH_JOB_LABEL,
      modelName: model.name,
      modelBytes: model.sizeBytes,
      start: () => synthesizeSpeech(request),
    });
  };

  return { synthesize };
}
