import { usePlaygroundStore } from "../stores/playgroundStore";
import type {
  AttachmentRef,
  ImageGenerateRequest,
  PlaygroundImageDone,
  PlaygroundImageProgress,
  PlaygroundSpeechDone,
  PlaygroundSpeechProgress,
} from "../types";
import type { GenerateImageArgs } from "../utils/appToolArgs";
import {
  pickImageModel,
  pickSpeechModel,
  pickTranscribeModel,
  pickVoiceId,
} from "../utils/appToolModels";
import { imagePhaseText, speechPhaseText, transcribePhaseText } from "../utils/appToolPhase";
import {
  buildImageToolRequest,
  buildSpeechToolRequest,
  buildTranscribeToolRequest,
  outputRef,
  type PlannedImageRequest,
} from "../utils/appToolRequests";
import { GENERATE_IMAGE_TOOL, SPEAK_TEXT_TOOL, TRANSCRIBE_AUDIO_TOOL } from "../utils/appTools";
import {
  imageFailedText,
  imageResultText,
  NO_VOICE_TEXT,
  noModelText,
  noSpeechFoundText,
  speechFailedText,
  speechResultText,
  transcribeFailedText,
  transcriptResultText,
} from "../utils/appToolText";
import { errorMessage } from "../utils/errorMessage";
import type { SizeReduction } from "../utils/imageSizeLimit";
import { capResultText, DEFAULT_RESULT_CHARS } from "../utils/resultBudget";
import { imageRunSummary } from "../utils/runningTool";
import { DEFAULT_SPEECH_FORM, fileNameOf } from "../utils/speech";
import {
  cancelImage,
  cancelSpeech,
  generateImage,
  listImageModels,
  listSpeechModels,
  PLAYGROUND_IMAGE_DONE_EVENT,
  PLAYGROUND_IMAGE_PROGRESS_EVENT,
  PLAYGROUND_SPEECH_DONE_EVENT,
  PLAYGROUND_SPEECH_PROGRESS_EVENT,
  synthesizeSpeech,
  transcribeSpeech,
} from "./playground";
import {
  CANCELLED_RESULT,
  runPlaygroundTool,
  type ToolJobResult,
  toolFailure,
} from "./playgroundToolRun";
import {
  loadPictureToolLimits,
  loadToolImageModel,
  loadToolSpeechModel,
  loadToolSpeechVoice,
  loadToolTranscribeModel,
} from "./playgroundToolSettings";
import { setRunningSummary } from "./runningCall";

/** The longest an image job may run, from the call, waiting included. */
export const IMAGE_TIME_LIMIT_MS = 15 * 60 * 1000;
/** The longest a speech job may run, from the call, waiting included. */
export const SPEECH_TIME_LIMIT_MS = 5 * 60 * 1000;
/** The longest a transcription may run, from the call, waiting included. */
export const TRANSCRIBE_TIME_LIMIT_MS = 10 * 60 * 1000;

/** The jobs as the requests that wait for them name them ("Waiting for image generation to finish"). */
const IMAGE_JOB_LABEL = "image generation";
const SPEECH_JOB_LABEL = "speech";
const TRANSCRIBE_JOB_LABEL = "transcription";

/** An image job every picture tool shares: the tool, the job's model and id, and how its end and progress read. */
export interface ImageToolJob {
  toolName: string;
  /** The job as a noun phrase, for the requests that wait for it. */
  label: string;
  sessionId: string;
  isStopped: () => boolean;
  modelName: string;
  modelBytes: number;
  jobId: string;
  /** Starts the job on the backend. The result comes as the done event. */
  start: () => Promise<void>;
  progressText: (progress: PlaygroundImageProgress) => string;
  describeEnd: (done: PlaygroundImageDone) => ToolJobResult;
  failedText: (message: string) => string;
}

/**
 * The result of a finished image job: the picture it saved, with the files to show after it, or the reason no picture
 * was saved. `text` builds the result line from the saved file's path.
 */
