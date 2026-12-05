import type { ImagePhase, PlaygroundImageProgress, SpeechPhase } from "../types";

/** The phase while the job waits for the Playground's own job to end (the slot is taken). */
export const WAITING_FOR_PLAYGROUND_PHASE = "Waiting for the Playground";

/** The phase while an earlier tool job (in Chat or Dispatch) runs and this one is queued behind it. */
export const WAITING_FOR_TOOL_JOB_PHASE = "Waiting for another tool job";

/** The phase while a swap waits for the replies that run on the server to finish before it unloads the model. */
export const WAITING_FOR_REPLIES_PHASE = "Waiting for other replies to finish";

/** The phase of a conversation whose request waits for a tool job to release the server. `label` names the job. */
export function waitingForToolPhase(label: string | null): string {
  return `Waiting for ${label ?? "a tool"} to finish`;
}

export function unloadingPhase(modelName: string): string {
  return `Unloading ${modelName}`;
}

export function reloadingPhase(modelName: string): string {
  return `Reloading ${modelName}`;
}

/** The phase while a job that ran out of memory is run again with the chat model unloaded. */
export function outOfMemoryRetryPhase(modelName: string): string {
  return `Not enough memory, unloading ${modelName} and trying again`;
}

const IMAGE_PHASE_TEXT: Record<Exclude<ImagePhase, "sampling">, string> = {
  loading: "Loading image model",
  encoding: "Preparing the prompt",
  decoding: "Decoding the picture",
  saving: "Saving the picture",
};

/** The phase text of an image job. Sampling shows its step count; the other stages show their name. */
export function imagePhaseText(
  progress: Pick<PlaygroundImageProgress, "phase" | "step" | "steps">,
): string {
  if (progress.phase === "sampling") {
    return `Generating image, step ${progress.step} of ${progress.steps}`;
  }
  return IMAGE_PHASE_TEXT[progress.phase];
}

const SPEECH_PHASE_TEXT: Record<SpeechPhase, string> = {
  loading: "Loading speech model",
  running: "Creating speech",
  saving: "Saving speech",
};

/** The phase text of a speech job. */
export function speechPhaseText(phase: SpeechPhase): string {
  return SPEECH_PHASE_TEXT[phase];
}

const TRANSCRIBE_PHASE_TEXT: Record<SpeechPhase, string> = {
  loading: "Loading speech to text model",
  running: "Transcribing audio",
  saving: "Saving transcript",
};

/** The phase text of a transcription job: the same stages as a speech job, worded for a transcript. */
export function transcribePhaseText(phase: SpeechPhase): string {
  return TRANSCRIBE_PHASE_TEXT[phase];
}

/** The phase while the OCR tool's own GenieX server starts for its job. */
export const STARTING_OCR_SERVER_PHASE = "Starting the OCR server";

/** The phase of an OCR job that reports no progress, while it reads the picture. */
export const READING_TEXT_PHASE = "Reading the text";
