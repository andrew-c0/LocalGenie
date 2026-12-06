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

/**
 * The phase text of an image job. Sampling reads as the step it is on: before the first step is done, the step it
 * works on; after it, the steps done, with the time left once a step has been timed. The other stages show their name.
 */
export function imagePhaseText(
  progress: Pick<PlaygroundImageProgress, "phase" | "step" | "steps" | "secondsPerStep">,
): string {
  if (progress.phase !== "sampling") return IMAGE_PHASE_TEXT[progress.phase];
  return samplingPhaseText(progress.step, progress.steps, progress.secondsPerStep);
}

/** The sampling phase: the first step while none is done, then the steps done and the estimate of the time left. */
export function samplingPhaseText(
  step: number,
  steps: number,
  secondsPerStep: number | null,
): string {
  if (step <= 0) return `Working on step 1 of ${steps}`;
  if (step >= steps) return `Step ${steps} of ${steps} done`;
  const done = `Step ${step} of ${steps}`;
  if (secondsPerStep === null) return `${done} done`;
  return `${done} · ${timeLeftText((steps - step) * secondsPerStep)}`;
}

/** The time left in words, from seconds: about whole minutes, or less than a minute. */
export function timeLeftText(seconds: number): string {
  if (seconds < 60) return "less than a minute left";
  return `about ${Math.round(seconds / 60)} min left`;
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