export function pictureJobResult(
  done: PlaygroundImageDone,
  jobId: string,
  text: (path: string) => string,
  failedText: (message: string) => string,
  alsoShown: AttachmentRef[] = [],
): ToolJobResult {
  if (done.status === "cancelled") return CANCELLED_RESULT;
  if (done.status === "done" && done.path) {
    return {
      status: "ok",
      content: text(done.path),
      displayAttachments: [outputRef("image", done.path, jobId), ...alsoShown],
    };
  }
  return {
    status: "error",
    content: failedText(errorMessage(done.error, "no picture was saved.")),
  };
}

/** Runs one image job through the swap manager, with the image progress and done events. Never rejects. */
export function runImageToolJob(job: ImageToolJob): Promise<ToolJobResult> {
  return runPlaygroundTool<PlaygroundImageProgress, PlaygroundImageDone>({
    toolName: job.toolName,
    sessionId: job.sessionId,
    label: job.label,
    isStopped: job.isStopped,
    modelName: job.modelName,
    modelBytes: job.modelBytes,
    timeLimitMs: IMAGE_TIME_LIMIT_MS,
    jobId: job.jobId,
    progressEvent: PLAYGROUND_IMAGE_PROGRESS_EVENT,
    doneEvent: PLAYGROUND_IMAGE_DONE_EVENT,
    start: job.start,
    cancel: () => cancelImage(job.jobId),
    progressText: job.progressText,
    describeEnd: job.describeEnd,
    errorOf: (done) => done.error,
    failedText: job.failedText,
  });
}

/** The speech a finished speech job saved, or the reason it has none. */
function speechResult(done: PlaygroundSpeechDone, jobId: string): ToolJobResult {
  if (done.status === "cancelled") return CANCELLED_RESULT;
  if (done.status === "ok" && done.outputPath) {
    return {
      status: "ok",
      content: speechResultText(done.audioSeconds ?? null, done.outputPath),
      displayAttachments: [outputRef("audio", done.outputPath, jobId)],
    };
  }
  return {
    status: "error",
    content: speechFailedText(errorMessage(done.error, "no speech was saved.")),
  };
}

/** The picture a finished generation made, or the reason it has none. */
function imageResult(
  done: PlaygroundImageDone,
  request: ImageGenerateRequest,
  modelName: string,
  reduction: SizeReduction | null,
): ToolJobResult {
  return pictureJobResult(
    done,
    request.jobId,
    (path) =>
      imageResultText({ width: request.width, height: request.height }, modelName, path, reduction),
    imageFailedText,
  );
}

/** Draws a picture for a `generate_image` call with the chosen image model. */
export async function runImageTool(
  args: GenerateImageArgs,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  try {
    const model = pickImageModel(await loadToolImageModel(), await listImageModels());
    if (!model) return { status: "error", content: noModelText(GENERATE_IMAGE_TOOL) };
    const jobId = crypto.randomUUID();
    const limits = await loadPictureToolLimits("generate");
    const planned: PlannedImageRequest = buildImageToolRequest(
      jobId,
      model,
      args,
      usePlaygroundStore.getState().form.device,
      limits,
    );
    const { request, reduction } = planned;
    setRunningSummary(
      sessionId,
      imageRunSummary({
        modelName: model.name,
        width: request.width,
        height: request.height,
        steps: request.steps,
        prompt: request.prompt,
      }),
    );
    return await runImageToolJob({
      toolName: GENERATE_IMAGE_TOOL,
      label: IMAGE_JOB_LABEL,
      sessionId,
      isStopped,
      modelName: model.name,
      modelBytes: model.totalBytes,
      jobId,
      start: () => generateImage(request),
      progressText: imagePhaseText,
      describeEnd: (done) => imageResult(done, request, model.name, reduction),
      failedText: imageFailedText,
    });
  } catch (err) {
    return toolFailure(GENERATE_IMAGE_TOOL, err, imageFailedText);
  }
}

