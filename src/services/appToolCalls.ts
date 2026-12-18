import type { ChatToolCall, Message, ToolApproval } from "../types";
import {
  type EditImageArgs,
  parseEditArgs,
  parseGenerateArgs,
  parseReadTextArgs,
  parseSpeakArgs,
  parseTranscribeArgs,
  parseUpscaleArgs,
  type ReadTextArgs,
  type UpscaleImageArgs,
} from "../utils/appToolArgs";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../utils/appTools";
import { PICTURE_EDIT_INPUT_RULE } from "../utils/toolInputFile";
import { failedCallOutcome, type ToolOutcome, unknownToolOutcome } from "../utils/toolLoop";
import { runOcrTool } from "./ocrToolJobs";
import { runEditTool, runUpscaleTool } from "./pictureToolJobs";
import { runImageTool, runSpeechTool, runTranscribeTool } from "./playgroundToolJobs";
import type { ToolJobResult } from "./playgroundToolRun";
import { checkPictureInput } from "./toolInputFile";
import { checkTranscribeInput } from "./transcribeInput";

/**
 * Who runs an app tool call: its conversation, the approval the call was given, the stop check of the run, the
 * conversation's messages (the files a tool may read are the ones of the conversation, or in the allowed folders), and
 * the result budget.
 */
export interface AppToolRun {
  sessionId: string;
  approval: ToolApproval;
  isStopped: () => boolean;
  messages: readonly Message[];
  /** The longest result text in characters, when the run sets a budget. Undefined leaves the default. */
  resultMaxChars?: number;
}

/**
 * Runs one call of an app tool that needs the Playground (`generate_image`, `edit_image`, `upscale_image`,
 * `speak_text`, `transcribe_audio`, `read_text_from_image`). The arguments are read first; a bad one is a failed result the model can read. The run
 * never rejects.
 */
export async function runAppTool(call: ChatToolCall, run: AppToolRun): Promise<ToolOutcome> {
  if (call.name === GENERATE_IMAGE_TOOL) {
    const parsed = parseGenerateArgs(call.arguments);
    if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
    const result = await runImageTool(parsed.value, run.sessionId, run.isStopped);
    return outcomeOf(result, run.approval);
  }
  if (call.name === EDIT_IMAGE_TOOL) {
    return runEdit(call, run);
  }
  if (call.name === UPSCALE_IMAGE_TOOL) {
    return runUpscale(call, run);
  }
  if (call.name === SPEAK_TEXT_TOOL) {
    const parsed = parseSpeakArgs(call.arguments);
    if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
    const result = await runSpeechTool(parsed.value.text, run.sessionId, run.isStopped);
    return outcomeOf(result, run.approval);
  }
  if (call.name === TRANSCRIBE_AUDIO_TOOL) {
    return runTranscribe(call, run);
  }
  if (call.name === READ_TEXT_IMAGE_TOOL) {
    return runReadText(call, run);
  }
  return unknownToolOutcome(call.name);
}

/** A `transcribe_audio` call: the arguments, then the file check, then the transcription. */
async function runTranscribe(call: ChatToolCall, run: AppToolRun): Promise<ToolOutcome> {
  const parsed = parseTranscribeArgs(call.arguments);
  if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
  const input = await checkTranscribeInput(parsed.value.path, run.messages);
  if (!input.ok) return failedCallOutcome(input.error, run.approval);
  const result = await runTranscribeTool(
    input.path,
    run.sessionId,
    run.isStopped,
    run.resultMaxChars,
  );
  return outcomeOf(result, run.approval);
}

/** An `edit_image` call: the arguments, then the picture check, then the edit job. */
async function runEdit(call: ChatToolCall, run: AppToolRun): Promise<ToolOutcome> {
  const parsed = parseEditArgs(call.arguments);
  if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
  const input = await checkPictureInput(parsed.value.path, run.messages, PICTURE_EDIT_INPUT_RULE);
  if (!input.ok) return failedCallOutcome(input.error, run.approval);
  const args: EditImageArgs = { ...parsed.value, path: input.path };
  const result = await runEditTool(args, run.sessionId, run.isStopped);
  return outcomeOf(result, run.approval);
}

/** An `upscale_image` call: the arguments, then the picture check, then the upscaling job. */
async function runUpscale(call: ChatToolCall, run: AppToolRun): Promise<ToolOutcome> {
  const parsed = parseUpscaleArgs(call.arguments);
  if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
  const input = await checkPictureInput(parsed.value.path, run.messages, PICTURE_EDIT_INPUT_RULE);
  if (!input.ok) return failedCallOutcome(input.error, run.approval);
  const args: UpscaleImageArgs = { path: input.path };
  const result = await runUpscaleTool(args, run.sessionId, run.isStopped);
  return outcomeOf(result, run.approval);
}

/** A `read_text_from_image` call: the arguments, then the picture check, then the OCR job on the tool server. */
async function runReadText(call: ChatToolCall, run: AppToolRun): Promise<ToolOutcome> {
  const parsed = parseReadTextArgs(call.arguments);
  if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
  const input = await checkPictureInput(parsed.value.path, run.messages);
  if (!input.ok) return failedCallOutcome(input.error, run.approval);
  const args: ReadTextArgs = { path: input.path, mode: parsed.value.mode };
  const result = await runOcrTool(args, run.sessionId, run.isStopped, run.resultMaxChars);
  return outcomeOf(result, run.approval);
}

function outcomeOf(result: ToolJobResult, approval: ToolApproval): ToolOutcome {
  const outcome: ToolOutcome = { status: result.status, content: result.content, approval };
  if (result.displayAttachments) outcome.displayAttachments = result.displayAttachments;
  if (result.truncated) outcome.truncated = true;
  return outcome;
}
