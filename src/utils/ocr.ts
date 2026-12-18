import type {
  ImageSize,
  OcrComputeSettings,
  OcrJob,
  OcrMode,
  OcrModel,
  OcrModeOption,
  OcrRequest,
  OcrResult,
  PlaygroundOcrDone,
} from "../types";
import { NO_INPUT_REASON } from "./imageToImageText";
import {
  OCR_DOWNLOAD_FIRST_REASON,
  OCR_FAILED_MESSAGE,
  OCR_JOB_RUNNING_REASON,
  OCR_NO_MODEL_REASON,
  OCR_SERVER_STARTING_REASON,
  OCR_SERVER_STOPPED_REASON,
  ocrOversizedMessage,
} from "./ocrText";

/** The backend refuses pictures with a longer side than this. */
const OCR_INPUT_MAX_SIDE = 2500;

/** The compute choices a session starts with: the language model on the CPU, the vision encoder on the NPU. */
export const DEFAULT_OCR_COMPUTE: OcrComputeSettings = { compute: "cpu", visionCompute: "npu" };

/** The mode a model opens with: its first one. Null for a model that lists none. */
export function defaultOcrMode(model: Pick<OcrModel, "modes"> | null): OcrMode | null {
  return model?.modes[0]?.id ?? null;
}

/** The chosen mode when the model offers it, else the model's first mode. */
export function effectiveOcrMode(model: OcrModel | null, chosen: OcrMode): OcrMode {
  if (model?.modes.some((mode) => mode.id === chosen)) return chosen;
  return defaultOcrMode(model) ?? chosen;
}

/** The warning for a picture that is too large, or null when its size is unknown or fine. */
export function ocrOversizedWarning(size: ImageSize | null): string | null {
  if (!size || Math.max(size.width, size.height) <= OCR_INPUT_MAX_SIDE) return null;
  return ocrOversizedMessage(size.width, size.height, OCR_INPUT_MAX_SIDE);
}

export function buildOcrRequest(
  jobId: string,
  model: OcrModel,
  imagePath: string,
  mode: OcrMode,
  settings: OcrComputeSettings,
  port: number,
): OcrRequest {
  return { jobId, modelId: model.id, imagePath, mode, ...settings, port };
}

/** What stops Read text, in the order the user can fix it. Null when it can run. */
export function ocrBlockedReason(gate: {
  model: OcrModel | null;
  inputPath: string | null;
  serverRunning: boolean;
  serverStarting: boolean;
  jobRunning: boolean;
}): string | null {
  if (gate.jobRunning) return OCR_JOB_RUNNING_REASON;
  if (!gate.model) return OCR_NO_MODEL_REASON;
  if (!gate.model.downloaded) return OCR_DOWNLOAD_FIRST_REASON;
  if (!gate.inputPath) return NO_INPUT_REASON;
  if (gate.serverStarting) return OCR_SERVER_STARTING_REASON;
  if (!gate.serverRunning) return OCR_SERVER_STOPPED_REASON;
  return null;
}

/** A new id for an OCR job. */
export function newOcrJobId(): string {
  return `ocr-${Date.now()}`;
}

/** The job result the store keeps, from the event payload. */
export function ocrResultOf(payload: PlaygroundOcrDone, inputName: string | null): OcrResult {
  return {
    jobId: payload.jobId,
    status: payload.status,
    text: payload.text ?? null,
    error: payload.error ?? null,
    seconds: payload.seconds,
    inputName,
  };
}

/** A suggested file name for the saved text: the picture's name with a .txt extension. */
export function ocrSaveName(inputName: string | null): string {
  const base = inputName?.replace(/\.[^./\\]+$/, "").trim();
  return `${base || "ocr-text"}.txt`;
}

/** The two modes the mode control shows while no model is chosen. It is off then, so the labels only give it a shape. */
const OCR_DEFAULT_MODES: OcrModeOption[] = [
  { id: "text", label: "Text" },
  { id: "table", label: "Table" },
];

/** The modes the mode control offers: the model's own, or the defaults while no model is chosen. */
export function ocrModeChoices(modes: OcrModeOption[]): OcrModeOption[] {
  return modes.length > 0 ? modes : OCR_DEFAULT_MODES;
}

/** The notice for a failed OCR job, while no job runs. A cancelled job is not an error, so it gives null. */
export function ocrFailureMessage(result: OcrResult | null, jobRunning: boolean): string | null {
  if (jobRunning || result === null || result.status !== "error") return null;
  return result.error ?? OCR_FAILED_MESSAGE;
}

/** The text of a finished OCR job to copy or save, or an empty string when there is none. The model's form is `ocrToolResultText`. */
export function ocrCopyableText(result: OcrResult | null): string {
  if (result === null || result.status !== "done") return "";
  return result.text ?? "";
}

/** What the right half of the OCR stage shows: the running job, the recognised text, a cancelled line or the placeholder. */
type OcrReadout = "progress" | "text" | "cancelled" | "placeholder";

export function ocrReadoutOf(job: OcrJob | null, result: OcrResult | null): OcrReadout {
  if (job !== null) return "progress";
  if (result?.status === "done") return "text";
  if (result?.status === "cancelled") return "cancelled";
  return "placeholder";
}
