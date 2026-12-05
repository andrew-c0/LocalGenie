import { useToolStore } from "../stores/toolStore";
import type { AttachmentKind, Message } from "../types";
import { READ_TEXT_IMAGE_TOOL, TRANSCRIBE_AUDIO_TOOL } from "../utils/appTools";
import { modelTakesAudio } from "../utils/attachments";
import { transcribeAvailable, WAV_INPUT_RULE } from "../utils/transcribeInput";
import type { HistoryOptions } from "./chatHistory";
import { loadModelCapabilities } from "./models";
import { checkInputFile, type InputFileCheck } from "./toolInputFile";

/** The file a `transcribe_audio` call reads, or the reason the model is told instead. */
export type TranscribeInput = InputFileCheck;

/**
 * The file a `transcribe_audio` call reads: a WAV file, checked with the shared file rules (see `checkInputFile`).
 * Never rejects.
 */
export function checkTranscribeInput(
  path: string,
  messages: readonly Message[],
): Promise<TranscribeInput> {
  return checkInputFile(path, messages, WAV_INPUT_RULE);
}

/** True when a file-reading tool is switched on for a chat, read from the tool settings now. */
function toolOnIn(sessionId: string, toolName: string): boolean {
  const tools = useToolStore.getState();
  return transcribeAvailable(
    tools.states[toolName] ?? "off",
    tools.isToolEnabledInChat(sessionId, toolName),
  );
}

/** True when the transcription tool is switched on for a chat, read from the tool settings now. */
export function transcribeOnIn(sessionId: string): boolean {
  return toolOnIn(sessionId, TRANSCRIBE_AUDIO_TOOL);
}

/**
 * The kinds of file whose path goes to the model as a line, for a chat: pictures while the OCR tool is on, audio while
 * the transcription tool is on.
 */
export function pathLineKindsIn(sessionId: string): ReadonlySet<AttachmentKind> {
  const kinds = new Set<AttachmentKind>();
  if (toolOnIn(sessionId, READ_TEXT_IMAGE_TOOL)) kinds.add("image");
  if (transcribeOnIn(sessionId)) kinds.add("audio");
  return kinds;
}

/**
 * The history options of a chat's request. With a file-reading tool on, the files of its kind also get a line with
 * their path. With the transcription tool on, audio goes to a model that cannot take it as a path line (not as audio).
 * Nothing changes when no tool is on.
 */
export async function historyOptionsFor(
  sessionId: string,
  modelId: string | null,
): Promise<HistoryOptions> {
  const pathLinesFor = pathLineKindsIn(sessionId);
  const options: HistoryOptions = pathLinesFor.size > 0 ? { pathLinesFor } : {};
  if (!transcribeOnIn(sessionId)) return options;
  const entries = modelId ? await loadModelCapabilities(modelId).catch(() => null) : null;
  return { ...options, audioAsReference: !modelTakesAudio(entries) };
}
