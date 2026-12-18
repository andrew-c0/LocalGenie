import { useModelStore } from "../stores/modelStore";
import { useOcrStore } from "../stores/ocrStore";
import type { OcrModel, PlaygroundOcrDone } from "../types";
import type { ReadTextArgs } from "../utils/appToolArgs";
import { pickOcrModel } from "../utils/appToolModels";
import { READING_TEXT_PHASE, STARTING_OCR_SERVER_PHASE } from "../utils/appToolPhase";
import { ocrToolMode, outputRef } from "../utils/appToolRequests";
import { READ_TEXT_IMAGE_TOOL } from "../utils/appTools";
import {
  noModelText,
  noTextFoundText,
  ocrFailedText,
  ocrToolResultText,
} from "../utils/appToolText";
import { errorMessage } from "../utils/errorMessage";
import { buildOcrRequest, newOcrJobId } from "../utils/ocr";
import { capResultText, DEFAULT_RESULT_CHARS } from "../utils/resultBudget";
import { fileNameOf } from "../utils/speech";
import { toolServerPortProblem } from "../utils/toolServerPort";
import { cancelOcr, listOcrModels, PLAYGROUND_OCR_DONE_EVENT, runOcr } from "./playground";
import type { JobEvent } from "./playgroundJobWait";
import {
  CANCELLED_RESULT,
  type PlaygroundToolPlan,
  runPlaygroundTool,
  type ToolJobResult,
  toolFailure,
} from "./playgroundToolRun";
import { loadToolOcrModel, loadToolServerPort } from "./playgroundToolSettings";
import { startToolServer, stopToolServer } from "./toolServer";

/**
 * The OCR job of a `read_text_from_image` call. The job runs on the tool server, a second GenieX server on its own
 * port, which starts for the job and stops after it (the swap manager decides whether the chat model is freed).
 */

/** The longest an OCR job may run, from the call, waiting included (the Playground's OCR limit). */
const OCR_TIME_LIMIT_MS = 10 * 60 * 1000;

/** The job as a noun phrase, for the requests that wait for it ("Waiting for text reading to finish"). */
const OCR_JOB_LABEL = "text reading";

/** The text the model reads for a port the tool server cannot use: the reason, and where to change it. */
function portText(problem: string): string {
  return `${problem.replace(/\.$/, "")}. Change the OCR server port in Settings > Application & Runtime.`;
}

/**
 * The tool result of a finished OCR job: the text with the file's name, cut to the budget; or no text found; or the
 * reason it failed. The picture is shown with the row, whatever the result.
 */
export function ocrResult(
  done: PlaygroundOcrDone,
  picturePath: string,
  jobId: string,
  budget: number,
): ToolJobResult {
  const shown = [outputRef("image", picturePath, jobId)];
  if (done.status === "cancelled") return { ...CANCELLED_RESULT, displayAttachments: shown };
  const fileName = fileNameOf(picturePath);
  if (done.status === "done") {
    const text = (done.text ?? "").trim();
    if (text === "") {
      return { status: "ok", content: noTextFoundText(fileName), displayAttachments: shown };
    }
    const capped = capResultText(text, budget);
    return {
      status: "ok",
      content: ocrToolResultText(fileName, capped.content),
      truncated: capped.truncated,
      displayAttachments: shown,
    };
  }
  return {
    status: "error",
    content: ocrFailedText(errorMessage(done.error, "no text was read.")),
    displayAttachments: shown,
  };
}

/**
 * Reads the text of a checked picture for a `read_text_from_image` call with the chosen OCR model, on the tool server.
 * The picked model must be downloaded; the port must be usable next to the main server. Never rejects.
 */
export async function runOcrTool(
  args: ReadTextArgs,
  sessionId: string,
  isStopped: () => boolean,
  resultMaxChars: number | undefined,
): Promise<ToolJobResult> {
  try {
    const model = pickOcrModel(await loadToolOcrModel(), await listOcrModels());
    if (!model) return { status: "error", content: noModelText(READ_TEXT_IMAGE_TOOL) };
    const port = await loadToolServerPort();
    const problem = toolServerPortProblem(port, useModelStore.getState().serverPort);
    if (problem !== null) return { status: "error", content: ocrFailedText(portText(problem)) };
    const budget = resultMaxChars ?? DEFAULT_RESULT_CHARS;
    return await runPlaygroundTool<JobEvent, PlaygroundOcrDone>(
      ocrPlan(args, model, sessionId, isStopped, port, budget),
    );
  } catch (err) {
    return toolFailure(READ_TEXT_IMAGE_TOOL, err, ocrFailedText);
  }
}

function ocrPlan(
  args: ReadTextArgs,
  model: OcrModel,
  sessionId: string,
  isStopped: () => boolean,
  port: number,
  budget: number,
): PlaygroundToolPlan<JobEvent, PlaygroundOcrDone> {
  const jobId = newOcrJobId();
  const settings = useOcrStore.getState().settings;
  const request = buildOcrRequest(
    jobId,
    model,
    args.path,
    ocrToolMode(model, args.mode),
    settings,
    port,
  );
  return {
    toolName: READ_TEXT_IMAGE_TOOL,
    sessionId,
    label: OCR_JOB_LABEL,
    isStopped,
    modelName: model.name,
    modelBytes: model.sizeBytes,
    timeLimitMs: OCR_TIME_LIMIT_MS,
    jobId,
    progressEvent: null,
    doneEvent: PLAYGROUND_OCR_DONE_EVENT,
    jobPhase: READING_TEXT_PHASE,
    start: () => runOcr(request),
    cancel: () => cancelOcr(jobId),
    describeEnd: (done: PlaygroundOcrDone) => ocrResult(done, args.path, jobId, budget),
    errorOf: (done: PlaygroundOcrDone) => done.error,
    failedText: ocrFailedText,
    server: {
      startingPhase: STARTING_OCR_SERVER_PHASE,
      start: () => startToolServer(port),
      stop: stopToolServer,
    },
  };
}