/** Reads text aloud for a `speak_text` call with the chosen speech model and voice. */
export async function runSpeechTool(
  text: string,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  const toolName = SPEAK_TEXT_TOOL;
  try {
    const model = pickSpeechModel(await loadToolSpeechModel(), await listSpeechModels());
    if (!model) return { status: "error", content: noModelText(toolName) };
    const voiceId = pickVoiceId(await loadToolSpeechVoice(), model.voices);
    if (voiceId === null) return { status: "error", content: NO_VOICE_TEXT };
    const jobId = crypto.randomUUID();
    const request = buildSpeechToolRequest(jobId, model, text, voiceId, DEFAULT_SPEECH_FORM.speed);
    return await runPlaygroundTool<PlaygroundSpeechProgress, PlaygroundSpeechDone>({
      toolName,
      sessionId,
      label: SPEECH_JOB_LABEL,
      isStopped,
      modelName: model.name,
      modelBytes: model.sizeBytes,
      timeLimitMs: SPEECH_TIME_LIMIT_MS,
      jobId,
      progressEvent: PLAYGROUND_SPEECH_PROGRESS_EVENT,
      doneEvent: PLAYGROUND_SPEECH_DONE_EVENT,
      start: () => synthesizeSpeech(request),
      cancel: () => cancelSpeech(jobId),
      progressText: (progress) => speechPhaseText(progress.phase),
      describeEnd: (done) => speechResult(done, jobId),
      errorOf: (done) => done.error,
      failedText: speechFailedText,
    });
  } catch (err) {
    return toolFailure(toolName, err, speechFailedText);
  }
}

/**
 * The transcript a finished transcription made, cut to the budget, or the reason there is none. The audio the
 * transcript came from is shown with the row, so the user can play what was transcribed.
 */
export function transcribeResult(
  done: PlaygroundSpeechDone,
  audioPath: string,
  jobId: string,
  budget: number,
): ToolJobResult {
  if (done.status === "cancelled") return CANCELLED_RESULT;
  const fileName = fileNameOf(audioPath);
  const shown = [outputRef("audio", audioPath, jobId)];
  if (done.status === "ok") {
    const transcript = (done.text ?? "").trim();
    if (transcript === "") {
      return { status: "ok", content: noSpeechFoundText(fileName), displayAttachments: shown };
    }
    const capped = capResultText(transcript, budget);
    return {
      status: "ok",
      content: transcriptResultText(fileName, capped.content),
      truncated: capped.truncated,
      displayAttachments: shown,
    };
  }
  return {
    status: "error",
    content: transcribeFailedText(errorMessage(done.error, "no transcript was made.")),
  };
}

/**
 * Transcribes a checked WAV file for a `transcribe_audio` call with the chosen speech to text model. The transcript
 * is cut to the run's result budget (`resultMaxChars`, else the default). Never rejects.
 */
export async function runTranscribeTool(
  audioPath: string,
  sessionId: string,
  isStopped: () => boolean,
  resultMaxChars: number | undefined,
): Promise<ToolJobResult> {
  const toolName = TRANSCRIBE_AUDIO_TOOL;
  try {
    const model = pickTranscribeModel(await loadToolTranscribeModel(), await listSpeechModels());
    if (!model) return { status: "error", content: noModelText(toolName) };
    const jobId = crypto.randomUUID();
    const request = buildTranscribeToolRequest(jobId, model, audioPath);
    const budget = resultMaxChars ?? DEFAULT_RESULT_CHARS;
    return await runPlaygroundTool<PlaygroundSpeechProgress, PlaygroundSpeechDone>({
      toolName,
      sessionId,
      label: TRANSCRIBE_JOB_LABEL,
      isStopped,
      modelName: model.name,
      modelBytes: model.sizeBytes,
      timeLimitMs: TRANSCRIBE_TIME_LIMIT_MS,
      jobId,
      progressEvent: PLAYGROUND_SPEECH_PROGRESS_EVENT,
      doneEvent: PLAYGROUND_SPEECH_DONE_EVENT,
      start: () => transcribeSpeech(request),
      cancel: () => cancelSpeech(jobId),
      progressText: (progress) => transcribePhaseText(progress.phase),
      describeEnd: (done) => transcribeResult(done, audioPath, jobId, budget),
      errorOf: (done) => done.error,
      failedText: transcribeFailedText,
    });
  } catch (err) {
    return toolFailure(toolName, err, transcribeFailedText);
  }
}
